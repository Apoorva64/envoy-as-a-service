# Backend protocol selection

**Category:** [Target group and backend management](/guide/features#target-group-and-backend-management)  
**AWS / ALB equivalent:** ALB  Target protocol  
**Platform implementation:** Backend configuration  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

A target group is an Envoy Gateway `Backend` resource. Current Kyverno `edge-backend-origin` requires exactly one static external FQDN endpoint with port, TLS SNI equal to that FQDN, verification enabled and System or one approved local CA ConfigMap trust. Raw IP/socket targets, in-cluster Service references, dynamic resolvers and extra endpoints are denied.

The catalogue maps **Backend protocol selection** to **Backend configuration** (AWS/ALB equivalent: **ALB  Target protocol**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Target configuration / design

```yaml
# Platform-admin target; Tenant policy allows only type/endpoints/tls fields.
# Platform-admin target: appProtocols is not in the Tenant Backend allowlist (Kyverno 15).
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata:
  name: ws-origin
  namespace: edge-public-system
spec:
  endpoints:
    - fqdn:
        hostname: ws.origin.example.net
        port: 443
  appProtocols:
    - gateway.envoyproxy.io/wss
  tls:
    sni: ws.origin.example.net
    wellKnownCACertificates: System
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
