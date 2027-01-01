# Lambda targets

**Category:** [Target group and backend management](/guide/features#target-group-and-backend-management)  
**AWS / ALB equivalent:** ALB  Lambda target group  
**Platform implementation:** Additional integration  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

A target group is an Envoy Gateway `Backend` resource. Current Kyverno `edge-backend-origin` requires exactly one static external FQDN endpoint with port, TLS SNI equal to that FQDN, verification enabled and System or one approved local CA ConfigMap trust. Raw IP/socket targets, in-cluster Service references, dynamic resolvers and extra endpoints are denied.

The catalogue maps **Lambda targets** to **Additional integration** (AWS/ALB equivalent: **ALB  Lambda target group**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

```yaml
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata:
  name: portal-origin
  namespace: retail-prod
spec:
  endpoints:
    - fqdn:
        hostname: portal.origin.example.net
        port: 443
  tls:
    sni: portal.origin.example.net
    wellKnownCACertificates: System
```

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
