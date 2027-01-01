# Synthetic availability checks

**Category:** [Observability](/guide/features#observability)  
**AWS / ALB equivalent:** AWS  CloudWatch Synthetics  
**Platform implementation:** Blackbox Exporter / k6  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

Envoy Gateway and the platform controller expose Prometheus metrics and can emit access/TLS/trace telemetry when the platform configures the telemetry pipeline. The repository includes optional Prometheus rules (`observability/paris/`) for certificate expiry and controller availability; the full Prometheus/Loki/Tempo/Grafana stack is a platform integration, not deployed by the sandbox by default. The Portal Events tab surfaces Kubernetes controller events.

The catalogue maps **Synthetic availability checks** to **Blackbox Exporter / k6** (AWS/ALB equivalent: **AWS  CloudWatch Synthetics**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

```bash
# Current repository observability overlay (requires Prometheus Operator CRDs)
kubectl apply -k observability/paris

# Check controller metrics endpoint if scraped
curl -s http://<controller-pod>:8080/metrics | head
```

`observability/paris/README.md` describes wiring Envoy Gateway metrics, logs and
traces and redacting credentials/cookies in the telemetry pipeline.

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
