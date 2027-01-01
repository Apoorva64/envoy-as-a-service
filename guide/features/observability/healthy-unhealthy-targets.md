# Healthy/unhealthy targets

**Category:** [Observability](/guide/features#observability)  
**AWS / ALB equivalent:** ALB  HostCount metrics  
**Platform implementation:** Envoy metrics  
**Status:** **Limited / constrained**

This capability works today but is constrained by the current platform policy, UI or Orphan/scope rules; review the limitations below before relying on it.

## How this maps to this platform

Envoy Gateway and the platform controller expose Prometheus metrics and can emit access/TLS/trace telemetry when the platform configures the telemetry pipeline. The repository includes optional Prometheus rules (`observability/paris/`) for certificate expiry and controller availability; the full Prometheus/Loki/Tempo/Grafana stack is a platform integration, not deployed by the sandbox by default. The Portal Events tab surfaces Kubernetes controller events.

The catalogue maps **Healthy/unhealthy targets** to **Envoy metrics** (AWS/ALB equivalent: **ALB  HostCount metrics**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

```bash
# Current repository observability overlay (requires Prometheus Operator CRDs)
kubectl apply -k observability/paris

# Check controller metrics endpoint if scraped
curl -s http://<controller-pod>:8080/metrics | head
```

`observability/paris/README.md` describes wiring Envoy Gateway metrics, logs and
traces and redacting credentials/cookies in the telemetry pipeline.

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
