# Connection pooling

**Category:** [Connection management and performance](/guide/features#connection-management-and-performance)  
**AWS / ALB equivalent:** ALB  Managed connections  
**Platform implementation:** Envoy  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

Envoy Gateway exposes client/backend connection tuning through `ClientTrafficPolicy` and `BackendTrafficPolicy`; HTTPRoute exposes per-request timeouts. Current Tenant policy allows HTTPRoute request timeout (1-60s) and uses Envoy defaults for pooling/streaming, while ClientTrafficPolicy/BackendTrafficPolicy are platform-admin managed and currently denied in Tenant Namespaces by Kyverno.

The catalogue maps **Connection pooling** to **Envoy** (AWS/ALB equivalent: **ALB  Managed connections**).

This is available through the team-facing Portal/API and Kubernetes resources described in the linked guides.

## Target configuration / design

```bash
# Read-only inspection is for platform operators; Tenant users rely on default pooling.
# No Tenant manifest is required: Envoy pools upstream connections by default.
# Platform-admin inspection of the shared proxy pods:
kubectl get pods -n edge-public-system -l gateway.envoyproxy.io/owning-gateway-name=shared-public
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
