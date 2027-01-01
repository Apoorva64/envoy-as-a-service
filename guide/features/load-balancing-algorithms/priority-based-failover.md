# Priority-based failover

**Category:** [Load balancing algorithms](/guide/features#load-balancing-algorithms)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** Priority endpoints / controller  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Envoy Gateway uses an Envoy cluster per Backend/route target. Weighted routing is available today through HTTPRoute `backendRefs[].weight`; other algorithms and hash policies require a `BackendTrafficPolicy` (platform-admin managed; currently denied in Tenant Namespaces by Kyverno `edge-disable-unreviewed-extensions`).

The catalogue maps **Priority-based failover** to **Priority endpoints / controller** (AWS/ALB equivalent: **Extended**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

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

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
