# DNS-based discovery

**Category:** [Target group and backend management](/guide/features#target-group-and-backend-management)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** Envoy DNS clusters  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

A target group is an Envoy Gateway `Backend` resource. Current Kyverno `edge-backend-origin` requires exactly one static external FQDN endpoint with port, TLS SNI equal to that FQDN, verification enabled and System or one approved local CA ConfigMap trust. Raw IP/socket targets, in-cluster Service references, dynamic resolvers and extra endpoints are denied.

The catalogue maps **DNS-based discovery** to **Envoy DNS clusters** (AWS/ALB equivalent: **Extended**).

This is available through the team-facing Portal/API and Kubernetes resources described in the linked guides.

## Configuration example

```yaml
# Envoy resolves the FQDN via cluster DNS; Backend policy allows one static FQDN endpoint (no DynamicResolver).
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata:
  name: dns-origin
  namespace: retail-prod
spec:
  endpoints:
    - fqdn:
        hostname: dynamic.origin.example.net
        port: 443
  tls:
    sni: dynamic.origin.example.net
    wellKnownCACertificates: System
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
