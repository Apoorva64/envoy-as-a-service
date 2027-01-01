# Request body transformation

**Category:** [Request and response manipulation](/guide/features#request-and-response-manipulation)  
**AWS / ALB equivalent:** AWS  API Gateway  
**Platform implementation:** ext_proc / WASM  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

HTTPRoute filters (`RequestRedirect`, `URLRewrite`, `RequestHeaderModifier`, `ResponseHeaderModifier`, `RequestMirror`) and Envoy Gateway policies can perform these transforms. Current Tenant admission explicitly denies HTTPRoute filters/retries/mirroring and unreviewed Envoy policies, and team RBAC does not grant those resources; a platform administrator must enable and qualify them before tenants can use them.

The catalogue maps **Request body transformation** to **ext_proc / WASM** (AWS/ALB equivalent: **AWS  API Gateway**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

**No applyable manifest exists in this repository for Request body transformation.** The target implementation is **ext_proc / WASM**. No ext_proc or WASM body-transforming service is deployed; Envoy Gateway can attach one through EnvoyExtensionPolicy after platform qualification.

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
