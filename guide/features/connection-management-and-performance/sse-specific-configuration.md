# SSE-specific configuration

**Category:** [Connection management and performance](/guide/features#connection-management-and-performance)  
**AWS / ALB equivalent:** ALB  Streaming / idle timeout  
**Platform implementation:** Route profile  
**Status:** **Limited / constrained**

This capability works today but is constrained by the current platform policy, UI or Orphan/scope rules; review the limitations below before relying on it.

## How this maps to this platform

Envoy Gateway exposes client/backend connection tuning through `ClientTrafficPolicy` and `BackendTrafficPolicy`; HTTPRoute exposes per-request timeouts. Current Tenant policy allows HTTPRoute request timeout (1-60s) and uses Envoy defaults for pooling/streaming, while ClientTrafficPolicy/BackendTrafficPolicy are platform-admin managed and currently denied in Tenant Namespaces by Kyverno.

The catalogue maps **SSE-specific configuration** to **Route profile** (AWS/ALB equivalent: **ALB  Streaming / idle timeout**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

```yaml
# Available today: per-request timeout on HTTPRoute (1-60 seconds)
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
  hostnames: [portal.example.com]
  rules:
    - timeouts:
        request: 15s
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
