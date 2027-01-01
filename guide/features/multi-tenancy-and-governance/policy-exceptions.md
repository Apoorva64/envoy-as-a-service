# Policy exceptions

**Category:** [Multi-tenancy and governance](/guide/features#multi-tenancy-and-governance)  
**AWS / ALB equivalent:** AWS  Governance exceptions  
**Platform implementation:** PolicyException  
**Status:** **Limited / constrained**

This capability works today but is constrained by the current platform policy, UI or Orphan/scope rules; review the limitations below before relying on it.

## How this maps to this platform

Capsule Tenants, Kubernetes Namespaces, Keycloak/OIDC, Kubernetes RBAC, Gateway API ListenerSets and Kyverno admission implement multi-tenant isolation. Tenant annotations control entitlements/zones; the Namespace initializer creates protected metadata, quotas, default-deny policy and CA copies. Platform-only controls remain read-only/GitOps-administered.

The catalogue maps **Policy exceptions** to **PolicyException** (AWS/ALB equivalent: **AWS  Governance exceptions**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

```yaml
# Tenant owner creates a Namespace through Capsule with only the Tenant label
apiVersion: v1
kind: Namespace
metadata:
  name: retail-prod
  labels:
    capsule.clastix.io/tenant: retail
```

Wait for initialization:
```bash
kubectl wait --for=jsonpath='{.metadata.annotations.edge\.example\.com/metadata-ready}'=true \
  namespace/retail-prod --timeout=2m
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
