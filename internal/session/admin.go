package session

import (
	"context"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strings"

	"edge.example.com/platform/internal/platform"
)

const (
	adminTenantAPIVersion = "capsule.clastix.io/v1beta2"
	adminTenantKind       = "Tenant"
	adminTenantPath       = "/apis/capsule.clastix.io/v1beta2/tenants"
	adminApplyMediaType   = "application/apply-patch+yaml"
	sharedGatewayRoleKey  = "edge.example.com/role"
	sharedGatewayRole     = "shared-gateway"
)

func (s *Server) registerAdminRoutes() {
	s.mux.HandleFunc("GET /api/v1/admin/overview", s.handleAdminOverview)
	s.mux.HandleFunc("POST /api/v1/admin/tenants", s.handleAdminApplyTenant)
	s.mux.HandleFunc("GET /api/v1/admin/tenants/{name}", s.handleAdminGetTenant)
	s.mux.HandleFunc("PUT /api/v1/admin/tenants/{name}", s.handleAdminApplyTenant)
	s.mux.HandleFunc("DELETE /api/v1/admin/tenants/{name}", s.handleAdminDeleteTenant)
	s.mux.HandleFunc("POST /api/v1/admin/origincas", s.handleAdminApplyOriginCA)
	s.mux.HandleFunc("GET /api/v1/admin/origincas/{name}", s.handleAdminGetOriginCA)
	s.mux.HandleFunc("PUT /api/v1/admin/origincas/{name}", s.handleAdminApplyOriginCA)
	s.mux.HandleFunc("DELETE /api/v1/admin/origincas/{name}", s.handleAdminDeleteOriginCA)
}

func adminApplyQuery() url.Values {
	return url.Values{"fieldManager": {portalFieldManager}, "force": {"false"}}
}

func stripServerMetadata(metadata map[string]any) {
	for _, key := range []string{"resourceVersion", "uid", "managedFields", "generation", "creationTimestamp", "selfLink", "deletionTimestamp", "deletionGracePeriodSeconds"} {
		delete(metadata, key)
	}
}

func (s *Server) kubeListMaps(ctx context.Context, path string, query url.Values, token string) ([]map[string]any, int, string, error) {
	resp, err := s.kube.Do(ctx, http.MethodGet, path, query, nil, "", token)
	if err != nil {
		return nil, 0, "", err
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return nil, resp.StatusCode, "", err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, resp.StatusCode, kubernetesErrorMessage(raw), nil
	}
	var list struct {
		Items []map[string]any `json:"items"`
	}
	if err := json.Unmarshal(raw, &list); err != nil {
		return nil, resp.StatusCode, "invalid Kubernetes response", nil
	}
	items := make([]map[string]any, 0, len(list.Items))
	for _, item := range list.Items {
		if item != nil {
			items = append(items, sanitizeKubeObject(item))
		}
	}
	return items, resp.StatusCode, "", nil
}

func writeSanitizedKubeObject(w http.ResponseWriter, resp *http.Response) {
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

func (s *Server) handleAdminOverview(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	ctx := r.Context()

	// Reading Tenants and cluster Namespaces is the admin access gate. A tenant
	// member's Kubernetes RBAC denies these cluster-scoped lists, so this API
	// fails closed with the upstream 403 before returning any admin data.
	tenants, status, message, err := s.kubeListMaps(ctx, adminTenantPath, nil, auth.Token)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
		return
	}
	if status < 200 || status >= 300 {
		writeJSON(w, status, map[string]string{"error": message})
		return
	}
	allNamespaces, status, message, err := s.kubeListMaps(ctx, "/api/v1/namespaces", nil, auth.Token)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
		return
	}
	if status < 200 || status >= 300 {
		writeJSON(w, status, map[string]string{"error": message})
		return
	}
	namespaces := make([]map[string]any, 0, len(allNamespaces))
	for _, ns := range allNamespaces {
		if metadataLabel(ns, platform.NamespaceTenantLabel) != "" {
			namespaces = append(namespaces, ns)
		}
	}

	warnings := []string{}
	readOptionalList := func(label, path string, query url.Values) []map[string]any {
		items, status, message, err := s.kubeListMaps(ctx, path, query, auth.Token)
		if err != nil {
			warnings = append(warnings, label+": kubernetes_unavailable")
			return []map[string]any{}
		}
		if status < 200 || status >= 300 {
			warnings = append(warnings, label+": "+message)
			return []map[string]any{}
		}
		return items
	}

	sharedGateways := readOptionalList(
		"sharedGateways",
		"/apis/gateway.networking.k8s.io/v1/gateways",
		url.Values{"labelSelector": {platform.PlatformPartOfLabel + "=" + platform.PlatformPartOfValue + "," + sharedGatewayRoleKey + "=" + sharedGatewayRole}},
	)
	gatewayClasses := readOptionalList(
		"gatewayClasses",
		"/apis/gateway.networking.k8s.io/v1/gatewayclasses",
		url.Values{"labelSelector": {platform.PlatformPartOfLabel + "=" + platform.PlatformPartOfValue}},
	)
	originCAs := readOptionalList(
		"originCAs",
		"/api/v1/namespaces/"+url.PathEscape(platform.PlatformNamespace)+"/configmaps",
		url.Values{"labelSelector": {platform.OriginCALabel + "=true"}},
	)

	// Shared-pool egress policies are administrator-owned per shared Gateway
	// namespace. Unknown/unreadable namespaces are warnings, not failures.
	egressNamespaces := map[string]bool{}
	for _, gw := range sharedGateways {
		if ns := metadataNamespace(gw); ns != "" {
			egressNamespaces[ns] = true
		}
	}
	if len(egressNamespaces) == 0 {
		egressNamespaces["edge-public-system"] = true
		egressNamespaces["edge-private-system"] = true
	}
	orderedNamespaces := make([]string, 0, len(egressNamespaces))
	for ns := range egressNamespaces {
		orderedNamespaces = append(orderedNamespaces, ns)
	}
	sort.Strings(orderedNamespaces)
	egressPolicies := []map[string]any{}
	for _, ns := range orderedNamespaces {
		items := readOptionalList(
			"sharedEgress["+ns+"]",
			"/apis/cilium.io/v2/namespaces/"+url.PathEscape(ns)+"/ciliumnetworkpolicies",
			nil,
		)
		egressPolicies = append(egressPolicies, items...)
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"tenants":        tenants,
		"namespaces":     namespaces,
		"sharedGateways": sharedGateways,
		"gatewayClasses": gatewayClasses,
		"egressPolicies": egressPolicies,
		"originCAs":      originCAs,
		"warnings":       warnings,
	})
}

func metadataMap(obj map[string]any) map[string]any {
	metadata, _ := obj["metadata"].(map[string]any)
	return metadata
}

func metadataLabel(obj map[string]any, key string) string {
	metadata := metadataMap(obj)
	labels, _ := metadata["labels"].(map[string]any)
	value, _ := labels[key].(string)
	return strings.TrimSpace(value)
}

func metadataNamespace(obj map[string]any) string {
	metadata := metadataMap(obj)
	value, _ := metadata["namespace"].(string)
	return value
}

func extractBodyName(raw []byte) string {
	var metaOnly struct {
		Metadata struct {
			Name string `json:"name"`
		} `json:"metadata"`
	}
	if json.Unmarshal(raw, &metaOnly) != nil {
		return ""
	}
	return strings.TrimSpace(metaOnly.Metadata.Name)
}

// prepareAdminTenantApply validates an administrator Tenant object before
// server-side apply. Tenant is cluster-scoped and admin-owned; the platform
// forbids owner promotion so Tenant owners cannot escalate themselves.
func prepareAdminTenantApply(raw []byte, name string) ([]byte, error) {
	var obj map[string]any
	if err := json.Unmarshal(raw, &obj); err != nil {
		return nil, fmt.Errorf("invalid_json")
	}
	if obj == nil {
		return nil, fmt.Errorf("body must be a JSON object")
	}
	if kind, ok := obj["kind"].(string); ok && kind != "" && kind != adminTenantKind {
		return nil, fmt.Errorf("kind must be %s", adminTenantKind)
	}
	if apiVersion, ok := obj["apiVersion"].(string); ok && apiVersion != "" && apiVersion != adminTenantAPIVersion {
		return nil, fmt.Errorf("apiVersion must be %s", adminTenantAPIVersion)
	}
	obj["apiVersion"] = adminTenantAPIVersion
	obj["kind"] = adminTenantKind
	delete(obj, "status")
	metadata, _ := obj["metadata"].(map[string]any)
	if metadata == nil {
		metadata = map[string]any{}
	}
	if existing, ok := metadata["name"].(string); ok && existing != "" && existing != name {
		return nil, fmt.Errorf("metadata.name does not match request path")
	}
	stripServerMetadata(metadata)
	metadata["name"] = name
	delete(metadata, "namespace")
	obj["metadata"] = metadata

	spec, ok := obj["spec"].(map[string]any)
	if !ok || spec == nil {
		return nil, fmt.Errorf("spec is required")
	}
	if permissions, ok := spec["permissions"].(map[string]any); ok {
		if promote, ok := permissions["allowOwnerPromotion"].(bool); ok && promote {
			return nil, fmt.Errorf("spec.permissions.allowOwnerPromotion must be false")
		}
	}
	return json.Marshal(obj)
}

func (s *Server) handleAdminApplyTenant(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	if !s.apiRequireCSRF(w, r, auth) {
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
		name = extractBodyName(raw)
	}
	if !validResourceName(name) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_name"})
		return
	}
	prepared, err := prepareAdminTenantApply(raw, name)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	resp, err := s.kube.Do(r.Context(), http.MethodPatch, adminTenantPath+"/"+url.PathEscape(name), adminApplyQuery(), prepared, adminApplyMediaType, auth.Token)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
		return
	}
	writeSanitizedKubeObject(w, resp)
}

func (s *Server) handleAdminGetTenant(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	name := r.PathValue("name")
	if !validResourceName(name) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_name"})
		return
	}
	obj, status, message, err := s.kubeGetJSON(r.Context(), http.MethodGet, adminTenantPath+"/"+url.PathEscape(name), nil, nil, auth.Token)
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

func (s *Server) handleAdminDeleteTenant(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	if !s.apiRequireCSRF(w, r, auth) {
		return
	}
	name := r.PathValue("name")
	if !validResourceName(name) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_name"})
		return
	}
	resp, err := s.kube.Do(r.Context(), http.MethodDelete, adminTenantPath+"/"+url.PathEscape(name), nil, nil, "", auth.Token)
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

func adminOriginCACollectionPath() string {
	return "/api/v1/namespaces/" + url.PathEscape(platform.PlatformNamespace) + "/configmaps"
}

func adminOriginCAItemPath(name string) string {
	return adminOriginCACollectionPath() + "/" + url.PathEscape(name)
}

func validateOriginCAPEM(value string) error {
	rest := []byte(value)
	count := 0
	for {
		block, remaining := pem.Decode(rest)
		if block == nil {
			break
		}
		if block.Type != "CERTIFICATE" {
			return fmt.Errorf("data.ca.crt may contain only PEM CERTIFICATE blocks")
		}
		if _, err := x509.ParseCertificate(block.Bytes); err != nil {
			return fmt.Errorf("data.ca.crt contains an invalid certificate")
		}
		count++
		rest = remaining
	}
	if count == 0 {
		return fmt.Errorf("data.ca.crt must contain a PEM certificate")
	}
	if strings.TrimSpace(string(rest)) != "" {
		return fmt.Errorf("data.ca.crt contains unexpected non-PEM data")
	}
	return nil
}

// prepareAdminOriginCAApply confines admin ConfigMap writes to the origin-CA
// source contract: fixed platform namespace, tenant-labelled origin CA bundles,
// and only certificate data (no private keys or arbitrary ConfigMap keys).
func prepareAdminOriginCAApply(raw []byte, name string) ([]byte, error) {
	var obj map[string]any
	if err := json.Unmarshal(raw, &obj); err != nil {
		return nil, fmt.Errorf("invalid_json")
	}
	if obj == nil {
		return nil, fmt.Errorf("body must be a JSON object")
	}
	if kind, ok := obj["kind"].(string); ok && kind != "" && kind != "ConfigMap" {
		return nil, fmt.Errorf("kind must be ConfigMap")
	}
	if apiVersion, ok := obj["apiVersion"].(string); ok && apiVersion != "" && apiVersion != "v1" {
		return nil, fmt.Errorf("apiVersion must be v1")
	}
	obj["apiVersion"] = "v1"
	obj["kind"] = "ConfigMap"
	delete(obj, "status")
	metadata, _ := obj["metadata"].(map[string]any)
	if metadata == nil {
		metadata = map[string]any{}
	}
	if existing, ok := metadata["name"].(string); ok && existing != "" && existing != name {
		return nil, fmt.Errorf("metadata.name does not match request path")
	}
	if existing, ok := metadata["namespace"].(string); ok && existing != "" && existing != platform.PlatformNamespace {
		return nil, fmt.Errorf("metadata.namespace must be %s", platform.PlatformNamespace)
	}
	stripServerMetadata(metadata)
	metadata["name"] = name
	metadata["namespace"] = platform.PlatformNamespace

	labels, _ := metadata["labels"].(map[string]any)
	if labels == nil {
		labels = map[string]any{}
	}
	tenantName, _ := labels[platform.TenantOriginCALabel].(string)
	tenantName = strings.TrimSpace(tenantName)
	if !validNamespaceName(tenantName) {
		return nil, fmt.Errorf("metadata.labels[%s] must be a valid Tenant name", platform.TenantOriginCALabel)
	}
	labels[platform.OriginCALabel] = "true"
	if _, ok := labels["app.kubernetes.io/part-of"]; !ok {
		labels["app.kubernetes.io/part-of"] = "edge-platform"
	}
	if _, ok := labels["edge.example.com/component"]; !ok {
		labels["edge.example.com/component"] = "origin-trust"
	}
	metadata["labels"] = labels
	obj["metadata"] = metadata

	data, _ := obj["data"].(map[string]any)
	if len(data) != 1 {
		return nil, fmt.Errorf("data must contain only ca.crt")
	}
	caValue, ok := data["ca.crt"].(string)
	if !ok || strings.TrimSpace(caValue) == "" {
		return nil, fmt.Errorf("data.ca.crt is required")
	}
	if err := validateOriginCAPEM(caValue); err != nil {
		return nil, err
	}
	obj["data"] = map[string]any{"ca.crt": caValue}
	return json.Marshal(obj)
}

func (s *Server) handleAdminApplyOriginCA(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	if !s.apiRequireCSRF(w, r, auth) {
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
		name = extractBodyName(raw)
	}
	if !validResourceName(name) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_name"})
		return
	}
	prepared, err := prepareAdminOriginCAApply(raw, name)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	resp, err := s.kube.Do(r.Context(), http.MethodPatch, adminOriginCAItemPath(name), adminApplyQuery(), prepared, adminApplyMediaType, auth.Token)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
		return
	}
	writeSanitizedKubeObject(w, resp)
}

func (s *Server) adminGetOriginCAObject(ctx context.Context, name, token string) (map[string]any, int, string, error) {
	return s.kubeGetJSON(ctx, http.MethodGet, adminOriginCAItemPath(name), nil, nil, token)
}

func (s *Server) handleAdminGetOriginCA(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	name := r.PathValue("name")
	if !validResourceName(name) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_name"})
		return
	}
	obj, status, message, err := s.adminGetOriginCAObject(r.Context(), name, auth.Token)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
		return
	}
	if status < 200 || status >= 300 {
		writeJSON(w, status, map[string]string{"error": message})
		return
	}
	clean := sanitizeKubeObject(obj)
	if metadataLabel(clean, platform.OriginCALabel) != "true" || metadataLabel(clean, platform.TenantOriginCALabel) == "" {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "origin_ca_not_found"})
		return
	}
	writeJSON(w, http.StatusOK, clean)
}

func (s *Server) handleAdminDeleteOriginCA(w http.ResponseWriter, r *http.Request) {
	auth, ok := s.apiAuthenticate(w, r)
	if !ok {
		return
	}
	if !s.apiRequireCSRF(w, r, auth) {
		return
	}
	name := r.PathValue("name")
	if !validResourceName(name) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_name"})
		return
	}
	obj, status, message, err := s.adminGetOriginCAObject(r.Context(), name, auth.Token)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "kubernetes_unavailable"})
		return
	}
	if status < 200 || status >= 300 {
		writeJSON(w, status, map[string]string{"error": message})
		return
	}
	clean := sanitizeKubeObject(obj)
	if metadataLabel(clean, platform.OriginCALabel) != "true" || metadataLabel(clean, platform.TenantOriginCALabel) == "" {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "origin_ca_not_found"})
		return
	}
	resp, err := s.kube.Do(r.Context(), http.MethodDelete, adminOriginCAItemPath(name), nil, nil, "", auth.Token)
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
