# Regional health checks

**Category:** [Global server load balancing (GSLB)](/guide/features#global-server-load-balancing)  
**AWS / ALB equivalent:** AWS  Route 53 health checks  
**Platform implementation:** Global probe service  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Global server load balancing (multi-region DNS/anycast/failover) is a target platform architecture capability. The current repository implements one regional cluster with API/HTTPRoute/Gateway behavior; there is no GSLB controller, global probe service or multi-cluster DNS orchestration yet.

The catalogue maps **Regional health checks** to **Global probe service** (AWS/ALB equivalent: **AWS  Route 53 health checks**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

**No applyable manifest exists in this repository for Regional health checks.** The target implementation is **GSLB controller**. Global probe service checking regional Gateway endpoints and updating DNS; no synthetic probe service is deployed. Today teams point DNS at their regional Gateway `status.addresses`; see **Custom domain**.

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
