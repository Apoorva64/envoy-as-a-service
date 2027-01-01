# Security configuration locking

**Category:** [Multi-tenancy and governance](/guide/features#multi-tenancy-and-governance)  
**AWS / ALB equivalent:** AWS  IAM / SCP  
**Platform implementation:** RBAC and admission  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

Capsule Tenants, Kubernetes Namespaces, Keycloak/OIDC, Kubernetes RBAC, Gateway API ListenerSets and Kyverno admission implement multi-tenant isolation. Tenant annotations control entitlements/zones; the Namespace initializer creates protected metadata, quotas, default-deny policy and CA copies. Platform-only controls remain read-only/GitOps-administered.

The catalogue maps **Security configuration locking** to **RBAC and admission** (AWS/ALB equivalent: **AWS  IAM / SCP**).

This is available through the team-facing Portal/API and Kubernetes resources described in the linked guides.

## Configuration example

```bash
# Run as the Tenant identity; the dry-run deletion should be denied.
# Protected metadata and baselines are read-only to Tenant users; writes are denied by RBAC/Kyverno.
kubectl auth can-i patch namespace retail-prod
kubectl delete ciliumnetworkpolicy edge-default-deny-egress -n retail-prod --dry-run=server
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
