# Target draining

**Category:** [Health checking and resilience](/guide/features#health-checking-and-resilience)  
**AWS / ALB equivalent:** ALB  Deregistration delay  
**Platform implementation:** Endpoint lifecycle controller  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

Envoy Gateway exposes active/passive health checks, retries, circuit breakers and timeout controls through `BackendTrafficPolicy`. That policy is currently not allowed in Tenant Namespaces (Kyverno `edge-disable-unreviewed-extensions`); a platform administrator must qualify and apply it. Per-route request timeout 1-60s is available today through HTTPRoute `timeouts.request`.

The catalogue maps **Target draining** to **Endpoint lifecycle controller** (AWS/ALB equivalent: **ALB  Deregistration delay**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Target configuration / design

```yaml
# Platform-admin target configuration; the shipped profiles keep Envoy defaults.
# Platform-admin target in envoy-gateway-system: tune Envoy proxy drain timing.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: EnvoyProxy
metadata:
  name: public-profile
  namespace: envoy-gateway-system
spec:
  shutdown:
    drainTimeout: 30s
    minDrainDuration: 5s
    healthCheckFailureDelay: 3s
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
