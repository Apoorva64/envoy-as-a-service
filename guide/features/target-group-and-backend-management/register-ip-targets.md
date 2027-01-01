# Register IP targets

**Category:** [Target group and backend management](/guide/features#target-group-and-backend-management)  
**AWS / ALB equivalent:** ALB  IP target  
**Platform implementation:** Backend endpoints  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

A target group is an Envoy Gateway `Backend` resource. Current Kyverno `edge-backend-origin` requires exactly one static external FQDN endpoint with port, TLS SNI equal to that FQDN, verification enabled and System or one approved local CA ConfigMap trust. Raw IP/socket targets, in-cluster Service references, dynamic resolvers and extra endpoints are denied.

The catalogue maps **Register IP targets** to **Backend endpoints** (AWS/ALB equivalent: **ALB  IP target**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Target configuration / design

```yaml
# Platform-admin target; raw IP targets are not permitted in Tenant Namespaces.
# Platform-admin target only: Tenant Kyverno policy 15 allows exactly one FQDN
# endpoint and rejects raw IP endpoints in Tenant Namespaces.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata:
  name: legacy-ip-origin
  namespace: edge-public-system
spec:
  endpoints:
    - ip:
        address: 203.0.113.10
        port: 443
  tls:
    sni: legacy.origin.example.net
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
