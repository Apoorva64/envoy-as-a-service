package session

import (
	"fmt"
	"net/http"
	"net/url"
	"strings"

	"edge.example.com/platform/internal/platform"
)

// handleTenantOverview aggregates the Namespace overviews of one Capsule
// Tenant using only the caller's Kubernetes token. Users with cluster-scoped
// Namespace list access (platform admins) receive every Tenant Namespace.
// Team members normally have only resourceNames-limited Namespace get access;
// for them the endpoint builds a single-Namespace tenant view when the
// namespace query parameter names a Namespace of the requested Tenant.
func (s *Server) handleTenantOverview(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	tenantName := strings.TrimSpace(r.URL.Query().Get("tenant"))
	namespaceParam := strings.TrimSpace(r.URL.Query().Get("namespace"))
	if tenantName != "" && !validResourceName(tenantName) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_tenant"})
		return
	}
	if namespaceParam != "" && !validNamespaceName(namespaceParam) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_namespace"})
		return
	}

	// Resolve the Tenant from a Namespace when the caller only knows the
	// Namespace (the normal team-member case).
	if tenantName == "" && namespaceParam != "" {
		nsObj, status, message, err := s.kubeGetJSON(ctx, http.MethodGet, "/api/v1/namespaces/"+url.PathEscape(namespaceParam), nil, nil, auth.Token)
		if err != nil {
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
			return
		}
		if status < 200 || status >= 300 {
			writeJSON(w, status, map[string]string{"error": message})
			return
		}
		clean := sanitizeKubeObject(nsObj)
		tenantName = metadataLabel(clean, platform.NamespaceTenantLabel)
		if tenantName == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "namespace_not_a_tenant_namespace"})
			return
		}
	}
	if tenantName == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "tenant_or_namespace_required"})
		return
	}

	// Try the cluster-scoped Namespace list first. Platform admins have this
	// permission; Tenant members receive Kubernetes 403.
	items, listStatus, listMessage, err := s.kubeListMaps(ctx, "/api/v1/namespaces", url.Values{"labelSelector": {platform.NamespaceTenantLabel + "=" + tenantName}}, auth.Token)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
		return
	}

	namespaceNames := []string{}
	scope := "cluster"
	restricted := false
	if listStatus >= 200 && listStatus < 300 {
		for _, item := range items {
			if metadataLabel(item, platform.NamespaceTenantLabel) != tenantName {
				continue
			}
			if name := metadataName(item); name != "" {
				namespaceNames = append(namespaceNames, name)
			}
		}
	} else if listStatus == http.StatusForbidden || listStatus == http.StatusNotFound {
		if namespaceParam == "" {
			writeJSON(w, listStatus, map[string]string{"error": listMessage})
			return
		}
		// Fail closed unless the supplied Namespace is readable as this user
		// and carries the requested Tenant label. This is the team-member path.
		nsObj, status, message, err := s.kubeGetJSON(ctx, http.MethodGet, "/api/v1/namespaces/"+url.PathEscape(namespaceParam), nil, nil, auth.Token)
		if err != nil {
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
			return
		}
		if status < 200 || status >= 300 {
			writeJSON(w, status, map[string]string{"error": message})
			return
		}
		clean := sanitizeKubeObject(nsObj)
		if metadataLabel(clean, platform.NamespaceTenantLabel) != tenantName {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": "namespace_does_not_belong_to_tenant"})
			return
		}
		namespaceNames = []string{namespaceParam}
		scope = "namespace"
		restricted = true
	} else {
		writeJSON(w, listStatus, map[string]string{"error": listMessage})
		return
	}

	warnings := []string{}
	tenantObject := any(nil)
	// Cluster-scoped Tenant metadata is only fetched on the cluster-wide
	// (admin) path. Team members receive the tenant identity from the
	// readable Namespace metadata instead of probing cluster-scoped access.
	if !restricted {
		obj, status, message, err := s.kubeGetJSON(ctx, http.MethodGet, adminTenantPath+"/"+url.PathEscape(tenantName), nil, nil, auth.Token)
		if err != nil {
			warnings = append(warnings, "tenant: kubernetes_unavailable")
		} else if status < 200 || status >= 300 {
			warnings = append(warnings, "tenant: "+message)
		} else {
			tenantObject = sanitizeKubeObject(obj)
		}
	}

	type tenantNamespace struct {
		Name     string         `json:"name"`
		Overview map[string]any `json:"overview,omitempty"`
		Error    string         `json:"error,omitempty"`
	}
	namespaces := make([]tenantNamespace, 0, len(namespaceNames))
	for _, ns := range namespaceNames {
		data, status, message, err := s.buildNamespaceOverview(ctx, ns, auth.Token)
		if err != nil {
			namespaces = append(namespaces, tenantNamespace{Name: ns, Error: "kubernetes_unavailable"})
			warnings = append(warnings, fmt.Sprintf("%s: kubernetes_unavailable", ns))
			continue
		}
		if status < 200 || status >= 300 {
			namespaces = append(namespaces, tenantNamespace{Name: ns, Error: message})
			warnings = append(warnings, fmt.Sprintf("%s: %s", ns, message))
			continue
		}
		namespaces = append(namespaces, tenantNamespace{Name: ns, Overview: data})
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"tenant":       tenantName,
		"scope":        scope,
		"restricted":   restricted,
		"tenantObject": tenantObject,
		"namespaces":   namespaces,
		"warnings":     warnings,
	})
}

func metadataName(obj map[string]any) string {
	metadata := metadataMap(obj)
	value, _ := metadata["name"].(string)
	return value
}
