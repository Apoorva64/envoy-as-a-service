package session

import (
	"encoding/json"
	"net/http"
	"testing"
)

func TestTenantAPIOverviewClusterAndNamespaceFallback(t *testing.T) {
	app := newPortalTestApp(t)
	sessionCookie, _, _ := app.login()

	// Platform-admin identity can list Namespaces: full Tenant aggregation.
	resp, raw := app.request(http.MethodGet, "/api/v1/tenant/overview?tenant=retail", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("admin tenant overview = %d body=%s", resp.StatusCode, raw)
	}
	var overview struct {
		Tenant       string         `json:"tenant"`
		Scope        string         `json:"scope"`
		Restricted   bool           `json:"restricted"`
		TenantObject map[string]any `json:"tenantObject"`
		Namespaces   []struct {
			Name     string         `json:"name"`
			Error    string         `json:"error"`
			Overview map[string]any `json:"overview"`
		} `json:"namespaces"`
	}
	if err := json.Unmarshal(raw, &overview); err != nil {
		t.Fatal(err)
	}
	if overview.Tenant != "retail" || overview.Scope != "cluster" || overview.Restricted {
		t.Fatalf("unexpected admin tenant overview metadata: %s", raw)
	}
	if overview.TenantObject == nil || overview.TenantObject["metadata"].(map[string]any)["name"] != "retail" {
		t.Fatalf("tenant object missing from admin overview: %s", raw)
	}
	if len(overview.Namespaces) != 1 || overview.Namespaces[0].Name != "retail-prod" || overview.Namespaces[0].Error != "" {
		t.Fatalf("unexpected tenant namespaces: %s", raw)
	}
	resources, _ := overview.Namespaces[0].Overview["resources"].(map[string]any)
	backends, _ := resources["backends"].(map[string]any)
	items, _ := backends["items"].([]any)
	if len(items) != 1 {
		t.Fatalf("tenant aggregation missing namespace resources: %s", raw)
	}
	if _, exists := overview.Namespaces[0].Overview["namespace"].(map[string]any)["metadata"].(map[string]any)["managedFields"]; exists {
		t.Fatalf("managedFields leaked in tenant overview: %s", raw)
	}

	// Team-member identity: cluster Namespace list is forbidden, so the
	// endpoint falls back to the single readable Tenant Namespace.
	app.kube.mu.Lock()
	app.kube.forbidAdmin = true
	app.kube.mu.Unlock()
	resp, raw = app.request(http.MethodGet, "/api/v1/tenant/overview?namespace=retail-prod", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("team tenant overview = %d body=%s", resp.StatusCode, raw)
	}
	if err := json.Unmarshal(raw, &overview); err != nil {
		t.Fatal(err)
	}
	if overview.Tenant != "retail" || overview.Scope != "namespace" || !overview.Restricted {
		t.Fatalf("unexpected restricted tenant overview: %s", raw)
	}
	if overview.TenantObject != nil {
		t.Fatalf("team member should not receive cluster-scoped Tenant object: %s", raw)
	}
	if len(overview.Namespaces) != 1 || overview.Namespaces[0].Name != "retail-prod" {
		t.Fatalf("team fallback did not include requested namespace: %s", raw)
	}

	// Cluster-wide aggregation without a Namespace parameter fails closed with
	// the upstream 403 for team members.
	resp, raw = app.request(http.MethodGet, "/api/v1/tenant/overview?tenant=retail", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("team cluster tenant overview = %d body=%s, want 403", resp.StatusCode, raw)
	}

	// A Namespace the caller cannot read is not used as a fallback.
	app.kube.mu.Lock()
	app.kube.forbid["forbidden-ns"] = true
	app.kube.mu.Unlock()
	resp, _ = app.request(http.MethodGet, "/api/v1/tenant/overview?tenant=retail&namespace=forbidden-ns", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("forbidden namespace fallback = %d, want 403", resp.StatusCode)
	}

	// Validation errors.
	resp, raw = app.request(http.MethodGet, "/api/v1/tenant/overview", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("missing tenant/namespace = %d body=%s, want 400", resp.StatusCode, raw)
	}
	resp, _ = app.request(http.MethodGet, "/api/v1/tenant/overview?tenant=Bad_Tenant", []*http.Cookie{sessionCookie}, nil, nil)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("invalid tenant = %d, want 400", resp.StatusCode)
	}
}
