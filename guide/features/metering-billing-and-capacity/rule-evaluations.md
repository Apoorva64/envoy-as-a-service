# Rule evaluations

**Category:** [Metering, billing and capacity management](/guide/features#metering-billing-and-capacity)  
**AWS / ALB equivalent:** LCU dimension  
**Platform implementation:** Estimated/instrumented route evaluation  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

The repository does not implement billing, chargeback or a metering controller. Envoy and Kubernetes metrics can be wired into Prometheus/OpenCost for usage analysis, but project-level allocation, chargeback/showback, budget alerts and security inspection usage require a platform metering pipeline (roadmap).

The catalogue maps **Rule evaluations** to **Estimated/instrumented route evaluation** (AWS/ALB equivalent: **LCU dimension**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

Target metering inputs (not yet assembled into a billing API):
- Envoy Gateway metrics: requests, connections, bytes, errors and latency;
- Kubernetes metrics: CPU, memory, replica capacity;
- Gateway uptime and reserved replica configuration;
- optional OpenCost for cost allocation;
- Prometheus alerting for usage budgets.

Today teams and operators can inspect resource usage and Kubernetes Events in the
Portal; Envoy metrics become available once the platform configures its telemetry
pipeline.

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
