# Optional Paris observability overlay

Apply this overlay only where the Prometheus Operator CRDs are installed:

```bash
kubectl apply -k observability/paris
```

The certificate alerts use standard cert-manager metrics and implement the
21-day warning / 7-day page thresholds. The platform controller alert assumes a
ServiceMonitor/job name matching `.*edge-platform-controller.*`; adapt it to
the regional monitoring stack.

In addition to these rules, wire the installed Envoy Gateway metrics pipeline to
track per-project request rates, latency, HTTP errors, active connections,
saturation, config rejects, endpoint health, DNS probes and upstream TLS
failures, with redaction of credentials/cookies and project filtering in the
telemetry service. See `docs/operations.md`.
