# Regional traffic evacuation

**Category:** [Global server load balancing (GSLB)](/guide/features#global-server-load-balancing)  
**AWS / ALB equivalent:** AWS  ARC  
**Platform implementation:** Platform controller  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Global server load balancing (multi-region DNS/anycast/failover) is a target platform architecture capability. The current repository implements one regional cluster with API/HTTPRoute/Gateway behavior; there is no GSLB controller, global probe service or multi-cluster DNS orchestration yet.

The catalogue maps **Regional traffic evacuation** to **Platform controller** (AWS/ALB equivalent: **AWS  ARC**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

**No applyable manifest exists in this repository for Regional traffic evacuation.** The target implementation is **GSLB controller**. Platform controller shifting traffic and capacity out of a region; not implemented. Today teams point DNS at their regional Gateway `status.addresses`; see **Custom domain**.

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
