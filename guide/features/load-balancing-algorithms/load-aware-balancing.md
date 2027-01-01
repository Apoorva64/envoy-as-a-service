# Load-aware balancing

**Category:** [Load balancing algorithms](/guide/features#load-balancing-algorithms)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** ORCA / custom integration  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Envoy Gateway uses an Envoy cluster per Backend/route target. Weighted routing is available today through HTTPRoute `backendRefs[].weight`; other algorithms and hash policies require a `BackendTrafficPolicy` (platform-admin managed; currently denied in Tenant Namespaces by Kyverno `edge-disable-unreviewed-extensions`).

The catalogue maps **Load-aware balancing** to **ORCA / custom integration** (AWS/ALB equivalent: **Extended**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# Requires backends that emit ORCA load metrics.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: shared-public-load-aware
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  loadBalancer:
    type: BackendUtilization
    backendUtilization:
      blackoutPeriod: 10s
```

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
