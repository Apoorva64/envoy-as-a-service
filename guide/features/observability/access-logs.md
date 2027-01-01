# Access logs

**Category:** [Observability](/guide/features#observability)  
**AWS / ALB equivalent:** ALB  S3 access logs  
**Platform implementation:** Loki  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

Envoy Gateway and the platform controller expose Prometheus metrics and can emit access/TLS/trace telemetry when the platform configures the telemetry pipeline. The repository includes optional Prometheus rules (`observability/paris/`) for certificate expiry and controller availability; the full Prometheus/Loki/Tempo/Grafana stack is a platform integration, not deployed by the sandbox by default. The Portal Events tab surfaces Kubernetes controller events.

Envoy Gateway can emit access logs when configured through
EnvoyProxy telemetry to a sink (for example an access log service or sidecar); Loki
is the target log store in the platform architecture. The sandbox does not deploy
Loki by default and Tenant teams do not configure EnvoyProxy telemetry. The Portal
**Events** tab shows Kubernetes controller Events, not HTTP access logs.

## Target configuration / design

**No applyable manifest exists in this repository for Access logs.** The target implementation is **Loki**. No Loki/Envoy access-log sink is deployed. The target is an EnvoyProxy telemetry accessLog sink forwarding to Loki with credentials/cookies redacted; the Portal Events tab shows Kubernetes Events, not HTTP access logs.

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
