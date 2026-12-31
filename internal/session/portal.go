package session

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
)

const portalFieldManager = "edge-portal"

type resourceDef struct {
	Key      string
	Group    string
	Version  string
	Resource string
	Kind     string
}

func (d resourceDef) apiVersion() string {
	if d.Group == "" {
		return d.Version
	}
	return d.Group + "/" + d.Version
}

func (d resourceDef) collectionPath(namespace string) string {
	if d.Group == "" {
		return fmt.Sprintf("/api/%s/namespaces/%s/%s", d.Version, url.PathEscape(namespace), d.Resource)
	}
	return fmt.Sprintf("/apis/%s/%s/namespaces/%s/%s", d.Group, d.Version, url.PathEscape(namespace), d.Resource)
}

func (d resourceDef) itemPath(namespace, name string) string {
	return d.collectionPath(namespace) + "/" + url.PathEscape(name)
}

var portalResources = []resourceDef{
	{Key: "backends", Group: "gateway.envoyproxy.io", Version: "v1alpha1", Resource: "backends", Kind: "Backend"},
	{Key: "issuers", Group: "cert-manager.io", Version: "v1", Resource: "issuers", Kind: "Issuer"},
	{Key: "certificates", Group: "cert-manager.io", Version: "v1", Resource: "certificates", Kind: "Certificate"},
	{Key: "listenersets", Group: "gateway.networking.k8s.io", Version: "v1", Resource: "listenersets", Kind: "ListenerSet"},
	{Key: "gateways", Group: "gateway.networking.k8s.io", Version: "v1", Resource: "gateways", Kind: "Gateway"},
	{Key: "httproutes", Group: "gateway.networking.k8s.io", Version: "v1", Resource: "httproutes", Kind: "HTTPRoute"},
	{Key: "egresspolicies", Group: "cilium.io", Version: "v2", Resource: "ciliumnetworkpolicies", Kind: "CiliumNetworkPolicy"},
}

func portalResourceByKey(key string) (resourceDef, bool) {
	for _, d := range portalResources {
		if d.Key == key {
			return d, true
		}
	}
	return resourceDef{}, false
}

var (
	dnsLabelRE     = regexp.MustCompile(`^[a-z0-9]([-a-z0-9]*[a-z0-9])?$`)
	dnsSubdomainRE = regexp.MustCompile(`^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$`)
)

func validNamespaceName(name string) bool {
	return len(name) > 0 && len(name) <= 63 && dnsLabelRE.MatchString(name)
}

func validResourceName(name string) bool {
	return len(name) > 0 && len(name) <= 253 && dnsSubdomainRE.MatchString(name) && !strings.Contains(name, "..")
}

type apiAuth struct {
	Token   string
	Session *Session
	Cookie  bool
}

// apiAuthenticate resolves the per-user Kubernetes credential. An explicit
// Authorization: Bearer token is forwarded as-is for CLI/API automation; a
// browser uses the server-side OIDC session cookie and short-lived token.
func (s *Server) apiAuthenticate(w http.ResponseWriter, r *http.Request) (apiAuth, bool) {
	if s.kube == nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "kubernetes_api_not_configured"})
		return apiAuth{}, false
	}
	if header := strings.TrimSpace(r.Header.Get("Authorization")); header != "" {
		if len(header) < 7 || !strings.EqualFold(header[:7], "Bearer ") {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid_authorization_header"})
			return apiAuth{}, false
		}
		token := strings.TrimSpace(header[7:])
		if token == "" {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthenticated"})
			return apiAuth{}, false
		}
		return apiAuth{Token: token}, true
	}
	session, ok := s.currentSession(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthenticated"})
		return apiAuth{}, false
	}
	now := s.now()
	needsRefresh := !session.TokenExpiry.IsZero() && !now.Add(DefaultRefreshLeeway).Before(session.TokenExpiry)
	if needsRefresh {
		if session.RefreshToken == "" {
			s.store.DeleteSession(session.ID)
			http.SetCookie(w, s.expiredCookie(DefaultSessionCookie, "/"))
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "session_expired"})
			return apiAuth{}, false
		}
		ctx, cancel := context.WithTimeout(r.Context(), oidcTimeout)
		tokens, err := s.provider.Refresh(ctx, session.RefreshToken)
		cancel()
		if err != nil {
			s.logger.Warn("portal token refresh failed", "error", err)
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": "refresh_failed"})
			return apiAuth{}, false
		}
		updated, ok := s.store.UpdateTokens(session.ID, tokens, s.cfg.SessionTTL)
		if !ok {
			http.SetCookie(w, s.expiredCookie(DefaultSessionCookie, "/"))
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "session_expired"})
			return apiAuth{}, false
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
		return apiAuth{}, false
	}
	return apiAuth{Token: token, Session: &session, Cookie: true}, true
}

func (s *Server) apiRequireCSRF(w http.ResponseWriter, r *http.Request, auth apiAuth) bool {
	if !auth.Cookie {
		return true
	}
	if auth.Session == nil || !s.validCSRF(r, *auth.Session) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "invalid_csrf_token"})
		return false
	}
	return true
}

func (s *Server) registerPortalRoutes() {
	s.mux.HandleFunc("GET /api/v1/me", s.handleAPIMe)
	s.mux.HandleFunc("GET /api/v1/tenant/overview", s.handleTenantOverview)
	s.mux.HandleFunc("GET /api/v1/namespaces/{namespace}/overview", s.handleAPIOverview)
	s.mux.HandleFunc("GET /api/v1/namespaces/{namespace}/resources/{resource}", s.handleAPIList)
	s.mux.HandleFunc("POST /api/v1/namespaces/{namespace}/resources/{resource}", s.handleAPIApply)
	s.mux.HandleFunc("GET /api/v1/namespaces/{namespace}/resources/{resource}/{name}", s.handleAPIGet)
	s.mux.HandleFunc("PUT /api/v1/namespaces/{namespace}/resources/{resource}/{name}", s.handleAPIApply)
	s.mux.HandleFunc("DELETE /api/v1/namespaces/{namespace}/resources/{resource}/{name}", s.handleAPIDelete)
}

func (s *Server) handleAPIMe(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	if auth.Cookie && auth.Session != nil {
		resp := responseForSession(*auth.Session)
		writeJSON(w, http.StatusOK, map[string]any{
			"authenticated":  true,
			"authMode":       "session",
			"subject":        resp.Subject,
			"email":          resp.Email,
			"name":           resp.Name,
			"groups":         resp.Groups,
			"expiresAt":      resp.ExpiresAt,
			"tokenExpiresAt": resp.TokenExpiresAt,
			"csrfToken":      resp.CSRFToken,
		})
		return
	}
	// Bearer clients are identified by the Kubernetes API itself.
	payload := map[string]any{"authenticated": true, "authMode": "bearer"}
	resp, err := s.kube.Do(r.Context(), http.MethodPost, "/apis/authentication.k8s.io/v1/selfsubjectreviews", nil, []byte(`{"apiVersion":"authentication.k8s.io/v1","kind":"SelfSubjectReview"}`), "application/json", auth.Token)
	if err == nil {
		defer resp.Body.Close()
		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			var body struct {
				Status struct {
					UserInfo any `json:"userInfo"`
				} `json:"status"`
			}
			if json.NewDecoder(resp.Body).Decode(&body) == nil && body.Status.UserInfo != nil {
				payload["user"] = body.Status.UserInfo
			}
		}
	}
	writeJSON(w, http.StatusOK, payload)
}

func (s *Server) handleAPIOverview(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	ns := r.PathValue("namespace")
	if !validNamespaceName(ns) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_namespace"})
		return
	}
	data, statusCode, errMsg, err := s.buildNamespaceOverview(r.Context(), ns, auth.Token)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
		return
	}
	if statusCode < 200 || statusCode >= 300 {
		writeJSON(w, statusCode, map[string]string{"error": errMsg})
		return
	}
	writeJSON(w, http.StatusOK, data)
}

// buildNamespaceOverview reads the Namespace, its supported Portal resources
// and ResourceQuotas using only the caller's token. It is shared by the
// Namespace overview endpoint and the Tenant overview aggregation.
func (s *Server) buildNamespaceOverview(ctx context.Context, ns, token string) (map[string]any, int, string, error) {
	nsObj, statusCode, errMsg, err := s.kubeGetJSON(ctx, http.MethodGet, "/api/v1/namespaces/"+url.PathEscape(ns), nil, nil, token)
	if err != nil {
		return nil, 0, "", err
	}
	if statusCode < 200 || statusCode >= 300 {
		return nil, statusCode, errMsg, nil
	}
	resources := map[string]any{}
	warnings := []string{}
	quotas := []any{}
	for _, def := range portalResources {
		items, status, message, err := s.kubeListItems(ctx, def, ns, token)
		if err != nil {
			return nil, 0, "", err
		}
		if status < 200 || status >= 300 {
			resources[def.Key] = map[string]any{"items": []any{}, "error": message}
			warnings = append(warnings, fmt.Sprintf("%s: %s", def.Key, message))
			continue
		}
		resources[def.Key] = map[string]any{"items": items}
	}
	// ResourceQuota is core/v1 and useful for the Portal usage view.
	quotaDef := resourceDef{Key: "resourcequotas", Version: "v1", Resource: "resourcequotas", Kind: "ResourceQuota"}
	items, status, message, err := s.kubeListItems(ctx, quotaDef, ns, token)
	if err != nil {
		return nil, 0, "", err
	}
	if status >= 200 && status < 300 {
		quotas = items
	} else {
		warnings = append(warnings, "resourcequotas: "+message)
	}
	// Kubernetes Events give teams controller feedback (for example invalid
	// listeners, certificate issuance failures or Gateway attachment errors).
	events := []any{}
	eventDef := resourceDef{Key: "events", Version: "v1", Resource: "events", Kind: "Event"}
	eventItems, eventStatus, eventMessage, err := s.kubeListItems(ctx, eventDef, ns, token)
	if err != nil {
		return nil, 0, "", err
	}
	if eventStatus >= 200 && eventStatus < 300 {
		events = eventItems
	} else {
		warnings = append(warnings, "events: "+eventMessage)
	}
	return map[string]any{
		"namespace": sanitizeKubeObject(nsObj),
		"quotas":    quotas,
		"resources": resources,
		"events":    events,
		"warnings":  warnings,
	}, http.StatusOK, "", nil
}

func (s *Server) handleAPIList(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	ns := r.PathValue("namespace")
	def, ok := portalResourceByKey(r.PathValue("resource"))
	if !ok {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "unknown_resource"})
		return
	}
	if !validNamespaceName(ns) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_namespace"})
		return
	}
	obj, status, message, err := s.kubeGetJSON(r.Context(), http.MethodGet, def.collectionPath(ns), nil, nil, auth.Token)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
		return
	}
	if status < 200 || status >= 300 {
		writeJSON(w, status, map[string]string{"error": message})
		return
	}
	if items, ok := obj["items"].([]any); ok {
		for i, item := range items {
			if m, ok := item.(map[string]any); ok {
				items[i] = sanitizeKubeObject(m)
			}
		}
		obj["items"] = items
	}
	writeJSON(w, http.StatusOK, obj)
}

func (s *Server) handleAPIGet(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	ns, name := r.PathValue("namespace"), r.PathValue("name")
	def, ok := portalResourceByKey(r.PathValue("resource"))
	if !ok {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "unknown_resource"})
		return
	}
	if !validNamespaceName(ns) || !validResourceName(name) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_namespace_or_name"})
		return
	}
	obj, status, message, err := s.kubeGetJSON(r.Context(), http.MethodGet, def.itemPath(ns, name), nil, nil, auth.Token)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
		return
	}
	if status < 200 || status >= 300 {
		writeJSON(w, status, map[string]string{"error": message})
		return
	}
	writeJSON(w, http.StatusOK, sanitizeKubeObject(obj))
}

func (s *Server) handleAPIApply(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	if !s.apiRequireCSRF(w, r, auth) {
		return
	}
	ns := r.PathValue("namespace")
	def, ok := portalResourceByKey(r.PathValue("resource"))
	if !ok {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "unknown_resource"})
		return
	}
	if !validNamespaceName(ns) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_namespace"})
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
	raw, err := io.ReadAll(r.Body)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_body"})
		return
	}
	name := r.PathValue("name")
	if r.Method == http.MethodPost {
		var metaOnly struct {
			Metadata struct {
				Name string `json:"name"`
			} `json:"metadata"`
		}
		if err := json.Unmarshal(raw, &metaOnly); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_json"})
			return
		}
		name = metaOnly.Metadata.Name
	}
	if !validResourceName(name) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_name"})
		return
	}
	prepared, err := preparePortalApply(raw, ns, name, def)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	query := url.Values{"fieldManager": {portalFieldManager}, "force": {"false"}}
	resp, err := s.kube.Do(r.Context(), http.MethodPatch, def.itemPath(ns, name), query, prepared, "application/apply-patch+yaml", auth.Token)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
		return
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		writeUpstreamAPIError(w, resp.StatusCode, body)
		return
	}
	var obj map[string]any
	if err := json.Unmarshal(body, &obj); err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "invalid_kubernetes_response"})
		return
	}
	writeJSON(w, http.StatusOK, sanitizeKubeObject(obj))
}

func (s *Server) handleAPIDelete(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	if !s.apiRequireCSRF(w, r, auth) {
		return
	}
	ns, name := r.PathValue("namespace"), r.PathValue("name")
	def, ok := portalResourceByKey(r.PathValue("resource"))
	if !ok {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "unknown_resource"})
		return
	}
	if !validNamespaceName(ns) || !validResourceName(name) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_namespace_or_name"})
		return
	}
	resp, err := s.kube.Do(r.Context(), http.MethodDelete, def.itemPath(ns, name), nil, nil, "", auth.Token)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
		return
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		writeUpstreamAPIError(w, resp.StatusCode, body)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"deleted": true})
}

func (s *Server) kubeGetJSON(ctx context.Context, method, path string, query url.Values, body []byte, token string) (map[string]any, int, string, error) {
	resp, err := s.kube.Do(ctx, method, path, query, body, "", token)
	if err != nil {
		return nil, 0, "", err
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return nil, resp.StatusCode, "", err
	}
	var obj map[string]any
	if err := json.Unmarshal(raw, &obj); err != nil {
		return nil, resp.StatusCode, "invalid Kubernetes response", nil
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, resp.StatusCode, kubernetesErrorMessage(raw), nil
	}
	return obj, resp.StatusCode, "", nil
}

func (s *Server) kubeListItems(ctx context.Context, def resourceDef, namespace, token string) ([]any, int, string, error) {
	obj, status, message, err := s.kubeGetJSON(ctx, http.MethodGet, def.collectionPath(namespace), nil, nil, token)
	if err != nil || status < 200 || status >= 300 {
		return []any{}, status, message, err
	}
	rawItems, _ := obj["items"].([]any)
	items := make([]any, 0, len(rawItems))
	for _, raw := range rawItems {
		if item, ok := raw.(map[string]any); ok {
			items = append(items, sanitizeKubeObject(item))
		}
	}
	return items, status, "", nil
}

func preparePortalApply(raw []byte, namespace, name string, def resourceDef) ([]byte, error) {
	var obj map[string]any
	if err := json.Unmarshal(raw, &obj); err != nil {
		return nil, fmt.Errorf("invalid_json")
	}
	if obj == nil {
		return nil, fmt.Errorf("body must be a JSON object")
	}
	if kind, ok := obj["kind"].(string); ok && kind != "" && kind != def.Kind {
		return nil, fmt.Errorf("kind must be %s", def.Kind)
	}
	if apiVersion, ok := obj["apiVersion"].(string); ok && apiVersion != "" && apiVersion != def.apiVersion() {
		return nil, fmt.Errorf("apiVersion must be %s", def.apiVersion())
	}
	obj["apiVersion"] = def.apiVersion()
	obj["kind"] = def.Kind
	delete(obj, "status")
	metadata, _ := obj["metadata"].(map[string]any)
	if metadata == nil {
		metadata = map[string]any{}
	}
	for _, key := range []string{"resourceVersion", "uid", "managedFields", "generation", "creationTimestamp", "selfLink", "deletionTimestamp", "deletionGracePeriodSeconds"} {
		delete(metadata, key)
	}
	if existing, ok := metadata["name"].(string); ok && existing != "" && existing != name {
		return nil, fmt.Errorf("metadata.name does not match request path")
	}
	if existing, ok := metadata["namespace"].(string); ok && existing != "" && existing != namespace {
		return nil, fmt.Errorf("metadata.namespace does not match request path")
	}
	metadata["name"] = name
	metadata["namespace"] = namespace
	obj["metadata"] = metadata
	out, err := json.Marshal(obj)
	if err != nil {
		return nil, err
	}
	return out, nil
}

func sanitizeKubeObject(obj map[string]any) map[string]any {
	if obj == nil {
		return nil
	}
	if metadata, ok := obj["metadata"].(map[string]any); ok {
		delete(metadata, "managedFields")
		delete(metadata, "selfLink")
		delete(metadata, "resourceVersion")
	}
	return obj
}

func kubernetesErrorMessage(raw []byte) string {
	var status struct {
		Message string `json:"message"`
		Reason  string `json:"reason"`
	}
	if json.Unmarshal(raw, &status) == nil && status.Message != "" {
		return status.Message
	}
	if len(raw) == 0 {
		return "Kubernetes request failed"
	}
	if len(raw) > 300 {
		raw = raw[:300]
	}
	return strings.TrimSpace(string(raw))
}

func writeUpstreamAPIError(w http.ResponseWriter, status int, body []byte) {
	if status < 400 || status > 599 {
		status = http.StatusBadGateway
	}
	writeJSON(w, status, map[string]string{"error": kubernetesErrorMessage(body)})
}
