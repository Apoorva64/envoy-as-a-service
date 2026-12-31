package platform

import (
	"context"
	"fmt"
	"reflect"
	"sort"
	"strings"
	"time"

	corev1 "k8s.io/api/core/v1"
	networkingv1 "k8s.io/api/networking/v1"
	rbacv1 "k8s.io/api/rbac/v1"
	"k8s.io/apimachinery/pkg/api/equality"
	apierrors "k8s.io/apimachinery/pkg/api/errors"
	"k8s.io/apimachinery/pkg/api/resource"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/apis/meta/v1/unstructured"
	"k8s.io/apimachinery/pkg/runtime/schema"
	"k8s.io/apimachinery/pkg/types"
	ctrl "sigs.k8s.io/controller-runtime"
	"sigs.k8s.io/controller-runtime/pkg/client"
	"sigs.k8s.io/controller-runtime/pkg/handler"
	"sigs.k8s.io/controller-runtime/pkg/reconcile"
)

const (
	// NamespaceTenantLabel associates a Namespace with its Capsule Tenant. It is
	// the only edge-related label a team Tenant owner supplies at creation.
	NamespaceTenantLabel = "capsule.clastix.io/tenant"
	// NamespaceOrganizationLabel is stamped from the admin-owned Tenant name.
	NamespaceOrganizationLabel = "edge.example.com/organization"
	// NamespaceRegionLabel is stamped from the Tenant edge.example.com/region label.
	NamespaceRegionLabel = "edge.example.com/region"
	// NamespaceMetadataReadyAnnotation gates team edge-resource admission until
	// controller-derived metadata and baseline resources exist.
	NamespaceMetadataReadyAnnotation = "edge.example.com/metadata-ready"
	// NamespaceMetadataErrorAnnotation exposes a safe initialization error.
	NamespaceMetadataErrorAnnotation = "edge.example.com/metadata-error"
	// TenantEntitlementsAnnotation is administrator-owned Tenant metadata listing
	// enabled pool/class entitlements.
	TenantEntitlementsAnnotation = "edge.example.com/entitlements"
	// TenantZonesAnnotation lists the DNS zones the Tenant may use for listener
	// hostnames. The initializer copies it to protected Namespace metadata.
	TenantZonesAnnotation = "edge.example.com/zones"
	// TenantOriginCALabel marks admin-owned source CA ConfigMaps in
	// edge-platform-system for replication to every Namespace of a Tenant.
	TenantOriginCALabel = "edge.example.com/origin-ca-tenant"
	// OriginCALabel marks controller-replicated/local CA trust ConfigMaps.
	OriginCALabel = "edge.example.com/origin-ca"

	// DefaultDenyEgressPolicyName is the controller-owned Cilium default-deny
	// policy (egress: [{}]) that selects Envoy proxy pods in a Tenant Namespace
	// and allows no egress.
	// Teams add their own CiliumNetworkPolicy objects to allow DNS/origins.
	DefaultDenyEgressPolicyName = "edge-default-deny-egress"

	namespaceInitializerName = "edge-namespace-initializer"
	namespaceManagedByLabel  = "app.kubernetes.io/managed-by"
	namespaceNameLabel       = "edge.example.com/namespace"
	originCASourceNamespace  = PlatformNamespace

	requeueError = 30 * time.Second
	requeueReady = 5 * time.Minute
)

var tenantGVK = schema.GroupVersionKind{
	Group:   "capsule.clastix.io",
	Version: "v1beta2",
	Kind:    "Tenant",
}

var ciliumNetworkPolicyGVK = schema.GroupVersionKind{
	Group:   "cilium.io",
	Version: "v2",
	Kind:    "CiliumNetworkPolicy",
}

// GatewayOwningGatewayLabel is set by Envoy Gateway on its proxy pods, which
// may be created in a Tenant Namespace for a dedicated Gateway. The namespace
// default-deny NetworkPolicy excludes these pods so per-Gateway Cilium policies
// govern their egress instead of an empty Kubernetes NetworkPolicy blocking all
// ingress and egress.
const GatewayOwningGatewayLabel = "gateway.envoyproxy.io/owning-gateway-name"

// NamespaceReconciler initializes Namespaces created by Capsule Tenant owners.
// It derives protected metadata from the admin-owned Tenant and regional
// policy, creates baseline budgets/network isolation, replicates approved
// origin CA bundles, and grants resourceNames-limited Namespace metadata get.
type NamespaceReconciler struct {
	Client client.Client
}

// NewNamespaceReconciler builds the Namespace initializer.
func NewNamespaceReconciler(c client.Client) *NamespaceReconciler {
	return &NamespaceReconciler{Client: c}
}

// SetupWithManager registers the Namespace initializer and watches Tenants and
// admin origin CA source ConfigMaps.
func (r *NamespaceReconciler) SetupWithManager(mgr ctrl.Manager) error {
	tenantWatch := &unstructured.Unstructured{}
	tenantWatch.SetGroupVersionKind(tenantGVK)
	return ctrl.NewControllerManagedBy(mgr).
		For(&corev1.Namespace{}).
		Watches(tenantWatch, handler.EnqueueRequestsFromMapFunc(r.mapTenant)).
		Watches(&corev1.ConfigMap{}, handler.EnqueueRequestsFromMapFunc(r.mapSourceConfigMap)).
		Named("namespace-initializer").
		Complete(r)
}

func (r *NamespaceReconciler) mapTenant(ctx context.Context, obj client.Object) []reconcile.Request {
	list := &corev1.NamespaceList{}
	if err := r.Client.List(ctx, list, client.MatchingLabels{NamespaceTenantLabel: obj.GetName()}); err != nil {
		return nil
	}
	out := make([]reconcile.Request, 0, len(list.Items))
	for i := range list.Items {
		out = append(out, reconcile.Request{NamespacedName: types.NamespacedName{Name: list.Items[i].Name}})
	}
	return out
}

func (r *NamespaceReconciler) mapSourceConfigMap(ctx context.Context, obj client.Object) []reconcile.Request {
	if obj.GetNamespace() != originCASourceNamespace {
		return nil
	}
	labels := obj.GetLabels()
	if labels[OriginCALabel] != "true" || labels[TenantOriginCALabel] == "" {
		return nil
	}
	list := &corev1.NamespaceList{}
	if err := r.Client.List(ctx, list, client.MatchingLabels{NamespaceTenantLabel: labels[TenantOriginCALabel]}); err != nil {
		return nil
	}
	out := make([]reconcile.Request, 0, len(list.Items))
	for i := range list.Items {
		out = append(out, reconcile.Request{NamespacedName: types.NamespacedName{Name: list.Items[i].Name}})
	}
	return out
}

// Reconcile initializes one Capsule Tenant Namespace.
func (r *NamespaceReconciler) Reconcile(ctx context.Context, req ctrl.Request) (ctrl.Result, error) {
	ns := &corev1.Namespace{}
	if err := r.Client.Get(ctx, req.NamespacedName, ns); err != nil {
		if apierrors.IsNotFound(err) {
			return ctrl.Result{}, nil
		}
		return ctrl.Result{}, err
	}
	if ns.DeletionTimestamp != nil {
		return ctrl.Result{}, nil
	}
	tenantName := ns.Labels[NamespaceTenantLabel]
	if tenantName == "" {
		return ctrl.Result{}, nil
	}

	allowedKeys, err := DiscoverAllowedEntitlements(ctx, r.Client)
	if err != nil {
		return ctrl.Result{RequeueAfter: requeueError}, r.markNamespaceError(ctx, ns, "shared Gateway/GatewayClass entitlements unavailable: "+err.Error())
	}
	tenant := &unstructured.Unstructured{}
	tenant.SetGroupVersionKind(tenantGVK)
	if err := r.Client.Get(ctx, types.NamespacedName{Name: tenantName}, tenant); err != nil {
		if apierrors.IsNotFound(err) {
			return ctrl.Result{RequeueAfter: requeueError}, r.markNamespaceError(ctx, ns, fmt.Sprintf("Tenant %s does not exist", tenantName))
		}
		return ctrl.Result{}, err
	}

	desiredLabels, desiredAnnotations, allowed, problem := namespaceDesiredMetadata(ns, tenant, allowedKeys)
	if problem != nil {
		return ctrl.Result{RequeueAfter: requeueError}, r.markNamespaceError(ctx, ns, problem.Error())
	}

	// Ensure baseline resources first, then publish derived metadata and
	// metadata-ready=true atomically. On failure markNamespaceError removes the
	// ready marker, so healthy reconciles are no-op loops.
	if err := r.ensureBaselineQuota(ctx, ns, allowed); err != nil {
		return ctrl.Result{}, r.failNamespace(ctx, ns, err)
	}
	if err := r.ensureDefaultDenyNetworkPolicy(ctx, ns); err != nil {
		return ctrl.Result{}, r.failNamespace(ctx, ns, err)
	}
	if err := r.ensureDefaultDenyEgressPolicy(ctx, ns); err != nil {
		return ctrl.Result{}, r.failNamespace(ctx, ns, err)
	}
	if err := r.ensureMetadataViewerAccess(ctx, ns, tenant); err != nil {
		return ctrl.Result{}, r.failNamespace(ctx, ns, err)
	}
	if err := r.ensureOriginCACopies(ctx, ns, tenantName); err != nil {
		return ctrl.Result{}, r.failNamespace(ctx, ns, err)
	}
	desiredAnnotations[NamespaceMetadataReadyAnnotation] = "true"
	delete(desiredAnnotations, NamespaceMetadataErrorAnnotation)
	if err := r.updateNamespaceMetadata(ctx, ns, desiredLabels, desiredAnnotations); err != nil {
		return ctrl.Result{}, err
	}
	return ctrl.Result{RequeueAfter: requeueReady}, nil
}

type metadataProblem struct{ message string }

func (p *metadataProblem) Error() string { return p.message }

func namespaceDesiredMetadata(ns *corev1.Namespace, tenant *unstructured.Unstructured, allowedKeys map[string]bool) (map[string]string, map[string]string, map[string]bool, error) {
	tenantName := tenant.GetName()
	tenantAnnotations := tenant.GetAnnotations()
	if tenantAnnotations == nil {
		tenantAnnotations = map[string]string{}
	}
	tenantLabels := tenant.GetLabels()
	region := ""
	if tenantLabels != nil {
		region = strings.TrimSpace(tenantLabels[TenantRegionLabel])
	}
	if region == "" {
		return nil, nil, nil, &metadataProblem{fmt.Sprintf("Tenant %s is missing administrator %s label", tenantName, TenantRegionLabel)}
	}
	rawEntitlements := strings.TrimSpace(tenantAnnotations[TenantEntitlementsAnnotation])
	if rawEntitlements == "" {
		return nil, nil, nil, &metadataProblem{fmt.Sprintf("Tenant %s is missing administrator %s metadata", tenantName, TenantEntitlementsAnnotation)}
	}
	allowed := map[string]bool{}
	for _, item := range strings.Split(rawEntitlements, ",") {
		item = strings.TrimSpace(item)
		if item == "" {
			continue
		}
		key := entitlementLabelKey(item)
		if !allowedKeys[key] {
			return nil, nil, nil, &metadataProblem{fmt.Sprintf("Tenant %s requests unknown entitlement %q", tenantName, item)}
		}
		allowed[key] = true
	}
	if len(allowed) == 0 {
		return nil, nil, nil, &metadataProblem{fmt.Sprintf("Tenant %s enables no known entitlements", tenantName)}
	}

	labels := map[string]string{}
	for k, v := range ns.Labels {
		labels[k] = v
	}
	// Namespace name is the project identity; remove legacy duplicate fields.
	delete(labels, "edge.example.com/project")
	delete(labels, "edge.example.com/environment")
	labels[NamespaceOrganizationLabel] = tenantName
	labels[NamespaceRegionLabel] = region
	// The Tenant is authoritative: enforce every known entitlement label and
	// remove any stale shared/dedicated entitlement labels not allowed.
	for key := range allowedKeys {
		if allowed[key] {
			labels[key] = "true"
		} else {
			delete(labels, key)
		}
	}
	for k := range labels {
		if strings.HasPrefix(k, "edge.example.com/shared-") || strings.HasPrefix(k, "edge.example.com/dedicated-") {
			if !allowed[k] {
				delete(labels, k)
			}
		}
	}

	annotations := map[string]string{}
	for k, v := range ns.Annotations {
		annotations[k] = v
	}
	// Hostname rights come from the Tenant zones annotation; discovery
	// annotations are copied to the protected Namespace metadata.
	if zones := strings.TrimSpace(tenantAnnotations[TenantZonesAnnotation]); zones != "" {
		annotations["edge.example.com/zones"] = zones
	} else {
		delete(annotations, "edge.example.com/zones")
	}
	for _, key := range []string{"classes", "features"} {
		annotationKey := "edge.example.com/" + key
		if value := strings.TrimSpace(tenantAnnotations[annotationKey]); value != "" {
			annotations[annotationKey] = value
		} else {
			delete(annotations, annotationKey)
		}
	}
	// Remove legacy/obsolete metadata that is no longer derived.
	delete(annotations, "edge.example.com/probe-path")
	delete(annotations, "edge.example.com/pools")
	return labels, annotations, allowed, nil
}

func (r *NamespaceReconciler) updateNamespaceMetadata(ctx context.Context, ns *corev1.Namespace, labels, annotations map[string]string) error {
	if ns.Labels == nil {
		ns.Labels = map[string]string{}
	}
	if ns.Annotations == nil {
		ns.Annotations = map[string]string{}
	}
	if reflect.DeepEqual(ns.Labels, labels) && reflect.DeepEqual(ns.Annotations, annotations) {
		return nil
	}
	ns.Labels = labels
	ns.Annotations = annotations
	return r.Client.Update(ctx, ns)
}

func (r *NamespaceReconciler) markNamespaceError(ctx context.Context, ns *corev1.Namespace, message string) error {
	if len(message) > 512 {
		message = message[:512]
	}
	if ns.Annotations == nil {
		ns.Annotations = map[string]string{}
	}
	if ns.Annotations[NamespaceMetadataErrorAnnotation] == message && ns.Annotations[NamespaceMetadataReadyAnnotation] != "true" {
		return nil
	}
	delete(ns.Annotations, NamespaceMetadataReadyAnnotation)
	ns.Annotations[NamespaceMetadataErrorAnnotation] = message
	return r.Client.Update(ctx, ns)
}

func (r *NamespaceReconciler) failNamespace(ctx context.Context, ns *corev1.Namespace, cause error) error {
	_ = r.markNamespaceError(ctx, ns, cause.Error())
	return cause
}

func baselineManagerLabels(nsName string) map[string]string {
	return map[string]string{
		namespaceManagedByLabel: namespaceInitializerName,
		namespaceNameLabel:      nsName,
	}
}

func (r *NamespaceReconciler) ensureBaselineQuota(ctx context.Context, ns *corev1.Namespace, allowed map[string]bool) error {
	dedicated := false
	shared := false
	for key := range allowed {
		if strings.Contains(key, "dedicated-") {
			dedicated = true
		}
		if strings.Contains(key, "shared-") {
			shared = true
		}
	}
	gateways := "0"
	if dedicated {
		gateways = "2"
	}
	listenersets := "0"
	if shared {
		listenersets = "10"
	}
	desired := &corev1.ResourceQuota{
		ObjectMeta: metav1.ObjectMeta{
			Name:      "edge-objects",
			Namespace: ns.Name,
			Labels:    baselineManagerLabels(ns.Name),
		},
		Spec: corev1.ResourceQuotaSpec{
			Hard: corev1.ResourceList{
				corev1.ResourceName("count/gateways.gateway.networking.k8s.io"):     resource.MustParse(gateways),
				corev1.ResourceName("count/httproutes.gateway.networking.k8s.io"):   resource.MustParse("50"),
				corev1.ResourceName("count/listenersets.gateway.networking.k8s.io"): resource.MustParse(listenersets),
				corev1.ResourceName("count/issuers.cert-manager.io"):                resource.MustParse("10"),
				corev1.ResourceName("count/backends.gateway.envoyproxy.io"):         resource.MustParse("20"),
				corev1.ResourceName("count/certificates.cert-manager.io"):           resource.MustParse("10"),
			},
		},
	}
	current := &corev1.ResourceQuota{}
	err := r.Client.Get(ctx, types.NamespacedName{Namespace: ns.Name, Name: desired.Name}, current)
	if apierrors.IsNotFound(err) {
		return r.Client.Create(ctx, desired)
	}
	if err != nil {
		return err
	}
	changed := false
	if !equality.Semantic.DeepEqual(current.Spec.Hard, desired.Spec.Hard) {
		current.Spec.Hard = desired.Spec.Hard
		changed = true
	}
	if mergeOwnedLabels(&current.ObjectMeta, ns.Name) {
		changed = true
	}
	if changed {
		return r.Client.Update(ctx, current)
	}
	return nil
}

func mergeOwnedLabels(meta *metav1.ObjectMeta, nsName string) bool {
	changed := false
	if meta.Labels == nil {
		meta.Labels = map[string]string{}
	}
	for k, v := range baselineManagerLabels(nsName) {
		if meta.Labels[k] != v {
			meta.Labels[k] = v
			changed = true
		}
	}
	return changed
}

func (r *NamespaceReconciler) ensureDefaultDenyNetworkPolicy(ctx context.Context, ns *corev1.Namespace) error {
	desired := &networkingv1.NetworkPolicy{
		ObjectMeta: metav1.ObjectMeta{
			Name:      "default-deny-all",
			Namespace: ns.Name,
			Labels:    baselineManagerLabels(ns.Name),
		},
		Spec: networkingv1.NetworkPolicySpec{
			PodSelector: metav1.LabelSelector{
				MatchExpressions: []metav1.LabelSelectorRequirement{{
					Key:      GatewayOwningGatewayLabel,
					Operator: metav1.LabelSelectorOpDoesNotExist,
				}},
			},
			PolicyTypes: []networkingv1.PolicyType{networkingv1.PolicyTypeIngress, networkingv1.PolicyTypeEgress},
		},
	}
	current := &networkingv1.NetworkPolicy{}
	err := r.Client.Get(ctx, types.NamespacedName{Namespace: ns.Name, Name: desired.Name}, current)
	if apierrors.IsNotFound(err) {
		return r.Client.Create(ctx, desired)
	}
	if err != nil {
		return err
	}
	changed := false
	if !equality.Semantic.DeepEqual(current.Spec, desired.Spec) {
		current.Spec = desired.Spec
		changed = true
	}
	if mergeOwnedLabels(&current.ObjectMeta, ns.Name) {
		changed = true
	}
	if changed {
		return r.Client.Update(ctx, current)
	}
	return nil
}

func (r *NamespaceReconciler) ensureDefaultDenyEgressPolicy(ctx context.Context, ns *corev1.Namespace) error {
	desired := &unstructured.Unstructured{Object: map[string]any{}}
	desired.SetGroupVersionKind(ciliumNetworkPolicyGVK)
	desired.SetName(DefaultDenyEgressPolicyName)
	desired.SetNamespace(ns.Name)
	desired.SetLabels(baselineManagerLabels(ns.Name))
	desired.Object["spec"] = map[string]any{
		"endpointSelector": map[string]any{
			"matchExpressions": []any{
				map[string]any{
					"key":      GatewayOwningGatewayLabel,
					"operator": "Exists",
				},
			},
		},
		// A single empty rule (egress: [{}]) puts the selected proxy pods into
		// Cilium egress default-deny without allowing any peer (including DNS).
		// Cilium rejects an empty egress list ([]), which would mark the policy
		// Valid=False and not enforce it. Teams add their own CiliumNetworkPolicy
		// objects to allow DNS and approved origins.
		"egress": []any{map[string]any{}},
	}
	current := &unstructured.Unstructured{}
	current.SetGroupVersionKind(ciliumNetworkPolicyGVK)
	err := r.Client.Get(ctx, types.NamespacedName{Namespace: ns.Name, Name: DefaultDenyEgressPolicyName}, current)
	if apierrors.IsNotFound(err) {
		return r.Client.Create(ctx, desired)
	}
	if err != nil {
		return err
	}
	if current.GetLabels()[namespaceManagedByLabel] != namespaceInitializerName {
		return fmt.Errorf("CiliumNetworkPolicy %s/%s exists and is not managed by %s", ns.Name, DefaultDenyEgressPolicyName, namespaceInitializerName)
	}
	changed := false
	if !reflect.DeepEqual(current.Object["spec"], desired.Object["spec"]) {
		current.Object["spec"] = desired.Object["spec"]
		changed = true
	}
	meta := current.Object
	if meta["metadata"] == nil {
		meta["metadata"] = map[string]any{}
	}
	// mergeOwnedLabels works on ObjectMeta; keep labels aligned explicitly.
	labels := current.GetLabels()
	if labels == nil {
		labels = map[string]string{}
	}
	for k, v := range baselineManagerLabels(ns.Name) {
		if labels[k] != v {
			labels[k] = v
			changed = true
		}
	}
	current.SetLabels(labels)
	if changed {
		return r.Client.Update(ctx, current)
	}
	return nil
}

func (r *NamespaceReconciler) ensureMetadataViewerAccess(ctx context.Context, ns *corev1.Namespace, tenant *unstructured.Unstructured) error {
	subjects := tenantOwnerSubjects(tenant)
	if len(subjects) == 0 {
		return nil
	}
	name := "edge-namespace-metadata-" + ns.Name
	ownerRef := metav1.OwnerReference{
		APIVersion: "v1",
		Kind:       "Namespace",
		Name:       ns.Name,
		UID:        ns.UID,
	}
	role := &rbacv1.ClusterRole{
		ObjectMeta: metav1.ObjectMeta{Name: name, Labels: baselineManagerLabels(ns.Name), OwnerReferences: []metav1.OwnerReference{ownerRef}},
		Rules: []rbacv1.PolicyRule{{
			APIGroups:     []string{""},
			Resources:     []string{"namespaces"},
			ResourceNames: []string{ns.Name},
			Verbs:         []string{"get"},
		}},
	}
	if err := r.ensureManagedClusterRole(ctx, role, ns.Name); err != nil {
		return err
	}
	binding := &rbacv1.ClusterRoleBinding{
		ObjectMeta: metav1.ObjectMeta{Name: name, Labels: baselineManagerLabels(ns.Name), OwnerReferences: []metav1.OwnerReference{ownerRef}},
		RoleRef:    rbacv1.RoleRef{APIGroup: "rbac.authorization.k8s.io", Kind: "ClusterRole", Name: name},
		Subjects:   subjects,
	}
	return r.ensureManagedClusterRoleBinding(ctx, binding, ns.Name)
}

func tenantOwnerSubjects(tenant *unstructured.Unstructured) []rbacv1.Subject {
	seen := map[string]bool{}
	var out []rbacv1.Subject
	add := func(kind, name, namespace string) {
		if name == "" {
			return
		}
		if kind == "ServiceAccount" {
			if namespace == "" {
				namespace, name = parseServiceAccountName(name)
			}
		}
		subject := rbacv1.Subject{Kind: kind, Name: name, Namespace: namespace}
		if kind != "ServiceAccount" {
			subject.APIGroup = "rbac.authorization.k8s.io"
		}
		key := kind + "|" + namespace + "|" + name
		if seen[key] {
			return
		}
		seen[key] = true
		out = append(out, subject)
	}
	if owners, found, _ := unstructured.NestedSlice(tenant.Object, "spec", "owners"); found {
		for _, raw := range owners {
			owner, ok := raw.(map[string]any)
			if !ok {
				continue
			}
			kind, _ := owner["kind"].(string)
			name, _ := owner["name"].(string)
			if kind == "" || name == "" {
				continue
			}
			add(kind, name, "")
		}
	}
	if bindings, found, _ := unstructured.NestedSlice(tenant.Object, "spec", "additionalRoleBindings"); found {
		for _, raw := range bindings {
			binding, ok := raw.(map[string]any)
			if !ok {
				continue
			}
			subjects, _ := binding["subjects"].([]any)
			for _, rawSubject := range subjects {
				subject, ok := rawSubject.(map[string]any)
				if !ok {
					continue
				}
				kind, _ := subject["kind"].(string)
				name, _ := subject["name"].(string)
				namespace, _ := subject["namespace"].(string)
				if kind == "ServiceAccount" && (namespace == "kyverno" || nsNamespaceFromSA(name) == "kyverno") {
					// Kyverno already receives its own namespaced RoleBinding
					// via Capsule additionalRoleBindings and does not need
					// cluster-scoped Namespace get.
					continue
				}
				add(kind, name, namespace)
			}
		}
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Kind != out[j].Kind {
			return out[i].Kind < out[j].Kind
		}
		if out[i].Namespace != out[j].Namespace {
			return out[i].Namespace < out[j].Namespace
		}
		return out[i].Name < out[j].Name
	})
	return out
}

func nsNamespaceFromSA(name string) string {
	ns, _ := parseServiceAccountName(name)
	return ns
}

func parseServiceAccountName(name string) (namespace, saName string) {
	name = strings.TrimPrefix(name, "system:serviceaccount:")
	if i := strings.Index(name, "/"); i > 0 {
		return name[:i], name[i+1:]
	}
	parts := strings.Split(name, ":")
	if len(parts) == 2 {
		return parts[0], parts[1]
	}
	return "", ""
}

func (r *NamespaceReconciler) ensureManagedClusterRole(ctx context.Context, desired *rbacv1.ClusterRole, nsName string) error {
	current := &rbacv1.ClusterRole{}
	err := r.Client.Get(ctx, types.NamespacedName{Name: desired.Name}, current)
	if apierrors.IsNotFound(err) {
		return r.Client.Create(ctx, desired)
	}
	if err != nil {
		return err
	}
	if current.Labels[namespaceManagedByLabel] != namespaceInitializerName {
		return fmt.Errorf("ClusterRole %s exists and is not managed by %s", desired.Name, namespaceInitializerName)
	}
	changed := false
	if !equality.Semantic.DeepEqual(current.Rules, desired.Rules) {
		current.Rules = desired.Rules
		changed = true
	}
	if !equality.Semantic.DeepEqual(current.OwnerReferences, desired.OwnerReferences) {
		current.OwnerReferences = desired.OwnerReferences
		changed = true
	}
	if mergeOwnedLabels(&current.ObjectMeta, nsName) {
		changed = true
	}
	if changed {
		return r.Client.Update(ctx, current)
	}
	return nil
}

func (r *NamespaceReconciler) ensureManagedClusterRoleBinding(ctx context.Context, desired *rbacv1.ClusterRoleBinding, nsName string) error {
	current := &rbacv1.ClusterRoleBinding{}
	err := r.Client.Get(ctx, types.NamespacedName{Name: desired.Name}, current)
	if apierrors.IsNotFound(err) {
		return r.Client.Create(ctx, desired)
	}
	if err != nil {
		return err
	}
	if current.Labels[namespaceManagedByLabel] != namespaceInitializerName {
		return fmt.Errorf("ClusterRoleBinding %s exists and is not managed by %s", desired.Name, namespaceInitializerName)
	}
	changed := false
	if !equality.Semantic.DeepEqual(current.Subjects, desired.Subjects) {
		current.Subjects = desired.Subjects
		changed = true
	}
	if !equality.Semantic.DeepEqual(current.RoleRef, desired.RoleRef) {
		current.RoleRef = desired.RoleRef
		changed = true
	}
	if !equality.Semantic.DeepEqual(current.OwnerReferences, desired.OwnerReferences) {
		current.OwnerReferences = desired.OwnerReferences
		changed = true
	}
	if mergeOwnedLabels(&current.ObjectMeta, nsName) {
		changed = true
	}
	if changed {
		return r.Client.Update(ctx, current)
	}
	return nil
}

func (r *NamespaceReconciler) ensureOriginCACopies(ctx context.Context, ns *corev1.Namespace, tenantName string) error {
	sourceList := &corev1.ConfigMapList{}
	if err := r.Client.List(ctx, sourceList, client.InNamespace(originCASourceNamespace), client.MatchingLabels{
		TenantOriginCALabel: tenantName,
		OriginCALabel:       "true",
	}); err != nil {
		return err
	}
	desiredNames := map[string]bool{}
	for i := range sourceList.Items {
		source := &sourceList.Items[i]
		if source.Data["ca.crt"] == "" {
			continue
		}
		desiredNames[source.Name] = true
		desired := &corev1.ConfigMap{
			ObjectMeta: metav1.ObjectMeta{
				Name:      source.Name,
				Namespace: ns.Name,
				Labels: map[string]string{
					namespaceManagedByLabel: namespaceInitializerName,
					namespaceNameLabel:      ns.Name,
					OriginCALabel:           "true",
					TenantOriginCALabel:     tenantName,
				},
				Annotations: map[string]string{
					"edge.example.com/source-namespace": originCASourceNamespace,
				},
			},
			Data: map[string]string{"ca.crt": source.Data["ca.crt"]},
		}
		current := &corev1.ConfigMap{}
		err := r.Client.Get(ctx, types.NamespacedName{Namespace: ns.Name, Name: source.Name}, current)
		if apierrors.IsNotFound(err) {
			if err := r.Client.Create(ctx, desired); err != nil {
				return err
			}
			continue
		}
		if err != nil {
			return err
		}
		managed := current.Labels[namespaceManagedByLabel] == namespaceInitializerName
		trustedCA := current.Labels[OriginCALabel] == "true"
		if !managed && !trustedCA {
			return fmt.Errorf("ConfigMap %s/%s exists and is not an initializer-managed origin CA bundle", ns.Name, source.Name)
		}
		changed := false
		if !reflect.DeepEqual(current.Data, desired.Data) {
			current.Data = desired.Data
			changed = true
		}
		for k, v := range desired.Labels {
			if current.Labels[k] != v {
				changed = true
			}
		}
		if !changed {
			continue
		}
		if current.Labels == nil {
			current.Labels = map[string]string{}
		}
		for k, v := range desired.Labels {
			current.Labels[k] = v
		}
		if err := r.Client.Update(ctx, current); err != nil {
			return err
		}
	}
	// Remove stale initializer-managed CA copies whose source was withdrawn.
	owned := &corev1.ConfigMapList{}
	if err := r.Client.List(ctx, owned, client.InNamespace(ns.Name), client.MatchingLabels{
		namespaceManagedByLabel: namespaceInitializerName,
		OriginCALabel:           "true",
	}); err != nil {
		return err
	}
	for i := range owned.Items {
		if !desiredNames[owned.Items[i].Name] {
			if err := r.Client.Delete(ctx, &owned.Items[i]); err != nil && !apierrors.IsNotFound(err) {
				return err
			}
		}
	}
	return nil
}
