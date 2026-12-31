package platform

import (
	"testing"

	"k8s.io/apimachinery/pkg/apis/meta/v1/unstructured"
	"k8s.io/apimachinery/pkg/runtime"
	clientgoscheme "k8s.io/client-go/kubernetes/scheme"
	"sigs.k8s.io/controller-runtime/pkg/client"
)

func testScheme(t *testing.T) *runtime.Scheme {
	t.Helper()
	s := runtime.NewScheme()
	if err := clientgoscheme.AddToScheme(s); err != nil {
		t.Fatal(err)
	}
	s.AddKnownTypeWithName(tenantGVK, &unstructured.Unstructured{})
	s.AddKnownTypeWithName(tenantGVK.GroupVersion().WithKind("TenantList"), &unstructured.UnstructuredList{})
	s.AddKnownTypeWithName(ciliumNetworkPolicyGVK, &unstructured.Unstructured{})
	s.AddKnownTypeWithName(ciliumNetworkPolicyGVK.GroupVersion().WithKind("CiliumNetworkPolicyList"), &unstructured.UnstructuredList{})
	s.AddKnownTypeWithName(gatewayGVK, &unstructured.Unstructured{})
	s.AddKnownTypeWithName(gatewayGVK.GroupVersion().WithKind("GatewayList"), &unstructured.UnstructuredList{})
	s.AddKnownTypeWithName(gatewayClassGVK, &unstructured.Unstructured{})
	s.AddKnownTypeWithName(gatewayClassGVK.GroupVersion().WithKind("GatewayClassList"), &unstructured.UnstructuredList{})
	return s
}

func testSharedGateway(name, namespace, exposure, entitlement string) *unstructured.Unstructured {
	obj := &unstructured.Unstructured{Object: map[string]any{}}
	obj.SetGroupVersionKind(gatewayGVK)
	obj.SetName(name)
	obj.SetNamespace(namespace)
	labels := map[string]string{
		PlatformPartOfLabel:    PlatformPartOfValue,
		SharedGatewayRoleLabel: SharedGatewayRole,
		ExposureLabel:          exposure,
	}
	if entitlement != "" {
		labels[EntitlementLabel] = entitlement
	}
	obj.SetLabels(labels)
	return obj
}

func testGatewayClass(name, exposure, entitlement string) *unstructured.Unstructured {
	obj := &unstructured.Unstructured{Object: map[string]any{}}
	obj.SetGroupVersionKind(gatewayClassGVK)
	obj.SetName(name)
	labels := map[string]string{
		PlatformPartOfLabel: PlatformPartOfValue,
		ExposureLabel:       exposure,
	}
	if entitlement != "" {
		labels[EntitlementLabel] = entitlement
	}
	obj.SetLabels(labels)
	return obj
}

func testEntitlementResources() []client.Object {
	return []client.Object{
		testSharedGateway("shared-public", "edge-public-system", "public", "shared-public"),
		testSharedGateway("shared-private", "edge-private-system", "private", "shared-private"),
		testGatewayClass("edge-public", "public", "dedicated-public"),
		testGatewayClass("edge-private", "private", "dedicated-private"),
	}
}
