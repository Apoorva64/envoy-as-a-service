package platform

import (
	"context"
	"reflect"
	"testing"

	corev1 "k8s.io/api/core/v1"
	networkingv1 "k8s.io/api/networking/v1"
	rbacv1 "k8s.io/api/rbac/v1"
	apierrors "k8s.io/apimachinery/pkg/api/errors"
	"k8s.io/apimachinery/pkg/api/resource"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/apis/meta/v1/unstructured"
	"k8s.io/apimachinery/pkg/types"
	ctrl "sigs.k8s.io/controller-runtime"
	"sigs.k8s.io/controller-runtime/pkg/client"
	"sigs.k8s.io/controller-runtime/pkg/client/fake"
)

func minimalTenantNamespace(name string) *corev1.Namespace {
	return &corev1.Namespace{
		ObjectMeta: metav1.ObjectMeta{
			Name: name,
			UID:  types.UID("ns-uid-" + name),
			Labels: map[string]string{
				NamespaceTenantLabel: "retail",
			},
		},
	}
}

func testTenantObject(annotations map[string]string) *unstructured.Unstructured {
	obj := &unstructured.Unstructured{Object: map[string]any{}}
	obj.SetGroupVersionKind(tenantGVK)
	obj.SetName("retail")
	obj.SetLabels(map[string]string{
		PlatformPartOfLabel: PlatformPartOfValue,
		TenantRegionLabel:   "paris",
	})
	obj.SetAnnotations(annotations)
	obj.Object["spec"] = map[string]any{
		"namespaceOptions": map[string]any{"quota": int64(20)},
		"owners": []any{
			map[string]any{"kind": "Group", "name": "oidc:retail-portal-editors", "clusterRoles": []any{"edge-editor"}},
			map[string]any{"kind": "Group", "name": "oidc:retail-dedicated-editors", "clusterRoles": []any{"dedicated-gateway-editor"}},
		},
		"additionalRoleBindings": []any{
			map[string]any{
				"clusterRoleName": "edge-viewer",
				"subjects":        []any{map[string]any{"kind": "Group", "name": "oidc:retail-portal-viewers", "apiGroup": "rbac.authorization.k8s.io"}},
			},
			map[string]any{
				"clusterRoleName": "kyverno-edge-reader",
				"subjects":        []any{map[string]any{"kind": "ServiceAccount", "name": "kyverno-admission-controller", "namespace": "kyverno"}},
			},
		},
	}
	return obj
}

func testOriginCASource() *corev1.ConfigMap {
	return &corev1.ConfigMap{
		ObjectMeta: metav1.ObjectMeta{
			Name:      "staff-origin-ca",
			Namespace: PlatformNamespace,
			Labels: map[string]string{
				OriginCALabel:       "true",
				TenantOriginCALabel: "retail",
			},
		},
		Data: map[string]string{"ca.crt": "TEST-CA-PEM"},
	}
}

func defaultTenantAnnotations() map[string]string {
	return map[string]string{
		TenantEntitlementsAnnotation: "shared-public,shared-private,dedicated-public,dedicated-private",
		TenantZonesAnnotation:        "example.com,corp.example.com",
		"edge.example.com/features":  "shared-public,shared-private,dedicated-public,dedicated-private",
		"edge.example.com/classes":   "edge-public,edge-private",
	}
}

func newNamespaceInitEnv(t *testing.T, ns *corev1.Namespace, tenant *unstructured.Unstructured, extras ...client.Object) (*NamespaceReconciler, client.Client) {
	t.Helper()
	objects := []client.Object{ns, tenant, testOriginCASource()}
	objects = append(objects, testEntitlementResources()...)
	objects = append(objects, extras...)
	c := fake.NewClientBuilder().WithScheme(testScheme(t)).WithObjects(objects...).Build()
	return NewNamespaceReconciler(c), c
}

func reconcileNamespace(t *testing.T, r *NamespaceReconciler, name string) ctrl.Result {
	t.Helper()
	res, err := r.Reconcile(context.Background(), ctrl.Request{NamespacedName: types.NamespacedName{Name: name}})
	if err != nil {
		t.Fatalf("namespace reconcile %s: %v", name, err)
	}
	return res
}

func getInitNamespace(t *testing.T, c client.Client, name string) *corev1.Namespace {
	t.Helper()
	ns := &corev1.Namespace{}
	if err := c.Get(context.Background(), types.NamespacedName{Name: name}, ns); err != nil {
		t.Fatal(err)
	}
	return ns
}

func quotaString(q resource.Quantity) string { return q.String() }

func TestNamespaceInitializerDerivesMetadataAndBaselineResources(t *testing.T) {
	ns := minimalTenantNamespace("retail-p7f3b")
	tenant := testTenantObject(defaultTenantAnnotations())
	r, c := newNamespaceInitEnv(t, ns, tenant)
	reconcileNamespace(t, r, ns.Name)

	got := getInitNamespace(t, c, ns.Name)
	for k, want := range map[string]string{
		NamespaceOrganizationLabel:           "retail",
		NamespaceRegionLabel:                 "paris",
		"edge.example.com/shared-public":     "true",
		"edge.example.com/shared-private":    "true",
		"edge.example.com/dedicated-public":  "true",
		"edge.example.com/dedicated-private": "true",
	} {
		if got.Labels[k] != want {
			t.Errorf("label %s = %q, want %q", k, got.Labels[k], want)
		}
	}
	for _, removed := range []string{"edge.example.com/project", "edge.example.com/environment"} {
		if _, ok := got.Labels[removed]; ok {
			t.Errorf("legacy label %s still present", removed)
		}
	}
	if got.Annotations[NamespaceMetadataReadyAnnotation] != "true" {
		t.Fatalf("metadata-ready = %q", got.Annotations[NamespaceMetadataReadyAnnotation])
	}
	if got.Annotations["edge.example.com/zones"] != "example.com,corp.example.com" {
		t.Fatalf("zones metadata not copied from Tenant: %v", got.Annotations)
	}
	if _, ok := got.Annotations["edge.example.com/probe-path"]; ok {
		t.Fatal("probe-path metadata should not be derived")
	}
	if got.Annotations[NamespaceMetadataErrorAnnotation] != "" {
		t.Fatalf("unexpected metadata error: %q", got.Annotations[NamespaceMetadataErrorAnnotation])
	}

	quota := &corev1.ResourceQuota{}
	if err := c.Get(context.Background(), types.NamespacedName{Namespace: ns.Name, Name: "edge-objects"}, quota); err != nil {
		t.Fatalf("baseline ResourceQuota missing: %v", err)
	}
	if quotaString(quota.Spec.Hard[corev1.ResourceName("count/gateways.gateway.networking.k8s.io")]) != "2" ||
		quotaString(quota.Spec.Hard[corev1.ResourceName("count/listenersets.gateway.networking.k8s.io")]) != "10" ||
		quotaString(quota.Spec.Hard[corev1.ResourceName("count/issuers.cert-manager.io")]) != "10" {
		t.Fatalf("unexpected quota hard limits: %v", quota.Spec.Hard)
	}
	if _, ok := quota.Spec.Hard[corev1.ResourceName("count/domains.edge.example.com")]; ok {
		t.Fatal("Domain quota should not exist after Domain CRD removal")
	}
	netpol := &networkingv1.NetworkPolicy{}
	if err := c.Get(context.Background(), types.NamespacedName{Namespace: ns.Name, Name: "default-deny-all"}, netpol); err != nil {
		t.Fatalf("baseline NetworkPolicy missing: %v", err)
	}
	if len(netpol.Spec.PolicyTypes) != 2 ||
		len(netpol.Spec.PodSelector.MatchExpressions) != 1 ||
		netpol.Spec.PodSelector.MatchExpressions[0].Key != GatewayOwningGatewayLabel ||
		netpol.Spec.PodSelector.MatchExpressions[0].Operator != metav1.LabelSelectorOpDoesNotExist {
		t.Fatalf("unexpected NetworkPolicy: %+v", netpol.Spec)
	}
	egress := &unstructured.Unstructured{}
	egress.SetGroupVersionKind(ciliumNetworkPolicyGVK)
	if err := c.Get(context.Background(), types.NamespacedName{Namespace: ns.Name, Name: DefaultDenyEgressPolicyName}, egress); err != nil {
		t.Fatalf("baseline default-deny CiliumNetworkPolicy missing: %v", err)
	}
	egressRules, found, _ := unstructured.NestedSlice(egress.Object, "spec", "egress")
	if !found || len(egressRules) != 1 {
		t.Fatalf("baseline CiliumNetworkPolicy egress should have one empty default-deny rule, got found=%v rules=%v", found, egressRules)
	}
	if rule, ok := egressRules[0].(map[string]any); !ok || len(rule) != 0 {
		t.Fatalf("baseline CiliumNetworkPolicy egress rule should be empty, got %#v", egressRules[0])
	}
	sel, found, _ := unstructured.NestedSlice(egress.Object, "spec", "endpointSelector", "matchExpressions")
	if !found || len(sel) != 1 {
		t.Fatalf("baseline CiliumNetworkPolicy selector missing: %v", egress.Object["spec"])
	}
	caCopy := &corev1.ConfigMap{}
	if err := c.Get(context.Background(), types.NamespacedName{Namespace: ns.Name, Name: "staff-origin-ca"}, caCopy); err != nil {
		t.Fatalf("origin CA copy missing: %v", err)
	}
	if caCopy.Data["ca.crt"] != "TEST-CA-PEM" || caCopy.Labels[OriginCALabel] != "true" {
		t.Fatalf("unexpected CA copy: %v %v", caCopy.Data, caCopy.Labels)
	}
	role := &rbacv1.ClusterRole{}
	if err := c.Get(context.Background(), types.NamespacedName{Name: "edge-namespace-metadata-" + ns.Name}, role); err != nil {
		t.Fatalf("metadata viewer ClusterRole missing: %v", err)
	}
	if !reflect.DeepEqual(role.Rules[0].ResourceNames, []string{ns.Name}) || role.Rules[0].Verbs[0] != "get" {
		t.Fatalf("unexpected metadata viewer role rules: %+v", role.Rules)
	}
	binding := &rbacv1.ClusterRoleBinding{}
	if err := c.Get(context.Background(), types.NamespacedName{Name: "edge-namespace-metadata-" + ns.Name}, binding); err != nil {
		t.Fatalf("metadata viewer binding missing: %v", err)
	}
	subjectNames := map[string]bool{}
	for _, s := range binding.Subjects {
		subjectNames[s.Kind+"/"+s.Name] = true
		if s.Namespace == "kyverno" {
			t.Fatalf("Kyverno SA should not receive cluster-scoped namespace get: %+v", binding.Subjects)
		}
	}
	for _, want := range []string{"Group/oidc:retail-portal-editors", "Group/oidc:retail-dedicated-editors", "Group/oidc:retail-portal-viewers"} {
		if !subjectNames[want] {
			t.Errorf("metadata viewer binding missing subject %s: %+v", want, binding.Subjects)
		}
	}

	rv := got.ResourceVersion
	reconcileNamespace(t, r, ns.Name)
	if after := getInitNamespace(t, c, ns.Name); after.ResourceVersion != rv {
		t.Fatalf("healthy reconcile changed Namespace resourceVersion: %s -> %s", rv, after.ResourceVersion)
	}
}

func TestNamespaceInitializerTracksTenantEntitlementsZonesAndCASourceRemoval(t *testing.T) {
	ns := minimalTenantNamespace("retail-p7f3c")
	ns.Labels["edge.example.com/project"] = "ignored"
	ns.Labels["edge.example.com/environment"] = "prod"
	ns.Labels["edge.example.com/dedicated-private"] = "true"
	ns.Annotations = map[string]string{
		"edge.example.com/probe-path": "/legacy",
		"edge.example.com/pools":      "legacy",
	}
	annotations := defaultTenantAnnotations()
	annotations[TenantEntitlementsAnnotation] = "shared-public"
	annotations[TenantZonesAnnotation] = "example.com"
	tenant := testTenantObject(annotations)
	r, c := newNamespaceInitEnv(t, ns, tenant)
	reconcileNamespace(t, r, ns.Name)

	got := getInitNamespace(t, c, ns.Name)
	if got.Labels["edge.example.com/shared-public"] != "true" {
		t.Fatal("allowed shared-public entitlement missing")
	}
	for _, forbidden := range []string{"edge.example.com/shared-private", "edge.example.com/dedicated-public", "edge.example.com/dedicated-private", "edge.example.com/project", "edge.example.com/environment"} {
		if _, ok := got.Labels[forbidden]; ok {
			t.Errorf("label %s should have been removed", forbidden)
		}
	}
	for _, legacy := range []string{"edge.example.com/probe-path", "edge.example.com/pools"} {
		if _, ok := got.Annotations[legacy]; ok {
			t.Errorf("legacy annotation %s should have been removed", legacy)
		}
	}
	if got.Annotations["edge.example.com/zones"] != "example.com" {
		t.Fatalf("zones annotation = %q", got.Annotations["edge.example.com/zones"])
	}
	quota := &corev1.ResourceQuota{}
	if err := c.Get(context.Background(), types.NamespacedName{Namespace: ns.Name, Name: "edge-objects"}, quota); err != nil {
		t.Fatal(err)
	}
	if quotaString(quota.Spec.Hard[corev1.ResourceName("count/gateways.gateway.networking.k8s.io")]) != "0" {
		t.Fatalf("shared-only namespace gateway quota != 0: %v", quota.Spec.Hard)
	}
	if quotaString(quota.Spec.Hard[corev1.ResourceName("count/listenersets.gateway.networking.k8s.io")]) != "10" {
		t.Fatalf("shared namespace listener quota != 10: %v", quota.Spec.Hard)
	}

	_ = c.Get(context.Background(), types.NamespacedName{Name: "retail"}, tenant)
	annotations[TenantEntitlementsAnnotation] = "dedicated-public"
	annotations[TenantZonesAnnotation] = "corp.example.com"
	tenant.SetAnnotations(annotations)
	if err := c.Update(context.Background(), tenant); err != nil {
		t.Fatal(err)
	}
	reconcileNamespace(t, r, ns.Name)
	got = getInitNamespace(t, c, ns.Name)
	if _, ok := got.Labels["edge.example.com/shared-public"]; ok {
		t.Fatal("stale shared-public entitlement remained after Tenant update")
	}
	if got.Labels["edge.example.com/dedicated-public"] != "true" {
		t.Fatal("dedicated-public entitlement not propagated")
	}
	if got.Annotations["edge.example.com/zones"] != "corp.example.com" {
		t.Fatalf("updated zones annotation = %q", got.Annotations["edge.example.com/zones"])
	}

	source := &corev1.ConfigMap{ObjectMeta: metav1.ObjectMeta{Name: "staff-origin-ca", Namespace: PlatformNamespace}}
	if err := c.Delete(context.Background(), source); err != nil {
		t.Fatal(err)
	}
	reconcileNamespace(t, r, ns.Name)
	caCopy := &corev1.ConfigMap{}
	err := c.Get(context.Background(), types.NamespacedName{Namespace: ns.Name, Name: "staff-origin-ca"}, caCopy)
	if !apierrors.IsNotFound(err) {
		t.Fatalf("stale origin CA copy still present: %v", err)
	}
}

func TestNamespaceInitializerFailsClosedUntilTenantMetadataIsValid(t *testing.T) {
	ns := minimalTenantNamespace("retail-p7f3d")
	tenant := testTenantObject(map[string]string{})
	r, c := newNamespaceInitEnv(t, ns, tenant)
	reconcileNamespace(t, r, ns.Name)

	got := getInitNamespace(t, c, ns.Name)
	if got.Annotations[NamespaceMetadataReadyAnnotation] == "true" {
		t.Fatal("namespace marked ready despite missing Tenant entitlements")
	}
	if got.Annotations[NamespaceMetadataErrorAnnotation] == "" {
		t.Fatal("missing metadata error annotation")
	}
	if err := c.Get(context.Background(), types.NamespacedName{Namespace: ns.Name, Name: "edge-objects"}, &corev1.ResourceQuota{}); !apierrors.IsNotFound(err) {
		t.Fatalf("baseline quota created for invalid Tenant metadata: %v", err)
	}

	_ = c.Get(context.Background(), types.NamespacedName{Name: "retail"}, tenant)
	tenant.SetAnnotations(defaultTenantAnnotations())
	if err := c.Update(context.Background(), tenant); err != nil {
		t.Fatal(err)
	}
	reconcileNamespace(t, r, ns.Name)
	got = getInitNamespace(t, c, ns.Name)
	if got.Annotations[NamespaceMetadataReadyAnnotation] != "true" || got.Annotations[NamespaceMetadataErrorAnnotation] != "" {
		t.Fatalf("namespace did not become ready after Tenant fix: %v", got.Annotations)
	}
}

func TestNamespaceInitializerIgnoresNonTenantNamespaces(t *testing.T) {
	ns := &corev1.Namespace{ObjectMeta: metav1.ObjectMeta{Name: "kube-public", UID: "ns-kube-public"}}
	tenant := testTenantObject(defaultTenantAnnotations())
	objects := []client.Object{ns, tenant}
	objects = append(objects, testEntitlementResources()...)
	c := fake.NewClientBuilder().WithScheme(testScheme(t)).WithObjects(objects...).Build()
	r := NewNamespaceReconciler(c)
	reconcileNamespace(t, r, ns.Name)
	got := getInitNamespace(t, c, ns.Name)
	if len(got.Annotations) != 0 || len(got.Labels) != 0 {
		t.Fatalf("non-tenant namespace was modified: labels=%v annotations=%v", got.Labels, got.Annotations)
	}
}
