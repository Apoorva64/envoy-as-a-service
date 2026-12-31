package platform

import (
	"context"
	"strings"
	"testing"

	"sigs.k8s.io/controller-runtime/pkg/client"
	"sigs.k8s.io/controller-runtime/pkg/client/fake"
)

func TestDiscoverAllowedEntitlementsFromLiveResources(t *testing.T) {
	objects := []client.Object{
		testSharedGateway("shared-public", "edge-public-system", "public", ""),
		testSharedGateway("shared-private", "edge-private-system", "private", "custom-shared"),
		testSharedGateway("tenant-gateway", "retail-prod", "public", "ignored"),
		testGatewayClass("edge-public", "public", ""),
		testGatewayClass("edge-private", "private", "custom-dedicated"),
	}
	// A gateway without the shared role is ignored even if it has labels.
	objects[2].SetLabels(map[string]string{
		PlatformPartOfLabel: PlatformPartOfValue,
		ExposureLabel:       "public",
	})
	c := fake.NewClientBuilder().WithScheme(testScheme(t)).WithObjects(objects...).Build()
	allowed, err := DiscoverAllowedEntitlements(context.Background(), c)
	if err != nil {
		t.Fatal(err)
	}
	for _, key := range []string{
		"edge.example.com/shared-public",
		"edge.example.com/custom-shared",
		"edge.example.com/dedicated-public",
		"edge.example.com/custom-dedicated",
	} {
		if !allowed[key] {
			t.Errorf("missing allowed entitlement %s: %v", key, allowed)
		}
	}
	if len(allowed) != 4 {
		t.Fatalf("allowed entitlements = %v, want 4 entries", allowed)
	}
}

func TestDiscoverAllowedEntitlementsFailsClosedOnMalformedLabels(t *testing.T) {
	c := fake.NewClientBuilder().WithScheme(testScheme(t)).WithObjects(
		testSharedGateway("shared-public", "edge-public-system", "internal", ""),
	).Build()
	if _, err := DiscoverAllowedEntitlements(context.Background(), c); err == nil || !strings.Contains(err.Error(), "unsupported") {
		t.Fatalf("malformed shared Gateway exposure error = %v", err)
	}

	empty := fake.NewClientBuilder().WithScheme(testScheme(t)).Build()
	if _, err := DiscoverAllowedEntitlements(context.Background(), empty); err == nil {
		t.Fatal("expected error when no shared Gateways/GatewayClasses exist")
	}
}

func TestNamespaceInitializerRequiresTenantRegionLabel(t *testing.T) {
	ns := minimalTenantNamespace("retail-p7f3e")
	tenant := testTenantObject(defaultTenantAnnotations())
	tenant.SetLabels(map[string]string{PlatformPartOfLabel: PlatformPartOfValue})
	r, c := newNamespaceInitEnv(t, ns, tenant)
	reconcileNamespace(t, r, ns.Name)
	got := getInitNamespace(t, c, ns.Name)
	if got.Annotations[NamespaceMetadataReadyAnnotation] == "true" {
		t.Fatal("namespace marked ready without Tenant region label")
	}
	if !strings.Contains(got.Annotations[NamespaceMetadataErrorAnnotation], TenantRegionLabel) {
		t.Fatalf("metadata error = %q, want missing region label", got.Annotations[NamespaceMetadataErrorAnnotation])
	}
}
