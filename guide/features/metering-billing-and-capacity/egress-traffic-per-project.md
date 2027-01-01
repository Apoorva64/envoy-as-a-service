# Egress traffic per project

**Category:** [Metering, billing and capacity management](/guide/features#metering-billing-and-capacity)  
**AWS / ALB equivalent:** Data transfer metering  
**Platform implementation:** Envoy metrics  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

The repository does not implement billing, chargeback or a metering controller. Envoy and Kubernetes metrics can be wired into Prometheus/OpenCost for usage analysis, but project-level allocation, chargeback/showback, budget alerts and security inspection usage require a platform metering pipeline (roadmap).

The catalogue maps **Egress traffic per project** to **Envoy metrics** (AWS/ALB equivalent: **Data transfer metering**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Target configuration / design

**No applyable manifest exists in this repository for Egress traffic per project.** The target implementation is **Envoy metrics**. No egress metering controller exists. Target Envoy/Cilium flow metrics joined to Tenant/Namespace labels in the platform telemetry layer.

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
