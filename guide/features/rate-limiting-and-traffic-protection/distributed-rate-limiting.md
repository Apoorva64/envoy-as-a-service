# Distributed rate limiting

**Category:** [Rate limiting and traffic protection](/guide/features#rate-limiting-and-traffic-protection)  
**AWS / ALB equivalent:** AWS  Managed throttling  
**Platform implementation:** Redis + rate limit service  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Envoy Gateway supports local and global rate limits, bandwidth limits and request buffering through `BackendTrafficPolicy` and a distributed rate-limit service (Redis). This repository does not deploy a Redis/global rate-limit service, and `BackendTrafficPolicy` is currently denied in Tenant Namespaces by Kyverno; platform administrators own/qualify these policies.

The catalogue maps **Distributed rate limiting** to **Redis + rate limit service** (AWS/ALB equivalent: **AWS  Managed throttling**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

```yaml
# Platform-admin target configuration (not enabled for Tenant self-service by
# current Kyverno policy). Local rate limit example using Envoy Gateway.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: portal-rate-limit
  namespace: retail-prod
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  rateLimit:
    local:
      rules:
        - limit:
            requests: 100
            unit: Second
```

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
