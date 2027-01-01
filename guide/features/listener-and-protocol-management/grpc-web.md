# gRPC-Web

**Category:** [Listener and protocol management](/guide/features#listener-and-protocol-management)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** Envoy filter  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Listeners are declared on Gateway API `Gateway` (dedicated or shared) or `ListenerSet` (`shared-public`/`shared-private`). Tenant policy currently enforces one exact-host HTTPS/443 listener per team ListenerSet/Gateway; protocol and listener tuning beyond Gateway API requires Envoy Gateway traffic policies, which are platform-admin managed.

The catalogue maps **gRPC-Web** to **Envoy filter** (AWS/ALB equivalent: **Extended**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# Platform-admin target: Envoy Gateway supports gRPC-Web via ClientTrafficPolicy.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: ClientTrafficPolicy
metadata:
  name: shared-public-grpcweb
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  grpc:
    enableWeb: true
```

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
