# Configurable fail-open/fail-closed

**Category:** [Health checking and resilience](/guide/features#health-checking-and-resilience)  
**AWS / ALB equivalent:** ALB  Fail-open / routing failover  
**Platform implementation:** Panic threshold policy  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

Envoy Gateway exposes active/passive health checks, retries, circuit breakers and timeout controls through `BackendTrafficPolicy`. That policy is currently not allowed in Tenant Namespaces (Kyverno `edge-disable-unreviewed-extensions`); a platform administrator must qualify and apply it. Per-route request timeout 1-60s is available today through HTTPRoute `timeouts.request`.

The catalogue maps **Configurable fail-open/fail-closed** to **Panic threshold policy** (AWS/ALB equivalent: **ALB  Fail-open / routing failover**).

Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# failTrafficOnPanic=false is fail-open (route to all endpoints in panic); set true for fail-closed.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: shared-public-panic-threshold
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  healthCheck:
    panicThreshold: 50
    active:
      type: HTTP
      http:
        path: /healthz
      timeout: 2s
      interval: 5s
      unhealthyThreshold: 3
      healthyThreshold: 2
  loadBalancer:
    type: RoundRobin
    zoneAware:
      preferLocal:
        failTrafficOnPanic: false
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
