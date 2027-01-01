# Per-API-key rate limit

**Category:** [Rate limiting and traffic protection](/guide/features#rate-limiting-and-traffic-protection)  
**AWS / ALB equivalent:** AWS  API Gateway  
**Platform implementation:** RateLimit  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Envoy Gateway supports local and global rate limits, bandwidth limits and request buffering through `BackendTrafficPolicy` and a distributed rate-limit service (Redis). This repository does not deploy a Redis/global rate-limit service, and `BackendTrafficPolicy` is currently denied in Tenant Namespaces by Kyverno; platform administrators own/qualify these policies.

The catalogue maps **Per-API-key rate limit** to **RateLimit** (AWS/ALB equivalent: **AWS  API Gateway**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# Prefer API key auth (which can sanitize the key) plus this per-key selector.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: shared-public-per-api-key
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
                - name: x-api-key
                  type: Distinct
          limit:
            requests: 100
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
