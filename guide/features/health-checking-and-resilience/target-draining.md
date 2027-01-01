# Target draining

**Category:** [Health checking and resilience](/guide/features#health-checking-and-resilience)  
**AWS / ALB equivalent:** ALB  Deregistration delay  
**Platform implementation:** Endpoint lifecycle controller  
**Status:** **Limited / constrained**

This capability works today but is constrained by the current platform policy, UI or Orphan/scope rules; review the limitations below before relying on it.

## How this maps to this platform

Envoy Gateway exposes active/passive health checks, retries, circuit breakers and timeout controls through `BackendTrafficPolicy`. That policy is currently not allowed in Tenant Namespaces (Kyverno `edge-disable-unreviewed-extensions`); a platform administrator must qualify and apply it. Per-route request timeout 1-60s is available today through HTTPRoute `timeouts.request`.

The catalogue maps **Target draining** to **Endpoint lifecycle controller** (AWS/ALB equivalent: **ALB  Deregistration delay**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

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

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
