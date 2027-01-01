# Multiple parallel enrichment calls

**Category:** [Header enrichment and extensibility](/guide/features#header-enrichment-and-extensibility)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** Enrichment processor  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Envoy Gateway provides header modifiers, credential injection, ext_authz/ ext_proc, Lua/WASM and dynamic modules through HTTPRoute filters and EnvoyExtensionPolicy/EnvoyPolicy resources. The current Tenant policy denies HTTPRoute filters and unreviewed Envoy extension/patch/traffic policies, and team RBAC does not grant them; the platform owns and qualifies these extensions before exposing them to tenants.

The catalogue maps **Multiple parallel enrichment calls** to **Enrichment processor** (AWS/ALB equivalent: **Extended**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# Target only: Envoy runs ext_proc filters in order; parallel fan-out needs an external orchestrator.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: EnvoyExtensionPolicy
metadata:
  name: shared-public-multi-extproc
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  extProc:
    - backendRefs:
        - group: ""
          kind: Service
          name: enrichment-a
          port: 9000
      failOpen: false
    - backendRefs:
        - group: ""
          kind: Service
          name: enrichment-b
          port: 9000
      failOpen: false
```

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
