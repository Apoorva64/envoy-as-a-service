# Graceful proxy shutdown

**Category:** [Health checking and resilience](/guide/features#health-checking-and-resilience)  
**AWS / ALB equivalent:** ALB  Managed lifecycle  
**Platform implementation:** Envoy draining  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

Envoy Gateway exposes active/passive health checks, retries, circuit breakers and timeout controls through `BackendTrafficPolicy`. That policy is currently not allowed in Tenant Namespaces (Kyverno `edge-disable-unreviewed-extensions`); a platform administrator must qualify and apply it. Per-route request timeout 1-60s is available today through HTTPRoute `timeouts.request`.

The catalogue maps **Graceful proxy shutdown** to **Envoy draining** (AWS/ALB equivalent: **ALB  Managed lifecycle**).

This is available through the team-facing Portal/API and Kubernetes resources described in the linked guides.

## Configuration example

```bash
# Deleting a dedicated Gateway triggers Envoy Gateway's proxy shutdown/drain.
# Remove routes/DNS first, then delete the Gateway and confirm removal.
kubectl delete gateway web -n retail-prod --wait=true
kubectl get gateway -n retail-prod
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
