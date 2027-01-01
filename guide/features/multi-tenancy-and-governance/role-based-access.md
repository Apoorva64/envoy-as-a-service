# Role-based access

**Category:** [Multi-tenancy and governance](/guide/features#multi-tenancy-and-governance)  
**AWS / ALB equivalent:** AWS  IAM  
**Platform implementation:** Kubernetes RBAC  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

Capsule Tenants, Kubernetes Namespaces, Keycloak/OIDC, Kubernetes RBAC, Gateway API ListenerSets and Kyverno admission implement multi-tenant isolation. Tenant annotations control entitlements/zones; the Namespace initializer creates protected metadata, quotas, default-deny policy and CA copies. Platform-only controls remain read-only/GitOps-administered.

Kubernetes RBAC maps IdP groups to `edge-editor`,
`dedicated-gateway-editor`, `edge-viewer` and `edge-platform-admin`. Every Portal/API
action runs as the signed-in identity; viewer writes and admin gate denials are
enforced by Kubernetes, not just UI controls.

## Configuration example

```bash
# Verify effective roles in the Namespace (for your own kubeconfig identity).
kubectl auth can-i create listenersets.gateway.networking.k8s.io -n retail-prod  # edge-editor
kubectl auth can-i create backends.gateway.envoyproxy.io -n retail-prod       # edge-editor
kubectl auth can-i create gateways.gateway.networking.k8s.io -n retail-prod   # dedicated-gateway-editor only
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
