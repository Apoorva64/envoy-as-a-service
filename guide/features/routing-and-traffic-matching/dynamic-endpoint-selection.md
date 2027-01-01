# Dynamic endpoint selection

**Category:** [Routing and traffic matching](/guide/features#routing-and-traffic-matching)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** Endpoint override  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

HTTP routing is expressed with Gateway API `HTTPRoute`. Current Tenant admission (Kyverno `edge-httproute-rules`) allows one exact hostname and PathPrefix/Exact matches on paths, request timeouts of 1-60s and 1-4 weighted local Backend references. Filters, header/query/method matchers and other route kinds are denied until separately enabled by the platform.

The catalogue maps **Dynamic endpoint selection** to **Endpoint override** (AWS/ALB equivalent: **Extended**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# Platform-admin target: Envoy Gateway supports header-based endpoint override via
# BackendTrafficPolicy. This is not enabled for Tenant self-service.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: shared-public-endpoint-override
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  loadBalancer:
    type: RoundRobin
    endpointOverride:
      extractFrom:
        - header: x-endpoint-override
```

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
