package session

import (
	"context"
	"encoding/json"
	"encoding/pem"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
)

type capturedKubeRequest struct {
	Method      string
	Path        string
	RawQuery    string
	Auth        string
	ContentType string
	Body        []byte
}

type fakeKubeAPI struct {
	t           *testing.T
	server      *httptest.Server
	mu          sync.Mutex
	requests    []capturedKubeRequest
	forbid      map[string]bool
	forbidAdmin bool
}

func newFakeKubeAPI(t *testing.T) *fakeKubeAPI {
	t.Helper()
	f := &fakeKubeAPI{t: t, forbid: map[string]bool{}}
	f.server = httptest.NewTLSServer(http.HandlerFunc(f.handle))
	t.Cleanup(f.server.Close)
	return f
}

func (f *fakeKubeAPI) lastRequest() capturedKubeRequest {
	f.mu.Lock()
	defer f.mu.Unlock()
	if len(f.requests) == 0 {
		return capturedKubeRequest{}
	}
	return f.requests[len(f.requests)-1]
}

func (f *fakeKubeAPI) handle(w http.ResponseWriter, r *http.Request) {
	body, _ := io.ReadAll(r.Body)
	f.mu.Lock()
	f.requests = append(f.requests, capturedKubeRequest{
		Method: r.Method, Path: r.URL.Path, RawQuery: r.URL.RawQuery,
		Auth: r.Header.Get("Authorization"), ContentType: r.Header.Get("Content-Type"), Body: body,
	})
	f.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	if r.URL.Path == "/apis/authentication.k8s.io/v1/selfsubjectreviews" {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"apiVersion": "authentication.k8s.io/v1", "kind": "SelfSubjectReview",
			"status": map[string]any{"userInfo": map[string]any{"username": "oidc:cli-user", "groups": []string{"oidc:retail-portal-editors"}}},
		})
		return
	}
	// Namespace lookup and overview-related reads.
	if r.Method == http.MethodGet && strings.HasPrefix(r.URL.Path, "/api/v1/namespaces/") && strings.Count(r.URL.Path, "/") == 4 {
		ns := strings.TrimPrefix(r.URL.Path, "/api/v1/namespaces/")
		if f.forbid[ns] {
			w.WriteHeader(http.StatusForbidden)
			_ = json.NewEncoder(w).Encode(map[string]any{"kind": "Status", "status": "Failure", "message": "namespaces \"" + ns + "\" is forbidden: nope", "reason": "Forbidden", "code": 403})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"apiVersion": "v1", "kind": "Namespace",
			"metadata": map[string]any{
				"name": ns, "uid": "ns-uid-1", "managedFields": []any{map[string]any{"manager": "kubectl"}},
				"labels":      map[string]any{"capsule.clastix.io/tenant": "retail", "edge.example.com/organization": "retail", "edge.example.com/region": "paris"},
				"annotations": map[string]any{"edge.example.com/metadata-ready": "true", "edge.example.com/zones": "example.com,corp.example.com"},
			},
		})
		return
	}
	if r.Method == http.MethodGet && strings.HasSuffix(r.URL.Path, "/events") {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"apiVersion": "v1", "kind": "EventList",
			"items": []any{
				map[string]any{
					"apiVersion": "v1", "kind": "Event",
					"metadata": map[string]any{"name": "portal.123", "namespace": "retail-prod", "managedFields": []any{map[string]any{"manager": "envoy-gateway"}}},
					"type":     "Warning", "reason": "InvalidListener", "message": "Listener retail-prod-portal is not valid: missing Secret", "count": float64(2),
					"involvedObject": map[string]any{"kind": "ListenerSet", "name": "portal", "namespace": "retail-prod"},
					"source":         map[string]any{"component": "envoy-gateway"},
					"lastTimestamp":  "2026-12-31T21:00:00Z",
				},
				map[string]any{
					"apiVersion": "v1", "kind": "Event",
					"metadata": map[string]any{"name": "web-tls.456", "namespace": "retail-prod"},
					"type":     "Normal", "reason": "Issuing", "message": "The certificate has been successfully issued",
					"count":          float64(1),
					"involvedObject": map[string]any{"kind": "Certificate", "name": "web-tls", "namespace": "retail-prod"},
					"source":         map[string]any{"component": "cert-manager"},
					"lastTimestamp":  "2026-12-31T20:59:00Z",
				},
			},
		})
		return
	}
	if r.Method == http.MethodGet && strings.HasSuffix(r.URL.Path, "/backends") {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"apiVersion": "gateway.envoyproxy.io/v1alpha1", "kind": "BackendList",
			"items": []any{map[string]any{
				"apiVersion": "gateway.envoyproxy.io/v1alpha1", "kind": "Backend",
				"metadata": map[string]any{"name": "portal-origin", "namespace": "retail-prod", "managedFields": []any{map[string]any{"manager": "kubectl"}}},
				"spec":     map[string]any{"endpoints": []any{map[string]any{"fqdn": map[string]any{"hostname": "portal.origin.example.net", "port": 443}}}},
				"status":   map[string]any{"conditions": []any{map[string]any{"type": "Accepted", "status": "True"}}},
			}},
		})
		return
	}
	// Admin API fixtures: Tenants, all Namespaces, shared Gateways/classes,
	// egress and origin CA ConfigMaps.
	f.mu.Lock()
	forbidAdmin := f.forbidAdmin
	f.mu.Unlock()
	if r.URL.Path == "/apis/capsule.clastix.io/v1beta2/tenants" || r.URL.Path == "/api/v1/namespaces" {
		if forbidAdmin {
			w.WriteHeader(http.StatusForbidden)
			_ = json.NewEncoder(w).Encode(map[string]any{"kind": "Status", "status": "Failure", "message": "forbidden: admin list requires edge-platform-admin", "reason": "Forbidden", "code": 403})
			return
		}
	}
	if r.Method == http.MethodGet && r.URL.Path == "/apis/capsule.clastix.io/v1beta2/tenants" {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"apiVersion": "capsule.clastix.io/v1beta2", "kind": "TenantList",
			"items": []any{map[string]any{
				"apiVersion": "capsule.clastix.io/v1beta2", "kind": "Tenant",
				"metadata": map[string]any{
					"name": "retail", "uid": "tenant-uid-1", "managedFields": []any{map[string]any{"manager": "argocd"}},
					"labels":      map[string]any{"app.kubernetes.io/part-of": "edge-platform", "edge.example.com/region": "paris"},
					"annotations": map[string]any{"edge.example.com/entitlements": "shared-public,shared-private,dedicated-public,dedicated-private", "edge.example.com/zones": "example.com,corp.example.com"},
				},
				"spec": map[string]any{"namespaceOptions": map[string]any{"quota": float64(20)}},
			}},
		})
		return
	}
	if r.Method == http.MethodGet && r.URL.Path == "/api/v1/namespaces" {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"apiVersion": "v1", "kind": "NamespaceList",
			"items": []any{
				map[string]any{"apiVersion": "v1", "kind": "Namespace", "metadata": map[string]any{
					"name": "retail-prod", "uid": "ns-uid-1", "managedFields": []any{map[string]any{"manager": "kubectl"}},
					"labels":      map[string]any{"capsule.clastix.io/tenant": "retail", "edge.example.com/metadata-ready": "true"},
					"annotations": map[string]any{"edge.example.com/metadata-ready": "true"},
				}},
				map[string]any{"apiVersion": "v1", "kind": "Namespace", "metadata": map[string]any{
					"name": "edge-system", "labels": map[string]any{"app.kubernetes.io/part-of": "edge-platform"},
				}},
			},
		})
		return
	}
	if r.Method == http.MethodGet && r.URL.Path == "/apis/gateway.networking.k8s.io/v1/gateways" {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"apiVersion": "gateway.networking.k8s.io/v1", "kind": "GatewayList",
			"items": []any{map[string]any{
				"apiVersion": "gateway.networking.k8s.io/v1", "kind": "Gateway",
				"metadata": map[string]any{"name": "shared-public", "namespace": "edge-public-system", "labels": map[string]any{"app.kubernetes.io/part-of": "edge-platform", "edge.example.com/role": "shared-gateway", "edge.example.com/exposure": "public", "edge.example.com/entitlement": "shared-public"}, "managedFields": []any{map[string]any{"manager": "argocd"}}},
				"spec":     map[string]any{"gatewayClassName": "edge-public"},
				"status":   map[string]any{"addresses": []any{map[string]any{"value": "203.0.113.10"}}},
			}},
		})
		return
	}
	if r.Method == http.MethodGet && r.URL.Path == "/apis/gateway.networking.k8s.io/v1/gatewayclasses" {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"apiVersion": "gateway.networking.k8s.io/v1", "kind": "GatewayClassList",
			"items": []any{map[string]any{
				"apiVersion": "gateway.networking.k8s.io/v1", "kind": "GatewayClass",
				"metadata": map[string]any{"name": "edge-public", "labels": map[string]any{"app.kubernetes.io/part-of": "edge-platform", "edge.example.com/exposure": "public", "edge.example.com/entitlement": "dedicated-public"}, "managedFields": []any{map[string]any{"manager": "argocd"}}},
				"spec":     map[string]any{"controllerName": "gateway.envoyproxy.io/gatewayclass-controller"},
			}},
		})
		return
	}
	if r.Method == http.MethodGet && strings.HasPrefix(r.URL.Path, "/apis/cilium.io/v2/namespaces/") && strings.HasSuffix(r.URL.Path, "/ciliumnetworkpolicies") {
		ns := strings.TrimSuffix(strings.TrimPrefix(r.URL.Path, "/apis/cilium.io/v2/namespaces/"), "/ciliumnetworkpolicies")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"apiVersion": "cilium.io/v2", "kind": "CiliumNetworkPolicyList",
			"items": []any{map[string]any{
				"apiVersion": "cilium.io/v2", "kind": "CiliumNetworkPolicy",
				"metadata": map[string]any{"name": "shared-" + ns + "-egress", "namespace": ns},
				"spec":     map[string]any{"egress": []any{}},
			}},
		})
		return
	}
	if r.Method == http.MethodGet && r.URL.Path == "/api/v1/namespaces/edge-platform-system/configmaps" {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"apiVersion": "v1", "kind": "ConfigMapList",
			"items": []any{map[string]any{
				"apiVersion": "v1", "kind": "ConfigMap",
				"metadata": map[string]any{
					"name": "staff-origin-ca", "namespace": "edge-platform-system",
					"labels": map[string]any{"edge.example.com/origin-ca": "true", "edge.example.com/origin-ca-tenant": "retail"},
				},
				"data": map[string]any{"ca.crt": "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n"},
			}},
		})
		return
	}
	if strings.HasPrefix(r.URL.Path, "/api/v1/namespaces/edge-platform-system/configmaps/") {
		name := strings.TrimPrefix(r.URL.Path, "/api/v1/namespaces/edge-platform-system/configmaps/")
		switch r.Method {
		case http.MethodGet:
			_ = json.NewEncoder(w).Encode(map[string]any{
				"apiVersion": "v1", "kind": "ConfigMap",
				"metadata": map[string]any{"name": name, "namespace": "edge-platform-system", "uid": "cm-uid", "managedFields": []any{map[string]any{"manager": "argocd"}}, "labels": map[string]any{"edge.example.com/origin-ca": "true", "edge.example.com/origin-ca-tenant": "retail"}},
				"data":     map[string]any{"ca.crt": "-----BEGIN CERTIFICATE-----"},
			})
		case http.MethodPatch:
			var obj map[string]any
			_ = json.Unmarshal(body, &obj)
			if md, ok := obj["metadata"].(map[string]any); ok {
				md["resourceVersion"] = "7"
				md["managedFields"] = []any{map[string]any{"manager": "edge-portal"}}
			}
			_ = json.NewEncoder(w).Encode(obj)
		case http.MethodDelete:
			_ = json.NewEncoder(w).Encode(map[string]any{"kind": "Status", "status": "Success", "code": 200})
		}
		return
	}
	if strings.HasPrefix(r.URL.Path, "/apis/capsule.clastix.io/v1beta2/tenants/") {
		name := strings.TrimPrefix(r.URL.Path, "/apis/capsule.clastix.io/v1beta2/tenants/")
		switch r.Method {
		case http.MethodGet:
			_ = json.NewEncoder(w).Encode(map[string]any{
				"apiVersion": "capsule.clastix.io/v1beta2", "kind": "Tenant",
				"metadata": map[string]any{"name": name, "uid": "tenant-uid-1", "managedFields": []any{map[string]any{"manager": "argocd"}}},
				"spec":     map[string]any{"namespaceOptions": map[string]any{"quota": float64(20)}},
			})
		case http.MethodPatch:
			var obj map[string]any
			_ = json.Unmarshal(body, &obj)
			if md, ok := obj["metadata"].(map[string]any); ok {
				md["resourceVersion"] = "11"
				md["managedFields"] = []any{map[string]any{"manager": "edge-portal"}}
			}
			obj["status"] = map[string]any{"state": "Active"}
			_ = json.NewEncoder(w).Encode(obj)
		case http.MethodDelete:
			_ = json.NewEncoder(w).Encode(map[string]any{"kind": "Status", "status": "Success", "code": 200})
		}
		return
	}
	if r.Method == http.MethodGet && strings.HasPrefix(r.URL.Path, "/apis/") {
		// Empty list for other resource collections.
		_ = json.NewEncoder(w).Encode(map[string]any{"apiVersion": "v1", "kind": "List", "items": []any{}})
		return
	}
	if r.Method == http.MethodGet && strings.HasSuffix(r.URL.Path, "/resourcequotas") {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"apiVersion": "v1", "kind": "ResourceQuotaList",
			"items": []any{map[string]any{
				"apiVersion": "v1", "kind": "ResourceQuota",
				"metadata": map[string]any{"name": "edge-objects", "namespace": "retail-prod"},
				"spec":     map[string]any{"hard": map[string]any{"count/httproutes.gateway.networking.k8s.io": "50"}},
				"status":   map[string]any{"hard": map[string]any{"count/httproutes.gateway.networking.k8s.io": "50"}, "used": map[string]any{"count/httproutes.gateway.networking.k8s.io": "1"}},
			}},
		})
		return
	}
	if r.Method == http.MethodPatch && strings.Contains(r.URL.Path, "/backends/") {
		var obj map[string]any
		_ = json.Unmarshal(body, &obj)
		// Echo the applied object with a status field to ensure the API strips it.
		obj["status"] = map[string]any{"conditions": []any{map[string]any{"type": "Accepted", "status": "True"}}}
		if md, ok := obj["metadata"].(map[string]any); ok {
			md["resourceVersion"] = "42"
			md["managedFields"] = []any{map[string]any{"manager": "edge-portal"}}
		}
		_ = json.NewEncoder(w).Encode(obj)
		return
	}
	if r.Method == http.MethodDelete && strings.Contains(r.URL.Path, "/backends/") {
		_ = json.NewEncoder(w).Encode(map[string]any{"kind": "Status", "status": "Success", "code": 200})
		return
	}
	if r.Method == http.MethodGet && strings.Contains(r.URL.Path, "/backends/") {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"apiVersion": "gateway.envoyproxy.io/v1alpha1", "kind": "Backend",
			"metadata": map[string]any{"name": "portal-origin", "namespace": "retail-prod", "managedFields": []any{map[string]any{"manager": "kubectl"}}},
		})
		return
	}
	w.WriteHeader(http.StatusNotFound)
	_ = json.NewEncoder(w).Encode(map[string]any{"kind": "Status", "status": "Failure", "message": "not found: " + r.URL.Path, "reason": "NotFound", "code": 404})
}

type portalTestApp struct {
	*testApp
	kube *fakeKubeAPI
}

func newPortalTestApp(t *testing.T) *portalTestApp {
	t.Helper()
	oidc := newFakeOIDC(t)
	kube := newFakeKubeAPI(t)
	appServer := httptest.NewUnstartedServer(nil)
	appURL := "http://" + appServer.Listener.Addr().String()
	certPEM := pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: kube.server.Certificate().Raw})
	caFile := filepath.Join(t.TempDir(), "kube-ca.crt")
	if err := os.WriteFile(caFile, certPEM, 0o600); err != nil {
		t.Fatal(err)
	}
	cfg := testConfig(oidc, appURL)
	cfg.KubeAPIURL = kube.server.URL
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
	proxy, err := NewKubernetesProxy(cfg.KubeAPIURL, transport)
	if err != nil {
		t.Fatal(err)
	}
	sessionServer, err := NewServer(cfg, provider, NewStore(), proxy)
	if err != nil {
		t.Fatal(err)
	}
	appServer.Config.Handler = sessionServer.Handler()
	appServer.Start()
	t.Cleanup(appServer.Close)
	jar, _ := cookiejar.New(nil)
	client := &http.Client{Jar: jar, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	base := &testApp{t: t, server: appServer, oidc: oidc, app: sessionServer, client: client}
	return &portalTestApp{testApp: base, kube: kube}
}

func TestPortalAPISessionOverviewCSRFAndCRUD(t *testing.T) {
	app := newPortalTestApp(t)
	sessionCookie, _, _ := app.login()

	// /api/v1/me with session cookie.
	resp, raw := app.request(http.MethodGet, "/api/v1/me", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("me status = %d body=%s", resp.StatusCode, raw)
	}
	var me map[string]any
	_ = json.Unmarshal(raw, &me)
	if me["authenticated"] != true || me["subject"] != "user-123" || me["authMode"] != "session" || me["csrfToken"] == "" {
		t.Fatalf("unexpected me response: %s", raw)
	}

	// Overview aggregates Namespace, quotas and resources with managedFields stripped.
	resp, raw = app.request(http.MethodGet, "/api/v1/namespaces/retail-prod/overview", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("overview status = %d body=%s", resp.StatusCode, raw)
	}
	var overview struct {
		Namespace map[string]any   `json:"namespace"`
		Quotas    []any            `json:"quotas"`
		Events    []map[string]any `json:"events"`
		Resources map[string]struct {
			Items []map[string]any `json:"items"`
			Error string           `json:"error"`
		} `json:"resources"`
	}
	if err := json.Unmarshal(raw, &overview); err != nil {
		t.Fatal(err)
	}
	if overview.Namespace["metadata"].(map[string]any)["name"] != "retail-prod" {
		t.Fatalf("unexpected overview namespace: %s", raw)
	}
	if _, exists := overview.Namespace["metadata"].(map[string]any)["managedFields"]; exists {
		t.Fatal("managedFields leaked in overview")
	}
	if len(overview.Resources["backends"].Items) != 1 || len(overview.Quotas) != 1 {
		t.Fatalf("overview did not aggregate backends/quotas: %s", raw)
	}
	if len(overview.Events) != 2 || overview.Events[0]["reason"] != "InvalidListener" {
		t.Fatalf("overview did not aggregate Kubernetes Events: %s", raw)
	}
	if _, exists := overview.Events[0]["metadata"].(map[string]any)["managedFields"]; exists {
		t.Fatal("managedFields leaked in overview event")
	}
	if _, exists := overview.Resources["backends"].Items[0]["metadata"].(map[string]any)["managedFields"]; exists {
		t.Fatal("managedFields leaked in overview item")
	}

	// Mutations with cookie auth require CSRF.
	backendBody := `{"apiVersion":"gateway.envoyproxy.io/v1alpha1","kind":"Backend","metadata":{"name":"portal-origin"},"spec":{"endpoints":[{"fqdn":{"hostname":"portal.origin.example.net","port":443}}],"tls":{"sni":"portal.origin.example.net","wellKnownCACertificates":"System"}},"status":{"conditions":[]}}`
	resp, _ = app.request(http.MethodPost, "/api/v1/namespaces/retail-prod/resources/backends", []*http.Cookie{sessionCookie}, map[string]string{"Content-Type": "application/json"}, strings.NewReader(backendBody))
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("create without CSRF = %d, want 403", resp.StatusCode)
	}
	resp, raw = app.request(http.MethodPost, "/api/v1/namespaces/retail-prod/resources/backends", []*http.Cookie{sessionCookie}, map[string]string{
		"Content-Type": "application/json", "X-CSRF-Token": me["csrfToken"].(string),
	}, strings.NewReader(backendBody))
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("create with CSRF = %d body=%s", resp.StatusCode, raw)
	}
	last := app.kube.lastRequest()
	if last.Method != http.MethodPatch || last.Path != "/apis/gateway.envoyproxy.io/v1alpha1/namespaces/retail-prod/backends/portal-origin" {
		t.Fatalf("unexpected upstream request: %+v", last)
	}
	if !strings.Contains(last.RawQuery, "fieldManager=edge-portal") || !strings.Contains(last.RawQuery, "force=false") {
		t.Fatalf("unexpected apply query: %s", last.RawQuery)
	}
	if last.ContentType != "application/apply-patch+yaml" {
		t.Fatalf("unexpected apply content type: %q", last.ContentType)
	}
	if !strings.HasPrefix(last.Auth, "Bearer access-") {
		t.Fatalf("upstream auth did not use session token: %q", last.Auth)
	}
	var sent map[string]any
	if err := json.Unmarshal(last.Body, &sent); err != nil {
		t.Fatal(err)
	}
	if _, exists := sent["status"]; exists {
		t.Fatal("status was forwarded in apply body")
	}
	md := sent["metadata"].(map[string]any)
	if md["name"] != "portal-origin" || md["namespace"] != "retail-prod" {
		t.Fatalf("metadata not normalized for apply: %v", md)
	}
	if strings.Contains(string(raw), "managedFields") || strings.Contains(string(raw), "resourceVersion") {
		t.Fatalf("response leaked server metadata: %s", raw)
	}

	// PUT, GET and DELETE use the same per-user path.
	resp, raw = app.request(http.MethodPut, "/api/v1/namespaces/retail-prod/resources/backends/portal-origin", []*http.Cookie{sessionCookie}, map[string]string{
		"Content-Type": "application/json", "X-CSRF-Token": me["csrfToken"].(string),
	}, strings.NewReader(backendBody))
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("update = %d body=%s", resp.StatusCode, raw)
	}
	resp, raw = app.request(http.MethodGet, "/api/v1/namespaces/retail-prod/resources/backends/portal-origin", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusOK || strings.Contains(string(raw), "managedFields") {
		t.Fatalf("get item = %d body=%s", resp.StatusCode, raw)
	}
	resp, raw = app.request(http.MethodDelete, "/api/v1/namespaces/retail-prod/resources/backends/portal-origin", []*http.Cookie{sessionCookie}, map[string]string{
		"X-CSRF-Token": me["csrfToken"].(string),
	}, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("delete = %d body=%s", resp.StatusCode, raw)
	}

	// Validation and whitelist checks.
	resp, _ = app.request(http.MethodGet, "/api/v1/namespaces/retail-prod/resources/secrets", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("unlisted resource = %d, want 404", resp.StatusCode)
	}
	resp, _ = app.request(http.MethodPost, "/api/v1/namespaces/retail-prod/resources/backends", []*http.Cookie{sessionCookie}, map[string]string{
		"Content-Type": "application/json", "X-CSRF-Token": me["csrfToken"].(string),
	}, strings.NewReader(`{"apiVersion":"gateway.envoyproxy.io/v1alpha1","kind":"Service","metadata":{"name":"x"}}`))
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("kind mismatch = %d, want 400", resp.StatusCode)
	}

	// The API service no longer embeds the Next.js frontend. Only API/session
	// routes are served here; unknown paths stay 404.
	resp, _ = app.request(http.MethodGet, "/", nil, nil, nil)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("API service root = %d, want 404 (frontend is served by the Next.js app)", resp.StatusCode)
	}
}

func TestPortalAPIBearerAuthAndUpstreamErrors(t *testing.T) {
	app := newPortalTestApp(t)
	// No credentials fails closed.
	resp, _ := app.request(http.MethodGet, "/api/v1/namespaces/retail-prod/overview", nil, nil, nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("unauthenticated overview = %d, want 401", resp.StatusCode)
	}

	// Effective identity comes from Kubernetes SelfSubjectReview.
	resp, raw := app.request(http.MethodGet, "/api/v1/me", nil, map[string]string{"Authorization": "Bearer cli-token"}, nil)
	if resp.StatusCode != http.StatusOK || !strings.Contains(string(raw), "cli-user") || !strings.Contains(string(raw), `"authMode":"bearer"`) {
		t.Fatalf("bearer me = %d body=%s", resp.StatusCode, raw)
	}
	// Bearer requests forward the caller token and do not require CSRF.
	resp, raw = app.request(http.MethodGet, "/api/v1/namespaces/retail-prod/overview", nil, map[string]string{"Authorization": "Bearer cli-token"}, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("bearer overview = %d body=%s", resp.StatusCode, raw)
	}
	if got := app.kube.lastRequest().Auth; got != "Bearer cli-token" {
		t.Fatalf("upstream bearer auth = %q", got)
	}
	backendBody := `{"apiVersion":"gateway.envoyproxy.io/v1alpha1","kind":"Backend","metadata":{"name":"portal-origin"},"spec":{}}`
	resp, raw = app.request(http.MethodPost, "/api/v1/namespaces/retail-prod/resources/backends", nil, map[string]string{
		"Authorization": "Bearer cli-token", "Content-Type": "application/json",
	}, strings.NewReader(backendBody))
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("bearer create = %d body=%s", resp.StatusCode, raw)
	}
	if got := app.kube.lastRequest().Auth; got != "Bearer cli-token" {
		t.Fatalf("upstream apply bearer auth = %q", got)
	}

	// Upstream Kubernetes failures keep their status/message and do not leak internals.
	app.kube.mu.Lock()
	app.kube.forbid["forbidden-ns"] = true
	app.kube.mu.Unlock()
	resp, raw = app.request(http.MethodGet, "/api/v1/namespaces/forbidden-ns/overview", nil, map[string]string{"Authorization": "Bearer cli-token"}, nil)
	if resp.StatusCode != http.StatusForbidden || !strings.Contains(string(raw), "is forbidden") {
		t.Fatalf("upstream error mapping = %d body=%s", resp.StatusCode, raw)
	}
}
