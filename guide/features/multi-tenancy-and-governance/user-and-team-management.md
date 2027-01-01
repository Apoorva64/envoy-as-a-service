# User and team management

**Category:** [Multi-tenancy and governance](/guide/features#multi-tenancy-and-governance)  
**AWS / ALB equivalent:** AWS  IAM / Identity Center  
**Platform implementation:** Keycloak  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

Capsule Tenants, Kubernetes Namespaces, Keycloak/OIDC, Kubernetes RBAC, Gateway API ListenerSets and Kyverno admission implement multi-tenant isolation. Tenant annotations control entitlements/zones; the Namespace initializer creates protected metadata, quotas, default-deny policy and CA copies. Platform-only controls remain read-only/GitOps-administered.

The catalogue maps **User and team management** to **Keycloak** (AWS/ALB equivalent: **AWS  IAM / Identity Center**).

This is available through the team-facing Portal/API and Kubernetes resources described in the linked guides.

## Target configuration / design

```bash
# Tenant users cannot read cluster-scoped Tenant objects.
# Platform-admin read of Tenant owner roles; teams read their groups in the Portal.
kubectl get tenant retail -o jsonpath='{range .spec.owners[*]}{.name}{" -> "}{.clusterRoles}{"\n"}{end}'
# Update owners/additionalRoleBindings through /admin, the admin API or reviewed GitOps.
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
