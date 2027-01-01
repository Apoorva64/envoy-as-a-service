# Cost allocation

**Category:** [Metering, billing and capacity management](/guide/features#metering-billing-and-capacity)  
**AWS / ALB equivalent:** AWS Cost Explorer  
**Platform implementation:** OpenCost  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

The repository does not implement billing, chargeback or a metering controller. Envoy and Kubernetes metrics can be wired into Prometheus/OpenCost for usage analysis, but project-level allocation, chargeback/showback, budget alerts and security inspection usage require a platform metering pipeline (roadmap).

The catalogue maps **Cost allocation** to **OpenCost** (AWS/ALB equivalent: **AWS Cost Explorer**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

**No applyable manifest exists in this repository for Cost allocation.** The target implementation is **OpenCost**. No OpenCost/cost-allocation controller is deployed.

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
