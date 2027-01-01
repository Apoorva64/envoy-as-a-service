# OIDC authentication

**Category:** [Authentication and authorization](/guide/features#authentication-and-authorization)  
**AWS / ALB equivalent:** ALB  authenticate-oidc  
**Platform implementation:** SecurityPolicy  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

There are two distinct authentication layers: (1) the **Portal's own OIDC session** using Keycloak (authorization code + PKCE, server-side refresh, bearer-token mode), documented in `docs/session-service.md`; and (2) **data-plane authentication at the Gateway**, configured with Envoy Gateway `SecurityPolicy` (OIDC, JWT, API key, Basic Auth, external authorization, CORS/CSRF). In this repository, Tenant self-service is not granted `SecurityPolicy`; Kyverno `edge-disable-unreviewed-extensions` denies `securitypolicies` in Tenant Namespaces. Platform administrators own/qualify Gateway authentication policies.

### OIDC in the Portal vs OIDC at the Gateway

Do not confuse the two authentication layers:

- **Portal/Admin OIDC** is the browser session handled by `edge-session-service`
  against Keycloak (authorization code + PKCE, state/nonce, HttpOnly session cookie,
  server-side refresh token, CSRF-protected mutations, optional bearer token). The
  reference is `docs/session-service.md`; see also
  [CLI and API automation](/guide/api-automation). No gateway OIDC resource is
  required for team members to sign in to the Portal.
- **Gateway OIDC authentication** protects an application route with Envoy Gateway
  `SecurityPolicy.spec.oidc`. Envoy performs the OIDC login flow and forwards the
  authenticated identity. This policy is platform-admin managed in the current
  repository: Kyverno `edge-disable-unreviewed-extensions` denies `securitypolicies`
  in Tenant Namespaces and `edge-editor` RBAC does not grant them.

### Platform-admin configuration example

The OIDC client Secret contains `client-id` and `client-secret` (the keys Envoy
Gateway expects).

Before this works for a tenant route, a platform administrator must qualify the
SecurityPolicy, allow the required policy/RBAC path (or apply it as platform
configuration), add OIDC callbacks/logout URIs at the provider and ensure the
route's hostname matches `redirectURL`. Events/status on the HTTPRoute and
SecurityPolicy are the first place to look when configuration fails.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# Platform OIDC session auth (Portal Keycloak sign-in) is separate from this Gateway OIDC policy.
apiVersion: v1
kind: Secret
metadata:
  name: shared-public-oidc-client
  namespace: edge-public-system
type: Opaque
stringData:
  client-id: edge-portal
  client-secret: replace-me
---
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: shared-public-oidc
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  oidc:
    provider:
      issuer: https://keycloak.example.com/realms/customers
    clientIDRef:
      group: ""
      kind: Secret
      name: shared-public-oidc-client
    clientSecret:
      group: ""
      kind: Secret
      name: shared-public-oidc-client
    redirectURL: https://portal.example.com/oauth2/callback
    logoutPath: /logout
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
