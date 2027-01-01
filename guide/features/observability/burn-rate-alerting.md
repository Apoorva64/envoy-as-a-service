# Burn-rate alerting

**Category:** [Observability](/guide/features#observability)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** Prometheus  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Envoy Gateway and the platform controller expose Prometheus metrics and can emit access/TLS/trace telemetry when the platform configures the telemetry pipeline. The repository includes optional Prometheus rules (`observability/paris/`) for certificate expiry and controller availability; the full Prometheus/Loki/Tempo/Grafana stack is a platform integration, not deployed by the sandbox by default. The Portal Events tab surfaces Kubernetes controller events.

The catalogue maps **Burn-rate alerting** to **Prometheus** (AWS/ALB equivalent: **Extended**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

**No applyable manifest exists in this repository for Burn-rate alerting.** The target implementation is **Prometheus**. No Prometheus alerting stack is deployed; optional observability/paris rules cover certificate/control-plane alerts only.

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
