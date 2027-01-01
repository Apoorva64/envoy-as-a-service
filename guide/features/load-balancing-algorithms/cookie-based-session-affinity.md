# Cookie-based session affinity

**Category:** [Load balancing algorithms](/guide/features#load-balancing-algorithms)  
**AWS / ALB equivalent:** ALB  Stickiness  
**Platform implementation:** Session persistence  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

Envoy Gateway uses an Envoy cluster per Backend/route target. Weighted routing is available today through HTTPRoute `backendRefs[].weight`; other algorithms and hash policies require a `BackendTrafficPolicy` (platform-admin managed; currently denied in Tenant Namespaces by Kyverno `edge-disable-unreviewed-extensions`).

The catalogue maps **Cookie-based session affinity** to **Session persistence** (AWS/ALB equivalent: **ALB  Stickiness**).

Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.

## Target configuration / design

```yaml
# Available today: weighted Backends in an HTTPRoute
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shared-main
  namespace: retail-prod
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: ListenerSet
      name: portal
      sectionName: retail-prod-portal
  hostnames:
    - portal.example.com
  rules:
    - backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 90
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin-canary
          weight: 10
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
