# Backend destination allowlists

**Category:** [Multi-tenancy and governance](/guide/features#multi-tenancy-and-governance)  
**AWS / ALB equivalent:** AWS  Security groups  
**Platform implementation:** Admission + egress policy  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

Capsule Tenants, Kubernetes Namespaces, Keycloak/OIDC, Kubernetes RBAC, Gateway API ListenerSets and Kyverno admission implement multi-tenant isolation. Tenant annotations control entitlements/zones; the Namespace initializer creates protected metadata, quotas, default-deny policy and CA copies. Platform-only controls remain read-only/GitOps-administered.

The catalogue maps **Backend destination allowlists** to **Admission + egress policy** (AWS/ALB equivalent: **AWS  Security groups**).

This is available through the team-facing Portal/API and Kubernetes resources described in the linked guides.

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

Kyverno admits only static FQDN Backends; actual reachability is restricted by administrator shared-pool egress policy/firewall or team CNP for a dedicated Gateway.

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
