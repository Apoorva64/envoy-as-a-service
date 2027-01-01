# Custom dashboards

**Category:** [Observability](/guide/features#observability)  
**AWS / ALB equivalent:** AWS  CloudWatch  
**Platform implementation:** Grafana  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

Envoy Gateway and the platform controller expose Prometheus metrics and can emit access/TLS/trace telemetry when the platform configures the telemetry pipeline. The repository includes optional Prometheus rules (`observability/paris/`) for certificate expiry and controller availability; the full Prometheus/Loki/Tempo/Grafana stack is a platform integration, not deployed by the sandbox by default. The Portal Events tab surfaces Kubernetes controller events.

The catalogue maps **Custom dashboards** to **Grafana** (AWS/ALB equivalent: **AWS  CloudWatch**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Target configuration / design

**No applyable manifest exists in this repository for Custom dashboards.** The target implementation is **Grafana**. No Grafana instance is deployed for this platform in the sandbox; platform operators can apply the optional Prometheus rules in observability/paris once Prometheus Operator CRDs exist.

```bash
# Optional overlay; requires Prometheus Operator CRDs (not installed in the sandbox).
kubectl get crd prometheusrules.monitoring.coreos.com
kubectl apply -k observability/paris
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
