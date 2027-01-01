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

## Target configuration / design

```yaml
# Platform-admin Tenant manifest (also creatable through /admin or the admin API).
apiVersion: capsule.clastix.io/v1beta2
kind: Tenant
metadata:
  name: sandbox-demo
  labels:
    edge.example.com/region: paris
  annotations:
    edge.example.com/entitlements: "shared-public,dedicated-public"
    edge.example.com/classes: "edge-public"
    edge.example.com/zones: "example.com"
    edge.example.com/features: "shared-public,dedicated-public,weighted-backends,request-timeouts"
spec:
  namespaceOptions:
    quota: 5
  permissions:
    allowOwnerPromotion: false
  owners:
    - kind: Group
      name: oidc:sandbox-portal-editors
      clusterRoles:
        - edge-editor
    - kind: Group
      name: oidc:sandbox-dedicated-editors
      clusterRoles:
        - dedicated-gateway-editor
  additionalRoleBindings:
    - clusterRoleName: edge-viewer
      subjects:
        - kind: Group
          name: oidc:sandbox-portal-viewers
          apiGroup: rbac.authorization.k8s.io
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
