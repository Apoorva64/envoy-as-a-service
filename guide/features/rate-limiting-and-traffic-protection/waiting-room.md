# Waiting room

**Category:** [Rate limiting and traffic protection](/guide/features#rate-limiting-and-traffic-protection)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** External admission service  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Envoy Gateway supports local and global rate limits, bandwidth limits and request buffering through `BackendTrafficPolicy` and a distributed rate-limit service (Redis). This repository does not deploy a Redis/global rate-limit service, and `BackendTrafficPolicy` is currently denied in Tenant Namespaces by Kyverno; platform administrators own/qualify these policies.

The catalogue maps **Waiting room** to **External admission service** (AWS/ALB equivalent: **Extended**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

**No applyable manifest exists in this repository for Waiting room.** The target implementation is **External admission service**. No waiting-room/admission queue service is deployed; integrate an external service through ext_authz/ext_proc as a platform change.

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
