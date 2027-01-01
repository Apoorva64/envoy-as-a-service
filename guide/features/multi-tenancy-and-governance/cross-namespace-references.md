# Cross-namespace references

**Category:** [Multi-tenancy and governance](/guide/features#multi-tenancy-and-governance)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** ReferenceGrant  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

Capsule Tenants, Kubernetes Namespaces, Keycloak/OIDC, Kubernetes RBAC, Gateway API ListenerSets and Kyverno admission implement multi-tenant isolation. Tenant annotations control entitlements/zones; the Namespace initializer creates protected metadata, quotas, default-deny policy and CA copies. Platform-only controls remain read-only/GitOps-administered.

The catalogue maps **Cross-namespace references** to **ReferenceGrant** (AWS/ALB equivalent: **Extended**).

Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.

## Target configuration / design

```yaml
# Platform-admin target only; qualify before enabling cross-namespace references for tenants.
# Platform-admin target ReferenceGrant in the target namespace. Current Kyverno
# policy 17 denies ReferenceGrant in Tenant Namespaces.
apiVersion: gateway.networking.k8s.io/v1
kind: ReferenceGrant
metadata:
  name: allow-retail-backends
  namespace: edge-public-system
spec:
  from:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      namespace: retail-prod
  to:
    - group: gateway.envoyproxy.io
      kind: Backend
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
