package session

import (
	"encoding/json"
	"encoding/pem"
	"net/http"
	"strings"
	"testing"
)

func TestAdminAPIOverviewAndAccessGate(t *testing.T) {
	app := newPortalTestApp(t)
	sessionCookie, _, _ := app.login()

	// A tenant member's Kubernetes RBAC denies cluster-scoped admin lists; the
	// admin overview fails closed and returns no aggregate data.
	app.kube.mu.Lock()
	app.kube.forbidAdmin = true
	app.kube.mu.Unlock()
	resp, raw := app.request(http.MethodGet, "/api/v1/admin/overview", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusForbidden || !strings.Contains(string(raw), "forbidden") {
		t.Fatalf("non-admin overview = %d body=%s, want 403", resp.StatusCode, raw)
	}
	app.kube.mu.Lock()
	app.kube.forbidAdmin = false
	app.kube.mu.Unlock()

	resp, raw = app.request(http.MethodGet, "/api/v1/admin/overview", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("admin overview = %d body=%s", resp.StatusCode, raw)
	}
	if strings.Contains(string(raw), "managedFields") || strings.Contains(string(raw), "resourceVersion") {
		t.Fatalf("admin overview leaked server metadata: %s", raw)
	}
	var overview struct {
		Tenants        []map[string]any `json:"tenants"`
		Namespaces     []map[string]any `json:"namespaces"`
		SharedGateways []map[string]any `json:"sharedGateways"`
		GatewayClasses []map[string]any `json:"gatewayClasses"`
		EgressPolicies []map[string]any `json:"egressPolicies"`
		OriginCAs      []map[string]any `json:"originCAs"`
		Warnings       []string         `json:"warnings"`
	}
	if err := json.Unmarshal(raw, &overview); err != nil {
		t.Fatal(err)
	}
	if len(overview.Tenants) != 1 || overview.Tenants[0]["metadata"].(map[string]any)["name"] != "retail" {
		t.Fatalf("unexpected tenants: %s", raw)
	}
	if len(overview.Namespaces) != 1 || overview.Namespaces[0]["metadata"].(map[string]any)["name"] != "retail-prod" {
		t.Fatalf("admin namespaces should contain only Tenant Namespaces: %s", raw)
	}
	if len(overview.SharedGateways) != 1 || len(overview.GatewayClasses) != 1 || len(overview.EgressPolicies) != 1 || len(overview.OriginCAs) != 1 {
		t.Fatalf("unexpected admin aggregates: %s", raw)
	}
	if len(overview.Warnings) != 0 {
		t.Fatalf("unexpected admin overview warnings: %v", overview.Warnings)
	}

	// Bearer auth works for admin reads without a session cookie.
	resp, raw = app.request(http.MethodGet, "/api/v1/admin/overview", nil, map[string]string{"Authorization": "Bearer sandbox-admin"}, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("bearer admin overview = %d body=%s", resp.StatusCode, raw)
	}
	if got := app.kube.lastRequest().Auth; got != "Bearer sandbox-admin" {
		t.Fatalf("admin overview upstream auth = %q", got)
	}
}

func TestAdminAPITenantAndOriginCAMutations(t *testing.T) {
	app := newPortalTestApp(t)
	sessionCookie, _, _ := app.login()
	resp, raw := app.request(http.MethodGet, "/api/v1/me", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("me = %d body=%s", resp.StatusCode, raw)
	}
	var me map[string]any
	_ = json.Unmarshal(raw, &me)
	csrf := me["csrfToken"].(string)
	csrfHeaders := map[string]string{"Content-Type": "application/json", "X-CSRF-Token": csrf}

	tenantBody := `{"apiVersion":"capsule.clastix.io/v1beta2","kind":"Tenant","metadata":{"name":"finance","namespace":"ignored","managedFields":[{"manager":"evil"}],"resourceVersion":"9"},"spec":{"namespaceOptions":{"quota":5},"permissions":{"allowOwnerPromotion":false},"owners":[{"kind":"Group","name":"oidc:finance-editors","clusterRoles":["edge-editor"]}]},"status":{"state":"Active"}}`

	// Cookie mutations require CSRF.
	resp, _ = app.request(http.MethodPost, "/api/v1/admin/tenants", []*http.Cookie{sessionCookie}, map[string]string{"Content-Type": "application/json"}, strings.NewReader(tenantBody))
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("tenant create without CSRF = %d, want 403", resp.StatusCode)
	}

	resp, raw = app.request(http.MethodPost, "/api/v1/admin/tenants", []*http.Cookie{sessionCookie}, csrfHeaders, strings.NewReader(tenantBody))
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("tenant create = %d body=%s", resp.StatusCode, raw)
	}
	last := app.kube.lastRequest()
	if last.Method != http.MethodPatch || last.Path != "/apis/capsule.clastix.io/v1beta2/tenants/finance" {
		t.Fatalf("unexpected tenant apply request: %+v", last)
	}
	if !strings.Contains(last.RawQuery, "fieldManager=edge-portal") || !strings.Contains(last.RawQuery, "force=false") {
		t.Fatalf("unexpected tenant apply query: %s", last.RawQuery)
	}
	if last.ContentType != "application/apply-patch+yaml" || !strings.HasPrefix(last.Auth, "Bearer access-") {
		t.Fatalf("unexpected tenant apply headers: %+v", last)
	}
	var sent map[string]any
	_ = json.Unmarshal(last.Body, &sent)
	if _, exists := sent["status"]; exists {
		t.Fatal("tenant status was forwarded in apply body")
	}
	sentMeta := sent["metadata"].(map[string]any)
	if sentMeta["name"] != "finance" {
		t.Fatalf("tenant metadata not normalized: %v", sentMeta)
	}
	if _, exists := sentMeta["namespace"]; exists {
		t.Fatalf("tenant cluster-scoped apply should not carry metadata.namespace: %v", sentMeta)
	}
	if _, exists := sentMeta["managedFields"]; exists {
		t.Fatalf("managedFields forwarded in tenant apply: %v", sentMeta)
	}
	if strings.Contains(string(raw), "managedFields") || strings.Contains(string(raw), "resourceVersion") {
		t.Fatalf("tenant response leaked server metadata: %s", raw)
	}

	// Security guard and resource validation.
	resp, raw = app.request(http.MethodPost, "/api/v1/admin/tenants", []*http.Cookie{sessionCookie}, csrfHeaders, strings.NewReader(`{"apiVersion":"capsule.clastix.io/v1beta2","kind":"Tenant","metadata":{"name":"promote"},"spec":{"permissions":{"allowOwnerPromotion":true}}}`))
	if resp.StatusCode != http.StatusBadRequest || !strings.Contains(string(raw), "allowOwnerPromotion") {
		t.Fatalf("allowOwnerPromotion guard = %d body=%s", resp.StatusCode, raw)
	}
	resp, _ = app.request(http.MethodPost, "/api/v1/admin/tenants", []*http.Cookie{sessionCookie}, csrfHeaders, strings.NewReader(`{"kind":"ConfigMap","metadata":{"name":"x"},"spec":{}}`))
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("tenant kind mismatch = %d, want 400", resp.StatusCode)
	}
	resp, raw = app.request(http.MethodGet, "/api/v1/admin/tenants/finance", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusOK || strings.Contains(string(raw), "managedFields") {
		t.Fatalf("tenant get = %d body=%s", resp.StatusCode, raw)
	}
	resp, raw = app.request(http.MethodDelete, "/api/v1/admin/tenants/finance", []*http.Cookie{sessionCookie}, map[string]string{"X-CSRF-Token": csrf}, nil)
	if resp.StatusCode != http.StatusOK || app.kube.lastRequest().Method != http.MethodDelete {
		t.Fatalf("tenant delete = %d body=%s last=%+v", resp.StatusCode, raw, app.kube.lastRequest())
	}

	// Origin CA writes are confined to edge-platform-system and certificate-only data.
	certPEM := string(pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: app.kube.server.Certificate().Raw}))
	originCABody, _ := json.Marshal(map[string]any{
		"apiVersion": "v1", "kind": "ConfigMap",
		"metadata": map[string]any{
			"name": "retail-origin-ca-2", "uid": "evil",
			"labels": map[string]any{"edge.example.com/origin-ca-tenant": "retail"},
		},
		"data":   map[string]any{"ca.crt": certPEM},
		"status": map[string]any{"ignored": true},
	})
	resp, raw = app.request(http.MethodPost, "/api/v1/admin/origincas", []*http.Cookie{sessionCookie}, csrfHeaders, strings.NewReader(string(originCABody)))
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("origin CA create = %d body=%s", resp.StatusCode, raw)
	}
	last = app.kube.lastRequest()
	if last.Method != http.MethodPatch || last.Path != "/api/v1/namespaces/edge-platform-system/configmaps/retail-origin-ca-2" {
		t.Fatalf("unexpected origin CA apply request: %+v", last)
	}
	if !strings.Contains(last.RawQuery, "fieldManager=edge-portal") || !strings.Contains(last.RawQuery, "force=false") || last.ContentType != "application/apply-patch+yaml" {
		t.Fatalf("unexpected origin CA apply shape: %+v", last)
	}
	var sentOriginCA map[string]any
	_ = json.Unmarshal(last.Body, &sentOriginCA)
	if _, exists := sentOriginCA["status"]; exists {
		t.Fatal("origin CA status forwarded")
	}
	md := sentOriginCA["metadata"].(map[string]any)
	if md["name"] != "retail-origin-ca-2" || md["namespace"] != "edge-platform-system" {
		t.Fatalf("origin CA metadata not normalized: %v", md)
	}
	if _, exists := md["uid"]; exists {
		t.Fatalf("server metadata forwarded: %v", md)
	}
	labels := md["labels"].(map[string]any)
	if labels["edge.example.com/origin-ca"] != "true" || labels["edge.example.com/origin-ca-tenant"] != "retail" {
		t.Fatalf("origin CA labels not normalized: %v", labels)
	}
	if strings.Contains(string(raw), "resourceVersion") || strings.Contains(string(raw), "managedFields") {
		t.Fatalf("origin CA response leaked server metadata: %s", raw)
	}

	// Reject private keys, extra data keys, and missing tenant ownership label.
	for name, bad := range map[string]string{
		"private key": string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: []byte("not-a-key")})),
		"extra key":   certPEM,
	} {
		data := map[string]any{"ca.crt": bad}
		if name == "extra key" {
			data["other"] = "nope"
		}
		body, _ := json.Marshal(map[string]any{
			"apiVersion": "v1", "kind": "ConfigMap",
			"metadata": map[string]any{"name": "bad-ca", "labels": map[string]any{"edge.example.com/origin-ca-tenant": "retail"}},
			"data":     data,
		})
		resp, raw = app.request(http.MethodPost, "/api/v1/admin/origincas", []*http.Cookie{sessionCookie}, csrfHeaders, strings.NewReader(string(body)))
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("%s origin CA = %d body=%s, want 400", name, resp.StatusCode, raw)
		}
	}
	noTenant, _ := json.Marshal(map[string]any{
		"apiVersion": "v1", "kind": "ConfigMap",
		"metadata": map[string]any{"name": "bad-ca"},
		"data":     map[string]any{"ca.crt": certPEM},
	})
	resp, _ = app.request(http.MethodPost, "/api/v1/admin/origincas", []*http.Cookie{sessionCookie}, csrfHeaders, strings.NewReader(string(noTenant)))
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("origin CA without tenant label = %d, want 400", resp.StatusCode)
	}
	resp, raw = app.request(http.MethodDelete, "/api/v1/admin/origincas/staff-origin-ca", []*http.Cookie{sessionCookie}, map[string]string{"X-CSRF-Token": csrf}, nil)
	if resp.StatusCode != http.StatusOK || app.kube.lastRequest().Method != http.MethodDelete {
		t.Fatalf("origin CA delete = %d body=%s last=%+v", resp.StatusCode, raw, app.kube.lastRequest())
	}

	// Bearer auth bypasses CSRF and forwards only the caller's token.
	resp, raw = app.request(http.MethodPost, "/api/v1/admin/tenants", nil, map[string]string{
		"Authorization": "Bearer admin-automation-token", "Content-Type": "application/json",
	}, strings.NewReader(`{"apiVersion":"capsule.clastix.io/v1beta2","kind":"Tenant","metadata":{"name":"ops"},"spec":{"namespaceOptions":{"quota":1}}}`))
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("bearer tenant apply = %d body=%s", resp.StatusCode, raw)
	}
	if got := app.kube.lastRequest().Auth; got != "Bearer admin-automation-token" {
		t.Fatalf("bearer admin apply upstream auth = %q", got)
	}
}
