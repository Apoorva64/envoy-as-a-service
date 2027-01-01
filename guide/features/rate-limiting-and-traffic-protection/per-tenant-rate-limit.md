# Per-tenant rate limit

**Category:** [Rate limiting and traffic protection](/guide/features#rate-limiting-and-traffic-protection)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** Shared rate limit service  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Envoy Gateway supports local and global rate limits, bandwidth limits and request buffering through `BackendTrafficPolicy` and a distributed rate-limit service (Redis). This repository does not deploy a Redis/global rate-limit service, and `BackendTrafficPolicy` is currently denied in Tenant Namespaces by Kyverno; platform administrators own/qualify these policies.

The catalogue maps **Per-tenant rate limit** to **Shared rate limit service** (AWS/ALB equivalent: **Extended**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# Local buckets only; distributed per-tenant counters require Redis/global rate limiting.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: shared-public-per-tenant
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  rateLimit:
    local:
      rules:
        - clientSelectors:
            - headers:
                - name: x-tenant-id
                  type: Distinct
          limit:
            requests: 1000
            unit: Minute
```

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
