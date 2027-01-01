# External HTTP authorization

**Category:** [Authentication and authorization](/guide/features#authentication-and-authorization)  
**AWS / ALB equivalent:** AWS  Lambda authorizer  
**Platform implementation:** ext_authz  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

There are two distinct authentication layers: (1) the **Portal's own OIDC session** using Keycloak (authorization code + PKCE, server-side refresh, bearer-token mode), documented in `docs/session-service.md`; and (2) **data-plane authentication at the Gateway**, configured with Envoy Gateway `SecurityPolicy` (OIDC, JWT, API key, Basic Auth, external authorization, CORS/CSRF). In this repository, Tenant self-service is not granted `SecurityPolicy`; Kyverno `edge-disable-unreviewed-extensions` denies `securitypolicies` in Tenant Namespaces. Platform administrators own/qualify Gateway authentication policies.

Envoy Gateway `SecurityPolicy.spec.extAuth.http`
calls an external HTTP authorization service for each request. Configure the
authorization service backendRef/port and optional headers/body/timeout; `failOpen`
controls behavior when the service is unavailable (default fail-closed). Current
Tenant policy denies `SecurityPolicy`; platform-admin managed and requires deploying/
operating the authorizer.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# Requires an external HTTP authorization Service in edge-public-system.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: shared-public-extauth-http
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  extAuth:
    http:
      backendRef:
        group: ""
        kind: Service
        name: external-authz
        port: 8080
      path: /auth
    timeout: 2s
    failOpen: false
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
