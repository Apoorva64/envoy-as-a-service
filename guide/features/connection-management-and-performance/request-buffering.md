# Request buffering

**Category:** [Connection management and performance](/guide/features#connection-management-and-performance)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** BackendTrafficPolicy  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

Envoy Gateway exposes client/backend connection tuning through `ClientTrafficPolicy` and `BackendTrafficPolicy`; HTTPRoute exposes per-request timeouts. Current Tenant policy allows HTTPRoute request timeout (1-60s) and uses Envoy defaults for pooling/streaming, while ClientTrafficPolicy/BackendTrafficPolicy are platform-admin managed and currently denied in Tenant Namespaces by Kyverno.

The catalogue maps **Request buffering** to **BackendTrafficPolicy** (AWS/ALB equivalent: **Extended**).

Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# BufferAndLimit disables protocol upgrades/streaming on the targeted route.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: shared-public-request-buffer
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  requestBuffer:
    limit: 10Mi
    mode: BufferAndLimit
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
