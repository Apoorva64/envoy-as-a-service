package session

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const (
	csrfHeaderName = "X-CSRF-Token"
	oidcTimeout    = 15 * time.Second
)

// Server is the optional browser session and Portal API HTTP service. It
// handles sign-in, callback, session status/renewal, sign-out, the same-origin
// Kubernetes reverse proxy and the Portal JSON API (/api/v1/*). The Next.js
// frontend is deployed separately at the same portal origin. The server holds
// no routing payload, manifest renderer or portal database.
type Server struct {
	cfg      Config
	provider *OIDCProvider
	store    *Store
	kube     *KubernetesProxy
	mux      *http.ServeMux
	now      func() time.Time
	logger   *slog.Logger
}

// NewServer builds the session/API HTTP handler. kube may be nil to disable
// the Kubernetes reverse proxy and Portal API.
func NewServer(cfg Config, provider *OIDCProvider, store *Store, kube *KubernetesProxy) (*Server, error) {
	if err := cfg.Normalize(); err != nil {
		return nil, err
	}
	if provider == nil {
		return nil, fmt.Errorf("OIDC provider is required")
	}
	if store == nil {
		store = NewStore()
	}
	s := &Server{
		cfg:      cfg,
		provider: provider,
		store:    store,
		kube:     kube,
		mux:      http.NewServeMux(),
		now:      time.Now,
		logger:   slog.Default(),
	}
	s.routes()
	return s, nil
}

// Store exposes the server-side session store for tests and embedding.
func (s *Server) Store() *Store { return s.store }

func (s *Server) routes() {
	s.mux.HandleFunc("GET /healthz", s.handleHealth)
	s.mux.HandleFunc("GET /readyz", s.handleHealth)
	s.mux.HandleFunc("GET /auth/login", s.handleLogin)
	s.mux.HandleFunc("GET /auth/callback", s.handleCallback)
	s.mux.HandleFunc("GET /api/session", s.handleSession)
	s.mux.HandleFunc("POST /api/session/refresh", s.handleRefresh)
	s.mux.HandleFunc("POST /auth/logout", s.handleLogout)
	if s.kube != nil {
		s.mux.Handle("/k8s/", http.StripPrefix("/k8s", http.HandlerFunc(s.proxyAuthorized)))
		// Keep /k8s (no trailing slash) useful for discovery without a
		// redirect that could drop a query string.
		s.mux.Handle("/k8s", http.HandlerFunc(s.proxyAuthorized))
	}
	s.registerPortalRoutes()
	s.registerAdminRoutes()
}

// Handler returns the HTTP handler with defensive headers.
func (s *Server) Handler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Cache-Control", "no-store")
		s.mux.ServeHTTP(w, r)
	})
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	returnTo := safeReturnTo(r.URL.Query().Get("return_to"), s.cfg.PostLoginPath)
	txID, tx, err := s.store.NewTransaction(returnTo, s.cfg.TransactionTTL)
	if err != nil {
		s.logger.Error("create login transaction", "error", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "sign_in_unavailable"})
		return
	}
	http.SetCookie(w, s.cookie(DefaultTransactionCookie, txID, "/auth", int(s.cfg.TransactionTTL.Seconds()), s.now().Add(s.cfg.TransactionTTL)))
	http.Redirect(w, r, s.provider.AuthCodeURL(tx.State, tx.Nonce, tx.PKCEVerifier), http.StatusFound)
}

func (s *Server) handleCallback(w http.ResponseWriter, r *http.Request) {
	// The login transaction cookie is single-use regardless of outcome.
	http.SetCookie(w, s.expiredCookie(DefaultTransactionCookie, "/auth"))
	query := r.URL.Query()
	if query.Get("error") != "" {
		s.logger.Warn("OIDC authorization failed", "error", query.Get("error"))
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "sign_in_failed"})
		return
	}
	code := query.Get("code")
	state := query.Get("state")
	txCookie, err := r.Cookie(DefaultTransactionCookie)
	if err != nil || txCookie.Value == "" || code == "" || state == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_sign_in_callback"})
		return
	}
	tx, ok := s.store.ConsumeTransaction(txCookie.Value)
	if !ok || subtle.ConstantTimeCompare([]byte(state), []byte(tx.State)) != 1 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_sign_in_state"})
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), oidcTimeout)
	defer cancel()
	tokens, err := s.provider.Exchange(ctx, code, tx.PKCEVerifier, tx.Nonce)
	if err != nil {
		s.logger.Warn("OIDC code exchange failed", "error", err)
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "sign_in_failed"})
		return
	}
	session, err := s.store.CreateSession(tokens, s.cfg.SessionTTL)
	if err != nil {
		s.logger.Error("create browser session", "error", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "session_unavailable"})
		return
	}
	http.SetCookie(w, s.cookie(DefaultSessionCookie, session.ID, "/", int(s.cfg.SessionTTL.Seconds()), s.now().Add(s.cfg.SessionTTL)))
	http.Redirect(w, r, safeReturnTo(tx.ReturnTo, s.cfg.PostLoginPath), http.StatusSeeOther)
}

func (s *Server) handleSession(w http.ResponseWriter, r *http.Request) {
	session, ok := s.currentSession(r)
	if !ok {
		writeJSON(w, http.StatusOK, sessionResponse{Authenticated: false})
		return
	}
	writeJSON(w, http.StatusOK, responseForSession(session))
}

func (s *Server) handleRefresh(w http.ResponseWriter, r *http.Request) {
	session, ok := s.currentSession(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthenticated"})
		return
	}
	if !s.validCSRF(r, session) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "invalid_csrf_token"})
		return
	}
	if session.RefreshToken == "" {
		s.store.DeleteSession(session.ID)
		http.SetCookie(w, s.expiredCookie(DefaultSessionCookie, "/"))
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "session_expired"})
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), oidcTimeout)
	defer cancel()
	tokens, err := s.provider.Refresh(ctx, session.RefreshToken)
	if err != nil {
		s.logger.Warn("session refresh failed", "error", err)
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "refresh_failed"})
		return
	}
	updated, ok := s.store.UpdateTokens(session.ID, tokens, s.cfg.SessionTTL)
	if !ok {
		http.SetCookie(w, s.expiredCookie(DefaultSessionCookie, "/"))
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "session_expired"})
		return
	}
	http.SetCookie(w, s.cookie(DefaultSessionCookie, updated.ID, "/", int(s.cfg.SessionTTL.Seconds()), s.now().Add(s.cfg.SessionTTL)))
	writeJSON(w, http.StatusOK, responseForSession(updated))
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	if !s.sameOriginIfPresent(r) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "cross_origin_request"})
		return
	}
	session, ok := s.currentSession(r)
	if !ok {
		http.SetCookie(w, s.expiredCookie(DefaultSessionCookie, "/"))
		writeJSON(w, http.StatusOK, map[string]bool{"loggedOut": true})
		return
	}
	if !s.validCSRF(r, session) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "invalid_csrf_token"})
		return
	}
	s.store.DeleteSession(session.ID)
	http.SetCookie(w, s.expiredCookie(DefaultSessionCookie, "/"))
	writeJSON(w, http.StatusOK, map[string]bool{"loggedOut": true})
}

func (s *Server) proxyAuthorized(w http.ResponseWriter, r *http.Request) {
	if s.kube == nil {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Method != http.MethodOptions && !s.sameOriginIfPresent(r) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "cross_origin_request"})
		return
	}
	session, ok := s.currentSession(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthenticated"})
		return
	}
	now := s.now()
	needsRefresh := !session.TokenExpiry.IsZero() && !now.Add(DefaultRefreshLeeway).Before(session.TokenExpiry)
	if needsRefresh {
		if session.RefreshToken == "" {
			s.store.DeleteSession(session.ID)
			http.SetCookie(w, s.expiredCookie(DefaultSessionCookie, "/"))
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "session_expired"})
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), oidcTimeout)
		tokens, err := s.provider.Refresh(ctx, session.RefreshToken)
		cancel()
		if err != nil {
			s.logger.Warn("proxy token refresh failed", "error", err)
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": "refresh_failed"})
			return
		}
		updated, ok := s.store.UpdateTokens(session.ID, tokens, s.cfg.SessionTTL)
		if !ok {
			http.SetCookie(w, s.expiredCookie(DefaultSessionCookie, "/"))
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "session_expired"})
			return
		}
		http.SetCookie(w, s.cookie(DefaultSessionCookie, updated.ID, "/", int(s.cfg.SessionTTL.Seconds()), s.now().Add(s.cfg.SessionTTL)))
		session = updated
	}
	token := session.AccessToken
	if s.cfg.KubeTokenSource == "id_token" {
		token = session.IDToken
	}
	if token == "" {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthenticated"})
		return
	}
	// Preserve the original request path relative to /k8s for the proxy.
	if r.URL.Path == "/k8s" {
		r = r.Clone(r.Context())
		r.URL.Path = "/"
	}
	s.kube.ServeHTTP(w, r, token)
}

func (s *Server) currentSession(r *http.Request) (Session, bool) {
	cookie, err := r.Cookie(DefaultSessionCookie)
	if err != nil || cookie.Value == "" {
		return Session{}, false
	}
	return s.store.GetSession(cookie.Value)
}

func (s *Server) validCSRF(r *http.Request, session Session) bool {
	if !s.sameOriginIfPresent(r) {
		return false
	}
	provided := r.Header.Get(csrfHeaderName)
	if provided == "" || session.CSRF == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(provided), []byte(session.CSRF)) == 1
}

func (s *Server) sameOriginIfPresent(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		origin = r.Header.Get("Referer")
	}
	if origin == "" {
		return true
	}
	u, err := url.Parse(origin)
	if err != nil || u.Host == "" {
		return false
	}
	return strings.EqualFold(u.Host, r.Host)
}

func (s *Server) cookie(name, value, path string, maxAge int, expires time.Time) *http.Cookie {
	return &http.Cookie{
		Name:     name,
		Value:    value,
		Path:     path,
		MaxAge:   maxAge,
		Expires:  expires,
		HttpOnly: true,
		Secure:   s.cfg.SecureCookies,
		SameSite: http.SameSiteLaxMode,
	}
}

func (s *Server) expiredCookie(name, path string) *http.Cookie {
	return &http.Cookie{
		Name:     name,
		Value:    "",
		Path:     path,
		MaxAge:   -1,
		Expires:  time.Unix(0, 0),
		HttpOnly: true,
		Secure:   s.cfg.SecureCookies,
		SameSite: http.SameSiteLaxMode,
	}
}

func safeReturnTo(candidate, fallback string) string {
	if candidate == "" || !strings.HasPrefix(candidate, "/") || strings.HasPrefix(candidate, "//") || strings.Contains(candidate, "\\") {
		return fallback
	}
	u, err := url.Parse(candidate)
	if err != nil || u.IsAbs() || u.Host != "" {
		return fallback
	}
	return candidate
}

type sessionResponse struct {
	Authenticated  bool      `json:"authenticated"`
	Subject        string    `json:"subject,omitempty"`
	Email          string    `json:"email,omitempty"`
	Name           string    `json:"name,omitempty"`
	Groups         []string  `json:"groups,omitempty"`
	ExpiresAt      time.Time `json:"expiresAt,omitempty"`
	TokenExpiresAt time.Time `json:"tokenExpiresAt,omitempty"`
	CSRFToken      string    `json:"csrfToken,omitempty"`
}

func responseForSession(session Session) sessionResponse {
	return sessionResponse{
		Authenticated:  true,
		Subject:        session.Subject,
		Email:          session.Email,
		Name:           session.Name,
		Groups:         append([]string(nil), session.Groups...),
		ExpiresAt:      session.ExpiresAt,
		TokenExpiresAt: session.TokenExpiry,
		CSRFToken:      session.CSRF,
	}
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
