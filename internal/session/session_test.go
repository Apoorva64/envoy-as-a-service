package session

import (
	"bufio"
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

type oidcCode struct {
	nonce       string
	challenge   string
	redirectURI string
	nonceBroken bool
}

type fakeOIDC struct {
	t                    *testing.T
	server               *httptest.Server
	key                  *rsa.PrivateKey
	clientID             string
	clientSecret         string
	mu                   sync.Mutex
	codes                map[string]oidcCode
	refreshTokens        map[string]bool
	accessCounter        int
	expiresIn            int
	tokenReqs            []url.Values
	refreshIDToken       bool
	refreshNonceOverride string
}

func newFakeOIDC(t *testing.T) *fakeOIDC {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	f := &fakeOIDC{
		t:              t,
		key:            key,
		clientID:       "edge-portal",
		clientSecret:   "test-secret",
		codes:          map[string]oidcCode{},
		refreshTokens:  map[string]bool{"seed-refresh": true},
		expiresIn:      3600,
		refreshIDToken: true,
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/.well-known/openid-configuration", func(w http.ResponseWriter, _ *http.Request) {
		base := f.server.URL
		_ = json.NewEncoder(w).Encode(map[string]any{
			"issuer":                                base,
			"authorization_endpoint":                base + "/authorize",
			"token_endpoint":                        base + "/token",
			"jwks_uri":                              base + "/keys",
			"response_types_supported":              []string{"code"},
			"subject_types_supported":               []string{"public"},
			"id_token_signing_alg_values_supported": []string{"RS256"},
			"scopes_supported":                      []string{"openid", "profile", "email", "offline_access"},
		})
	})
	mux.HandleFunc("/keys", func(w http.ResponseWriter, _ *http.Request) {
		n := base64.RawURLEncoding.EncodeToString(f.key.N.Bytes())
		e := base64.RawURLEncoding.EncodeToString(big.NewInt(int64(f.key.E)).Bytes())
		_ = json.NewEncoder(w).Encode(map[string]any{
			"keys": []any{map[string]any{"kty": "RSA", "kid": "test-key", "use": "sig", "alg": "RS256", "n": n, "e": e}},
		})
	})
	mux.HandleFunc("/token", f.handleToken)
	f.server = httptest.NewServer(mux)
	t.Cleanup(f.server.Close)
	return f
}

func (f *fakeOIDC) issueIDToken(nonce string, subject, email, name string, groups []string, exp time.Time) string {
	header := map[string]any{"alg": "RS256", "kid": "test-key", "typ": "JWT"}
	claims := map[string]any{
		"iss":                f.server.URL,
		"sub":                subject,
		"aud":                f.clientID,
		"exp":                exp.Unix(),
		"iat":                time.Now().Add(-time.Minute).Unix(),
		"email":              email,
		"email_verified":     true,
		"name":               name,
		"preferred_username": "portal-user",
		"groups":             groups,
	}
	if nonce != "" {
		claims["nonce"] = nonce
	}
	headerJSON, _ := json.Marshal(header)
	claimsJSON, _ := json.Marshal(claims)
	signingInput := base64.RawURLEncoding.EncodeToString(headerJSON) + "." + base64.RawURLEncoding.EncodeToString(claimsJSON)
	digest := sha256.Sum256([]byte(signingInput))
	sig, err := rsa.SignPKCS1v15(rand.Reader, f.key, crypto.SHA256, digest[:])
	if err != nil {
		f.t.Fatal(err)
	}
	return signingInput + "." + base64.RawURLEncoding.EncodeToString(sig)
}

// authorize simulates the IdP authorization endpoint after the browser is
// redirected. It validates the authorization request and returns a code.
func (f *fakeOIDC) authorize(authURL string) (code, state, nonce string) {
	f.t.Helper()
	u, err := url.Parse(authURL)
	if err != nil {
		f.t.Fatal(err)
	}
	q := u.Query()
	if q.Get("response_type") != "code" || q.Get("client_id") != f.clientID || q.Get("redirect_uri") == "" {
		f.t.Fatalf("unexpected authorization request: %s", authURL)
	}
	if q.Get("code_challenge_method") != "S256" || q.Get("code_challenge") == "" {
		f.t.Fatalf("PKCE S256 challenge missing: %s", authURL)
	}
	if !strings.Contains(q.Get("scope"), "openid") {
		f.t.Fatalf("openid scope missing: %s", authURL)
	}
	state = q.Get("state")
	nonce = q.Get("nonce")
	if state == "" || nonce == "" {
		f.t.Fatalf("state or nonce missing: %s", authURL)
	}
	buf := make([]byte, 24)
	_, _ = rand.Read(buf)
	code = base64.RawURLEncoding.EncodeToString(buf)
	f.mu.Lock()
	f.codes[code] = oidcCode{nonce: nonce, challenge: q.Get("code_challenge"), redirectURI: q.Get("redirect_uri")}
	f.mu.Unlock()
	return code, state, nonce
}

func (f *fakeOIDC) handleToken(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method", http.StatusMethodNotAllowed)
		return
	}
	_ = r.ParseForm()
	user, pass, ok := r.BasicAuth()
	if !ok || user != f.clientID || pass != f.clientSecret {
		http.Error(w, `{"error":"invalid_client"}`, http.StatusUnauthorized)
		return
	}
	f.mu.Lock()
	f.tokenReqs = append(f.tokenReqs, r.PostForm)
	expiresIn := f.expiresIn
	f.mu.Unlock()
	grant := r.PostForm.Get("grant_type")
	expiry := time.Now().Add(time.Duration(expiresIn) * time.Second)
	switch grant {
	case "authorization_code":
		code := r.PostForm.Get("code")
		f.mu.Lock()
		record, exists := f.codes[code]
		delete(f.codes, code)
		f.mu.Unlock()
		if !exists {
			http.Error(w, `{"error":"invalid_grant"}`, http.StatusBadRequest)
			return
		}
		if record.redirectURI != r.PostForm.Get("redirect_uri") {
			http.Error(w, `{"error":"invalid_grant"}`, http.StatusBadRequest)
			return
		}
		verifier := r.PostForm.Get("code_verifier")
		if verifier == "" || PKCEChallenge(verifier) != record.challenge {
			http.Error(w, `{"error":"invalid_grant","error_description":"pkce"}`, http.StatusBadRequest)
			return
		}
		f.mu.Lock()
		f.accessCounter++
		access := fmt.Sprintf("access-%d", f.accessCounter)
		refresh := fmt.Sprintf("refresh-%d", f.accessCounter)
		f.refreshTokens[refresh] = true
		f.mu.Unlock()
		nonce := record.nonce
		if record.nonceBroken {
			nonce = "wrong-nonce"
		}
		idToken := f.issueIDToken(nonce, "user-123", "portal@example.com", "Portal User", []string{"oidc:retail-portal-editors"}, expiry)
		writeTokenResponse(w, access, refresh, idToken, expiresIn)
	case "refresh_token":
		refresh := r.PostForm.Get("refresh_token")
		f.mu.Lock()
		valid := f.refreshTokens[refresh]
		refreshIDToken := f.refreshIDToken
		f.accessCounter++
		access := fmt.Sprintf("access-%d", f.accessCounter)
		newRefresh := fmt.Sprintf("refresh-%d", f.accessCounter)
		f.refreshTokens[newRefresh] = true
		f.mu.Unlock()
		if !valid {
			http.Error(w, `{"error":"invalid_grant"}`, http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		resp := map[string]any{"access_token": access, "token_type": "Bearer", "expires_in": expiresIn, "refresh_token": newRefresh}
		if refreshIDToken {
			resp["id_token"] = f.issueIDToken("", "user-123", "portal@example.com", "Portal User", []string{"oidc:retail-portal-editors"}, expiry)
		}
		_ = json.NewEncoder(w).Encode(resp)
	default:
		http.Error(w, `{"error":"unsupported_grant_type"}`, http.StatusBadRequest)
	}
}

func writeTokenResponse(w http.ResponseWriter, access, refresh, idToken string, expiresIn int) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"access_token":  access,
		"token_type":    "Bearer",
		"expires_in":    expiresIn,
		"refresh_token": refresh,
		"id_token":      idToken,
	})
}

func testConfig(oidc *fakeOIDC, appURL string) Config {
	return Config{
		Issuer:              oidc.server.URL,
		ClientID:            oidc.clientID,
		ClientSecret:        oidc.clientSecret,
		RedirectURL:         appURL + "/auth/callback",
		Scopes:              []string{"openid", "profile", "email", "offline_access"},
		PostLoginPath:       "/",
		SessionTTL:          time.Hour,
		TransactionTTL:      5 * time.Minute,
		SecureCookies:       true,
		AllowInsecureIssuer: true,
	}
}

type testApp struct {
	t      *testing.T
	server *httptest.Server
	oidc   *fakeOIDC
	app    *Server
	client *http.Client
}

func newTestApp(t *testing.T, oidc *fakeOIDC, mutate func(*Config)) *testApp {
	t.Helper()
	// Start a placeholder server to learn its URL, then replace the handler.
	appServer := httptest.NewUnstartedServer(nil)
	cfg := testConfig(oidc, "http://"+appServer.Listener.Addr().String())
	if mutate != nil {
		mutate(&cfg)
	}
	provider, err := NewOIDCProvider(context.Background(), cfg)
	if err != nil {
		t.Fatalf("OIDC provider: %v", err)
	}
	app, err := NewServer(cfg, provider, NewStore(), nil)
	if err != nil {
		t.Fatalf("session server: %v", err)
	}
	appServer.Config.Handler = app.Handler()
	appServer.Start()
	t.Cleanup(appServer.Close)
	jar, _ := cookiejar.New(nil)
	return &testApp{
		t:      t,
		server: appServer,
		oidc:   oidc,
		app:    app,
		client: &http.Client{
			Jar:           jar,
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		},
	}
}

func (a *testApp) login() (sessionCookie *http.Cookie, code, state string) {
	a.t.Helper()
	resp, err := a.client.Get(a.server.URL + "/auth/login?return_to=/portal")
	if err != nil {
		a.t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusFound {
		a.t.Fatalf("login status = %d", resp.StatusCode)
	}
	location := resp.Header.Get("Location")
	code, state, _ = a.oidc.authorize(location)
	var txCookie *http.Cookie
	for _, c := range resp.Cookies() {
		if c.Name == DefaultTransactionCookie {
			txCookie = c
		}
	}
	if txCookie == nil {
		a.t.Fatal("login did not set transaction cookie")
	}
	if !txCookie.HttpOnly || !txCookie.Secure || txCookie.SameSite != http.SameSiteLaxMode || txCookie.Path != "/auth" {
		a.t.Fatalf("transaction cookie attributes insecure: %+v", txCookie)
	}
	callbackURL := a.server.URL + "/auth/callback?code=" + url.QueryEscape(code) + "&state=" + url.QueryEscape(state)
	req, _ := http.NewRequest(http.MethodGet, callbackURL, nil)
	// Secure cookies are not automatically sent over the httptest http URL, so
	// attach the cookie explicitly after checking its attributes.
	req.AddCookie(txCookie)
	cbResp, err := a.client.Do(req)
	if err != nil {
		a.t.Fatal(err)
	}
	defer cbResp.Body.Close()
	if cbResp.StatusCode != http.StatusSeeOther {
		body, _ := io.ReadAll(cbResp.Body)
		a.t.Fatalf("callback status = %d body=%s", cbResp.StatusCode, body)
	}
	if cbResp.Header.Get("Location") != "/portal" {
		a.t.Fatalf("callback redirect = %q, want /portal", cbResp.Header.Get("Location"))
	}
	for _, c := range cbResp.Cookies() {
		if c.Name == DefaultSessionCookie {
			sessionCookie = c
		}
	}
	if sessionCookie == nil {
		a.t.Fatal("callback did not set session cookie")
	}
	if !sessionCookie.HttpOnly || !sessionCookie.Secure || sessionCookie.SameSite != http.SameSiteLaxMode || sessionCookie.Path != "/" {
		a.t.Fatalf("session cookie attributes insecure: %+v", sessionCookie)
	}
	return sessionCookie, code, state
}

func (a *testApp) request(method, path string, cookies []*http.Cookie, headers map[string]string, body io.Reader) (*http.Response, []byte) {
	a.t.Helper()
	req, err := http.NewRequest(method, a.server.URL+path, body)
	if err != nil {
		a.t.Fatal(err)
	}
	for _, c := range cookies {
		req.AddCookie(c)
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	resp, err := a.client.Do(req)
	if err != nil {
		a.t.Fatal(err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	return resp, raw
}

func decodeSession(t *testing.T, raw []byte) sessionResponse {
	t.Helper()
	var out sessionResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		t.Fatalf("decode session response %q: %v", raw, err)
	}
	return out
}

func TestAuthorizationCodePKCESessionRefreshAndLogout(t *testing.T) {
	oidc := newFakeOIDC(t)
	app := newTestApp(t, oidc, nil)
	sessionCookie, _, _ := app.login()

	// Session status exposes identity and CSRF token but never tokens.
	resp, raw := app.request(http.MethodGet, "/api/session", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("session status = %d", resp.StatusCode)
	}
	if strings.Contains(string(raw), "access-") || strings.Contains(string(raw), "refresh-") || strings.Contains(string(raw), "eyJ") {
		t.Fatalf("session response leaked token material: %s", raw)
	}
	info := decodeSession(t, raw)
	if !info.Authenticated || info.Email != "portal@example.com" || info.Subject != "user-123" || info.CSRFToken == "" {
		t.Fatalf("unexpected session: %+v", info)
	}
	if len(info.Groups) != 1 || info.Groups[0] != "oidc:retail-portal-editors" {
		t.Fatalf("groups = %v", info.Groups)
	}

	// Some providers omit id_token on refresh; existing claims must be kept.
	oidc.mu.Lock()
	oidc.refreshIDToken = false
	oidc.mu.Unlock()

	// Refresh requires the session-bound CSRF token.
	resp, _ = app.request(http.MethodPost, "/api/session/refresh", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("refresh without CSRF = %d, want 403", resp.StatusCode)
	}
	resp, _ = app.request(http.MethodPost, "/api/session/refresh", []*http.Cookie{sessionCookie}, map[string]string{"X-CSRF-Token": "wrong"}, nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("refresh with wrong CSRF = %d, want 403", resp.StatusCode)
	}
	resp, _ = app.request(http.MethodPost, "/api/session/refresh", []*http.Cookie{sessionCookie}, map[string]string{"X-CSRF-Token": info.CSRFToken, "Origin": "https://evil.example"}, nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("refresh cross-origin = %d, want 403", resp.StatusCode)
	}
	resp, raw = app.request(http.MethodPost, "/api/session/refresh", []*http.Cookie{sessionCookie}, map[string]string{"X-CSRF-Token": info.CSRFToken}, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("refresh status = %d body=%s", resp.StatusCode, raw)
	}
	refreshed := decodeSession(t, raw)
	if !refreshed.Authenticated || refreshed.Email != "portal@example.com" {
		t.Fatalf("refresh response = %+v", refreshed)
	}
	oidc.mu.Lock()
	if len(oidc.tokenReqs) != 2 || oidc.tokenReqs[1].Get("grant_type") != "refresh_token" || oidc.tokenReqs[1].Get("refresh_token") == "" {
		t.Fatalf("unexpected OIDC token requests: %+v", oidc.tokenReqs)
	}
	oidc.mu.Unlock()
	// Server-side refresh token was rotated; verify through the store.
	sess, ok := app.app.Store().GetSession(sessionCookie.Value)
	if !ok || sess.RefreshToken == "refresh-1" || sess.AccessToken == "access-1" {
		t.Fatalf("refresh did not rotate server-side tokens: %+v", sess)
	}

	// Logout requires CSRF and invalidates the server-side session.
	resp, _ = app.request(http.MethodPost, "/auth/logout", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("logout without CSRF = %d, want 403", resp.StatusCode)
	}
	resp, _ = app.request(http.MethodPost, "/auth/logout", []*http.Cookie{sessionCookie}, map[string]string{"X-CSRF-Token": info.CSRFToken}, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("logout status = %d", resp.StatusCode)
	}
	resp, raw = app.request(http.MethodGet, "/api/session", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusOK || decodeSession(t, raw).Authenticated {
		t.Fatalf("session still active after logout: %s", raw)
	}
}

func TestLoginCallbackRejectsBadStateCookieAndNonce(t *testing.T) {
	oidc := newFakeOIDC(t)
	app := newTestApp(t, oidc, nil)

	// No transaction cookie -> fail.
	resp, _ := app.request(http.MethodGet, "/auth/callback?code=x&state=y", nil, nil, nil)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("callback without transaction cookie = %d", resp.StatusCode)
	}

	// Wrong state consumes the transaction and does not create a session.
	resp, err := app.client.Get(app.server.URL + "/auth/login")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	code, state, _ := oidc.authorize(resp.Header.Get("Location"))
	var txCookie *http.Cookie
	for _, c := range resp.Cookies() {
		if c.Name == DefaultTransactionCookie {
			txCookie = c
		}
	}
	req, _ := http.NewRequest(http.MethodGet, app.server.URL+"/auth/callback?code="+code+"&state=wrong", nil)
	req.AddCookie(txCookie)
	bad, err := app.client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(bad.Body)
	bad.Body.Close()
	if bad.StatusCode != http.StatusBadRequest || len(bad.Cookies()) == 0 {
		t.Fatalf("bad state status=%d body=%s", bad.StatusCode, body)
	}
	for _, c := range bad.Cookies() {
		if c.Name == DefaultSessionCookie {
			t.Fatal("session cookie set for bad state")
		}
	}
	// Replaying the consumed transaction with the correct state also fails.
	req, _ = http.NewRequest(http.MethodGet, app.server.URL+"/auth/callback?code="+code+"&state="+url.QueryEscape(state), nil)
	req.AddCookie(txCookie)
	replay, _ := app.client.Do(req)
	replay.Body.Close()
	if replay.StatusCode != http.StatusBadRequest {
		t.Fatalf("replayed callback = %d, want 400", replay.StatusCode)
	}

	// ID token nonce mismatch is rejected after code exchange.
	resp, _ = app.client.Get(app.server.URL + "/auth/login")
	resp.Body.Close()
	code, state, nonce := oidc.authorize(resp.Header.Get("Location"))
	oidc.mu.Lock()
	rec := oidc.codes[code]
	rec.nonce = "other-nonce"
	oidc.codes[code] = rec
	oidc.mu.Unlock()
	_ = nonce
	for _, c := range resp.Cookies() {
		if c.Name == DefaultTransactionCookie {
			txCookie = c
		}
	}
	req, _ = http.NewRequest(http.MethodGet, app.server.URL+"/auth/callback?code="+code+"&state="+url.QueryEscape(state), nil)
	req.AddCookie(txCookie)
	nonceResp, err := app.client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	nonceResp.Body.Close()
	if nonceResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("nonce mismatch status = %d, want 401", nonceResp.StatusCode)
	}
	for _, c := range nonceResp.Cookies() {
		if c.Name == DefaultSessionCookie {
			t.Fatal("session cookie set for invalid nonce")
		}
	}
}

func TestSecureCookieDefaultsAndSafeReturnTo(t *testing.T) {
	oidc := newFakeOIDC(t)
	cfg := testConfig(oidc, "http://localhost:8084/auth/callback")
	cfg.SecureCookies = false
	cfg.AllowInsecureIssuer = false
	if err := cfg.Normalize(); err == nil {
		t.Fatal("insecure cookie configuration accepted outside local development")
	}
	if got := safeReturnTo("https://evil.example", "/"); got != "/" {
		t.Fatalf("open redirect not blocked: %q", got)
	}
	if got := safeReturnTo("//evil.example", "/"); got != "/" {
		t.Fatalf("protocol-relative redirect not blocked: %q", got)
	}
	if got := safeReturnTo("/portal/routes", "/"); got != "/portal/routes" {
		t.Fatalf("local return path rejected: %q", got)
	}
	if strings.Contains(PKCEChallenge("verifier"), "=") {
		t.Fatalf("PKCE challenge is not base64url without padding: %q", PKCEChallenge("verifier"))
	}
}

func TestKubernetesProxyStripsSpoofedHeadersAndStreams(t *testing.T) {
	oidc := newFakeOIDC(t)
	appServer := httptest.NewUnstartedServer(nil)
	appURL := "http://" + appServer.Listener.Addr().String()

	var (
		mu             sync.Mutex
		gotHeaders     http.Header
		gotPath        string
		gotQuery       string
		gotHost        string
		upstreamCancel = make(chan struct{})
	)
	apiServer := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		gotHeaders = r.Header.Clone()
		gotPath = r.URL.Path
		gotQuery = r.URL.RawQuery
		gotHost = r.Host
		mu.Unlock()
		if r.URL.Query().Get("watch") == "true" {
			flusher, ok := w.(http.Flusher)
			if !ok {
				http.Error(w, "no flusher", http.StatusInternalServerError)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusOK)
			_, _ = io.WriteString(w, "{\"type\":\"ADDED\"}\n")
			flusher.Flush()
			<-r.Context().Done()
			close(upstreamCancel)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `{"kind":"ConfigMapList"}`)
	}))
	defer apiServer.Close()

	// Trust the httptest API server certificate via the configured CA file.
	certPEM := pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: apiServer.Certificate().Raw})
	caFile := filepath.Join(t.TempDir(), "kube-ca.crt")
	if err := os.WriteFile(caFile, certPEM, 0o600); err != nil {
		t.Fatal(err)
	}
	cfg := testConfig(oidc, appURL)
	cfg.KubeAPIURL = apiServer.URL
	cfg.KubeCAFile = caFile
	cfg.KubeTokenSource = "access_token"
	provider, err := NewOIDCProvider(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	transport, err := NewKubeTransport(cfg)
	if err != nil {
		t.Fatal(err)
	}
	kube, err := NewKubernetesProxy(cfg.KubeAPIURL, transport)
	if err != nil {
		t.Fatal(err)
	}
	sessionServer, err := NewServer(cfg, provider, NewStore(), kube)
	if err != nil {
		t.Fatal(err)
	}
	appServer.Config.Handler = sessionServer.Handler()
	appServer.Start()
	defer appServer.Close()
	jar, _ := cookiejar.New(nil)
	client := &http.Client{Jar: jar, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	a := &testApp{t: t, server: appServer, oidc: oidc, app: sessionServer, client: client}
	sessionCookie, _, _ := a.login()
	sess, _ := sessionServer.Store().GetSession(sessionCookie.Value)

	// Normal request: incoming Authorization, impersonation, forwarding and
	// cookies must all be stripped, and the session token forwarded instead.
	req, _ := http.NewRequest(http.MethodGet, appServer.URL+"/k8s/api/v1/namespaces/retail-prod/configmaps?labelSelector=a%3Db", nil)
	req.AddCookie(sessionCookie)
	for k, values := range map[string][]string{
		"Authorization":       {"Bearer attacker"},
		"Impersonate-User":    {"cluster-admin"},
		"Impersonate-Group":   {"system:masters"},
		"Impersonate-Uid":     {"attacker-uid"},
		"X-Remote-User":       {"admin"},
		"X-Remote-Group":      {"system:masters"},
		"X-Forwarded-For":     {"203.0.113.9"},
		"X-Forwarded-Host":    {"evil.example"},
		"Forwarded":           {"for=203.0.113.9"},
		"X-Real-IP":           {"203.0.113.9"},
		"X-Original-URL":      {"/api/v1/secrets"},
		"Proxy-Authorization": {"Basic Zm9vOmJhcg=="},
		"Connection":          {"keep-alive, Impersonate-Extra"},
		"Impersonate-Extra":   {"evil"},
	} {
		for _, v := range values {
			req.Header.Add(k, v)
		}
	}
	rawResp, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	rawBody, _ := io.ReadAll(rawResp.Body)
	rawResp.Body.Close()
	if rawResp.StatusCode != http.StatusOK {
		t.Fatalf("proxy status = %d body=%s", rawResp.StatusCode, rawBody)
	}
	mu.Lock()
	if gotPath != "/api/v1/namespaces/retail-prod/configmaps" || gotQuery != "labelSelector=a%3Db" {
		t.Fatalf("upstream path/query = %q?%s", gotPath, gotQuery)
	}
	if gotHost != strings.TrimPrefix(apiServer.URL, "https://") {
		t.Fatalf("upstream Host = %q, want fixed API host", gotHost)
	}
	if gotHeaders.Get("Authorization") != "Bearer "+sess.AccessToken {
		t.Fatalf("upstream Authorization = %q, want per-user session token", gotHeaders.Get("Authorization"))
	}
	for _, forbidden := range []string{"Impersonate-User", "Impersonate-Group", "Impersonate-Uid", "Impersonate-Extra", "X-Remote-User", "X-Remote-Group", "X-Forwarded-For", "X-Forwarded-Host", "Forwarded", "X-Real-IP", "X-Original-URL", "Proxy-Authorization", "Cookie"} {
		if values := gotHeaders.Values(forbidden); len(values) != 0 {
			t.Fatalf("spoofed header %s reached API server: %v", forbidden, values)
		}
	}
	mu.Unlock()

	// Watch/streaming: first event is delivered before the upstream finishes,
	// and client cancellation propagates to the API server.
	watchCtx, cancel := context.WithCancel(context.Background())
	watchReq, _ := http.NewRequestWithContext(watchCtx, http.MethodGet, appServer.URL+"/k8s/api/v1/namespaces/retail-prod/configmaps?watch=true", nil)
	watchReq.AddCookie(sessionCookie)
	watchResp, err := (&http.Client{Transport: &http.Transport{}}).Do(watchReq)
	if err != nil {
		t.Fatal(err)
	}
	reader := bufio.NewReader(watchResp.Body)
	lineCh := make(chan string, 1)
	go func() {
		line, _ := reader.ReadString('\n')
		lineCh <- line
	}()
	select {
	case line := <-lineCh:
		if !strings.Contains(line, "ADDED") {
			t.Fatalf("unexpected watch line %q", line)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("watch response was buffered instead of flushed")
	}
	cancel()
	watchResp.Body.Close()
	select {
	case <-upstreamCancel:
	case <-time.After(3 * time.Second):
		t.Fatal("client cancellation did not propagate to upstream watch")
	}

	// Unauthenticated proxy request fails closed. Use a fresh client without
	// the test jar so no session cookie is attached.
	unauthResp, err := (&http.Client{}).Get(appServer.URL + "/k8s/api/v1/namespaces")
	if err != nil {
		t.Fatal(err)
	}
	unauthResp.Body.Close()
	if unauthResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("unauthenticated proxy status = %d, want 401", unauthResp.StatusCode)
	}
}

func TestKubernetesProxyRefreshesExpiredUserTokenServerSide(t *testing.T) {
	oidc := newFakeOIDC(t)
	appServer := httptest.NewUnstartedServer(nil)
	appURL := "http://" + appServer.Listener.Addr().String()
	var mu sync.Mutex
	var gotAuth string
	apiServer := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		gotAuth = r.Header.Get("Authorization")
		mu.Unlock()
		w.WriteHeader(http.StatusOK)
		_, _ = io.WriteString(w, "{}")
	}))
	defer apiServer.Close()
	certPEM := pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: apiServer.Certificate().Raw})
	caFile := filepath.Join(t.TempDir(), "kube-ca.crt")
	if err := os.WriteFile(caFile, certPEM, 0o600); err != nil {
		t.Fatal(err)
	}
	cfg := testConfig(oidc, appURL)
	cfg.KubeAPIURL = apiServer.URL
	cfg.KubeCAFile = caFile
	provider, err := NewOIDCProvider(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	transport, _ := NewKubeTransport(cfg)
	kube, _ := NewKubernetesProxy(cfg.KubeAPIURL, transport)
	store := NewStore()
	sessionServer, _ := NewServer(cfg, provider, store, kube)
	appServer.Config.Handler = sessionServer.Handler()
	appServer.Start()
	defer appServer.Close()
	jar, _ := cookiejar.New(nil)
	client := &http.Client{Jar: jar, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	a := &testApp{t: t, server: appServer, oidc: oidc, app: sessionServer, client: client}
	sessionCookie, _, _ := a.login()
	// Force token expiry while the browser session remains valid.
	store.mu.Lock()
	store.sessions[sessionCookie.Value].TokenExpiry = time.Now().Add(-time.Minute)
	store.mu.Unlock()
	resp, _ := a.request(http.MethodGet, "/k8s/api/v1/namespaces", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("proxy with expired user token status = %d", resp.StatusCode)
	}
	mu.Lock()
	auth := gotAuth
	mu.Unlock()
	if auth == "" || auth == "Bearer access-1" || !strings.HasPrefix(auth, "Bearer access-") {
		t.Fatalf("proxy did not forward refreshed token: %q", auth)
	}
	oidc.mu.Lock()
	last := oidc.tokenReqs[len(oidc.tokenReqs)-1]
	oidc.mu.Unlock()
	if last.Get("grant_type") != "refresh_token" {
		t.Fatalf("last OIDC grant = %q, want refresh_token", last.Get("grant_type"))
	}
}

// Ensure the helper types compile with standard x509 use.
var _ = x509.Certificate{}
