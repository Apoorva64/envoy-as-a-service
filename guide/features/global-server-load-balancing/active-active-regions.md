# Active-active regions

**Category:** [Global server load balancing (GSLB)](/guide/features#global-server-load-balancing)  
**AWS / ALB equivalent:** AWS  Route 53 / Global Accelerator  
**Platform implementation:** DNS / anycast  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Global server load balancing (multi-region DNS/anycast/failover) is a target platform architecture capability. The current repository implements one regional cluster with API/HTTPRoute/Gateway behavior; there is no GSLB controller, global probe service or multi-cluster DNS orchestration yet.

The catalogue maps **Active-active regions** to **DNS / anycast** (AWS/ALB equivalent: **AWS  Route 53 / Global Accelerator**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

**No applyable manifest exists in this repository for Active-active regions.** The target implementation is **GSLB controller**. DNS/anycast layer distributing traffic across regional Envoy Gateway deployments; no multi-region controller is deployed. Today teams point DNS at their regional Gateway `status.addresses`; see **Custom domain**.

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
