# Availability zone evacuation

**Category:** [Health checking and resilience](/guide/features#health-checking-and-resilience)  
**AWS / ALB equivalent:** AWS  ARC Zonal Shift  
**Platform implementation:** Platform controller  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Envoy Gateway exposes active/passive health checks, retries, circuit breakers and timeout controls through `BackendTrafficPolicy`. That policy is currently not allowed in Tenant Namespaces (Kyverno `edge-disable-unreviewed-extensions`); a platform administrator must qualify and apply it. Per-route request timeout 1-60s is available today through HTTPRoute `timeouts.request`.

The catalogue maps **Availability zone evacuation** to **Platform controller** (AWS/ALB equivalent: **AWS  ARC Zonal Shift**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

```yaml
# Platform-admin target configuration (not enabled for Tenant self-service by
# current Kyverno policy). Requires platform review/qualification.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: checkout-health
  namespace: retail-prod
spec:
  targetRefs:
    - group: gateway.envoyproxy.io
      kind: Backend
      name: checkout-origin
  healthCheck:
    active:
      type: HTTP
      http:
        path: /healthz
        expectedStatuses: [200]
      timeout: 2s
      interval: 5s
      unhealthyThreshold: 3
      healthyThreshold: 2
  retry:
    numRetries: 2
    retryOn:
      triggers: [5xx, connect-failure]
```

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
