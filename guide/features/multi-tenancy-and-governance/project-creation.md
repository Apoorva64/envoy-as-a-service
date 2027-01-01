# Project creation

**Category:** [Multi-tenancy and governance](/guide/features#multi-tenancy-and-governance)  
**AWS / ALB equivalent:** AWS  AWS accounts  
**Platform implementation:** Capsule Tenant  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

Capsule Tenants, Kubernetes Namespaces, Keycloak/OIDC, Kubernetes RBAC, Gateway API ListenerSets and Kyverno admission implement multi-tenant isolation. Tenant annotations control entitlements/zones; the Namespace initializer creates protected metadata, quotas, default-deny policy and CA copies. Platform-only controls remain read-only/GitOps-administered.

A project is a Capsule `Tenant`; an administrator
creates it in `/admin` (Tenants → New Tenant) or via the admin API. Tenant annotations
carry entitlements and allowed DNS zones; owners create Namespaces through Capsule.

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

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
