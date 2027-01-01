# Mandatory security policies

**Category:** [Multi-tenancy and governance](/guide/features#multi-tenancy-and-governance)  
**AWS / ALB equivalent:** AWS  Firewall Manager  
**Platform implementation:** Policy controller  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

Capsule Tenants, Kubernetes Namespaces, Keycloak/OIDC, Kubernetes RBAC, Gateway API ListenerSets and Kyverno admission implement multi-tenant isolation. Tenant annotations control entitlements/zones; the Namespace initializer creates protected metadata, quotas, default-deny policy and CA copies. Platform-only controls remain read-only/GitOps-administered.

The catalogue maps **Mandatory security policies** to **Policy controller** (AWS/ALB equivalent: **AWS  Firewall Manager**).

This is available through the team-facing Portal/API and Kubernetes resources described in the linked guides.

## Configuration example

```bash
# Admission is enforced by Kyverno ValidatingPolicies; team workloads/RBAC/unsafe resources are denied.
kubectl get validatingpolicy edge-backend-origin edge-httproute-rules edge-httproute-parent -o custom-columns=NAME:.metadata.name,ACTION:.spec.validationActions
kubectl auth can-i create pods -n retail-prod   # expected: no
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
