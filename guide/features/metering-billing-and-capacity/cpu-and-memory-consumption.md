# CPU and memory consumption

**Category:** [Metering, billing and capacity management](/guide/features#metering-billing-and-capacity)  
**AWS / ALB equivalent:** Managed service capacity  
**Platform implementation:** Kubernetes metrics  
**Status:** **Limited / constrained**

This capability works today but is constrained by the current platform policy, UI or Orphan/scope rules; review the limitations below before relying on it.

## How this maps to this platform

The repository does not implement billing, chargeback or a metering controller. Envoy and Kubernetes metrics can be wired into Prometheus/OpenCost for usage analysis, but project-level allocation, chargeback/showback, budget alerts and security inspection usage require a platform metering pipeline (roadmap).

The catalogue maps **CPU and memory consumption** to **Kubernetes metrics** (AWS/ALB equivalent: **Managed service capacity**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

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

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
