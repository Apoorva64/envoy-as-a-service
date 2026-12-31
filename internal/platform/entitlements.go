package platform

import (
	"context"
	"fmt"
	"strings"

	"k8s.io/apimachinery/pkg/apis/meta/v1/unstructured"
	"k8s.io/apimachinery/pkg/runtime/schema"
	"sigs.k8s.io/controller-runtime/pkg/client"
)

const (
	// PlatformNamespace is the administrator-owned namespace for origin CA
	// source ConfigMaps.
	PlatformNamespace = "edge-platform-system"

	// PlatformPartOfLabel/PlatformPartOfValue identify platform-owned objects.
	PlatformPartOfLabel = "app.kubernetes.io/part-of"
	PlatformPartOfValue = "edge-platform"
	// SharedGatewayRoleLabel/SharedGatewayRole identify shared Gateways.
	SharedGatewayRoleLabel = "edge.example.com/role"
	SharedGatewayRole      = "shared-gateway"
	// ExposureLabel is the platform-approved public/private exposure marker.
	ExposureLabel = "edge.example.com/exposure"
	// EntitlementLabel optionally overrides the default shared-<exposure> /
	// dedicated-<exposure> entitlement label name.
	EntitlementLabel = "edge.example.com/entitlement"
	// TenantRegionLabel is the administrator-owned region label copied onto
	// Tenant Namespaces as edge.example.com/region.
	TenantRegionLabel = "edge.example.com/region"
)

var (
	gatewayGVK = schema.GroupVersionKind{
		Group:   "gateway.networking.k8s.io",
		Version: "v1",
		Kind:    "Gateway",
	}
	gatewayClassGVK = schema.GroupVersionKind{
		Group:   "gateway.networking.k8s.io",
		Version: "v1",
		Kind:    "GatewayClass",
	}
)

func entitlementLabelKey(value string) string {
	if strings.Contains(value, "/") {
		return value
	}
	return "edge.example.com/" + value
}

// DiscoverAllowedEntitlements derives the entitlement label set from live
// administrator-owned shared Gateways and GatewayClasses. Labels are the
// authority: shared Gateways carry edge.example.com/role=shared-gateway and an
// exposure, GatewayClasses carry an exposure, and both may override the default
// shared-<exposure>/dedicated-<exposure> entitlement label with
// edge.example.com/entitlement. Malformed labeled resources fail closed.
func DiscoverAllowedEntitlements(ctx context.Context, c client.Client) (map[string]bool, error) {
	allowed := map[string]bool{}

	gateways := &unstructured.UnstructuredList{}
	gateways.SetGroupVersionKind(gatewayGVK.GroupVersion().WithKind("GatewayList"))
	if err := c.List(ctx, gateways); err != nil {
		return nil, fmt.Errorf("list shared Gateways: %w", err)
	}
	for i := range gateways.Items {
		gw := &gateways.Items[i]
		labels := gw.GetLabels()
		if labels[PlatformPartOfLabel] != PlatformPartOfValue || labels[SharedGatewayRoleLabel] != SharedGatewayRole {
			continue
		}
		exposure := strings.TrimSpace(labels[ExposureLabel])
		if exposure != "public" && exposure != "private" {
			return nil, fmt.Errorf("shared Gateway %s/%s has unsupported %s=%q", gw.GetNamespace(), gw.GetName(), ExposureLabel, exposure)
		}
		entitlement := strings.TrimSpace(labels[EntitlementLabel])
		if entitlement == "" {
			entitlement = "shared-" + exposure
		}
		allowed[entitlementLabelKey(entitlement)] = true
	}

	classes := &unstructured.UnstructuredList{}
	classes.SetGroupVersionKind(gatewayClassGVK.GroupVersion().WithKind("GatewayClassList"))
	if err := c.List(ctx, classes); err != nil {
		return nil, fmt.Errorf("list GatewayClasses: %w", err)
	}
	for i := range classes.Items {
		gc := &classes.Items[i]
		labels := gc.GetLabels()
		if labels[PlatformPartOfLabel] != PlatformPartOfValue {
			continue
		}
		exposure := strings.TrimSpace(labels[ExposureLabel])
		if exposure == "" {
			continue
		}
		if exposure != "public" && exposure != "private" {
			return nil, fmt.Errorf("GatewayClass %s has unsupported %s=%q", gc.GetName(), ExposureLabel, exposure)
		}
		entitlement := strings.TrimSpace(labels[EntitlementLabel])
		if entitlement == "" {
			entitlement = "dedicated-" + exposure
		}
		allowed[entitlementLabelKey(entitlement)] = true
	}

	if len(allowed) == 0 {
		return nil, fmt.Errorf("no shared Gateways or GatewayClasses define entitlements")
	}
	return allowed, nil
}
