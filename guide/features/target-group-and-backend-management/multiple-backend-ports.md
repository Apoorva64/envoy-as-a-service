# Multiple backend ports

**Category:** [Target group and backend management](/guide/features#target-group-and-backend-management)  
**AWS / ALB equivalent:** ALB  Target registration  
**Platform implementation:** Backend endpoints  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

A target group is an Envoy Gateway `Backend` resource. Current Kyverno `edge-backend-origin` requires exactly one static external FQDN endpoint with port, TLS SNI equal to that FQDN, verification enabled and System or one approved local CA ConfigMap trust. Raw IP/socket targets, in-cluster Service references, dynamic resolvers and extra endpoints are denied.

The catalogue maps **Multiple backend ports** to **Backend endpoints** (AWS/ALB equivalent: **ALB  Target registration**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

```yaml
# One port per Backend; use multiple Backend resources and weighted refs for multiple ports.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata:
  name: checkout-origin-alt
  namespace: retail-prod
spec:
  endpoints:
    - fqdn:
        hostname: checkout.origin.example.net
        port: 8443
  tls:
    sni: checkout.origin.example.net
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
