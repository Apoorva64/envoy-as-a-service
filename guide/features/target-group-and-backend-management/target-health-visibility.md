# Target health visibility

**Category:** [Target group and backend management](/guide/features#target-group-and-backend-management)  
**AWS / ALB equivalent:** ALB  DescribeTargetHealth  
**Platform implementation:** Envoy health metrics  
**Status:** **Limited / constrained**

This capability works today but is constrained by the current platform policy, UI or Orphan/scope rules; review the limitations below before relying on it.

## How this maps to this platform

A target group is an Envoy Gateway `Backend` resource. Current Kyverno `edge-backend-origin` requires exactly one static external FQDN endpoint with port, TLS SNI equal to that FQDN, verification enabled and System or one approved local CA ConfigMap trust. Raw IP/socket targets, in-cluster Service references, dynamic resolvers and extra endpoints are denied.

The catalogue maps **Target health visibility** to **Envoy health metrics** (AWS/ALB equivalent: **ALB  DescribeTargetHealth**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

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

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
