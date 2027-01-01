# Request trace ID

**Category:** [Observability](/guide/features#observability)  
**AWS / ALB equivalent:** ALB  X-Amzn-Trace-Id  
**Platform implementation:** W3C Trace Context  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

Envoy Gateway and the platform controller expose Prometheus metrics and can emit access/TLS/trace telemetry when the platform configures the telemetry pipeline. The repository includes optional Prometheus rules (`observability/paris/`) for certificate expiry and controller availability; the full Prometheus/Loki/Tempo/Grafana stack is a platform integration, not deployed by the sandbox by default. The Portal Events tab surfaces Kubernetes controller events.

The catalogue maps **Request trace ID** to **W3C Trace Context** (AWS/ALB equivalent: **ALB  X-Amzn-Trace-Id**).

Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.

## Target configuration / design

**No applyable manifest exists in this repository for Request trace ID.** The target implementation is **W3C Trace Context**. Envoy generates/propagates X-Request-ID by default (ClientTrafficPolicy RequestID defaults to Generate); distributed trace export is not configured. Inspect the response header with `curl -sSI https://portal.example.com/` once you can resolve the Gateway.

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
