# Listener quotas

**Category:** [Multi-tenancy and governance](/guide/features#multi-tenancy-and-governance)  
**AWS / ALB equivalent:** AWS  Service Quotas  
**Platform implementation:** Kyverno  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

Capsule Tenants, Kubernetes Namespaces, Keycloak/OIDC, Kubernetes RBAC, Gateway API ListenerSets and Kyverno admission implement multi-tenant isolation. Tenant annotations control entitlements/zones; the Namespace initializer creates protected metadata, quotas, default-deny policy and CA copies. Platform-only controls remain read-only/GitOps-administered.

The catalogue maps **Listener quotas** to **Kyverno** (AWS/ALB equivalent: **AWS  Service Quotas**).

This is available through the team-facing Portal/API and Kubernetes resources described in the linked guides.

## Configuration example

```bash
kubectl get resourcequota edge-objects -n retail-prod -o yaml
```

Initializer sets `count/listenersets.gateway.networking.k8s.io` to 10 when a shared entitlement is present (0 otherwise).

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
