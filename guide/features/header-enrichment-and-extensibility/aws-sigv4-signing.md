# AWS SigV4 signing

**Category:** [Header enrichment and extensibility](/guide/features#header-enrichment-and-extensibility)  
**AWS / ALB equivalent:** AWS  API Gateway service integration  
**Platform implementation:** Envoy signing filter  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Envoy Gateway provides header modifiers, credential injection, ext_authz/ ext_proc, Lua/WASM and dynamic modules through HTTPRoute filters and EnvoyExtensionPolicy/EnvoyPolicy resources. The current Tenant policy denies HTTPRoute filters and unreviewed Envoy extension/patch/traffic policies, and team RBAC does not grant them; the platform owns and qualifies these extensions before exposing them to tenants.

The catalogue maps **AWS SigV4 signing** to **Envoy signing filter** (AWS/ALB equivalent: **AWS  API Gateway service integration**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

```yaml
# Platform-admin target configuration: EnvoyExtensionPolicy is platform-owned;
# current Kyverno edge-disable-unreviewed-extensions denies it in Tenant Namespaces.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: EnvoyExtensionPolicy
metadata:
  name: portal-ext-proc
  namespace: retail-prod
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  extProc:
    - backendRefs:
        - group: ""
          kind: Service
          name: portal-ext-proc
          port: 9000
```

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
