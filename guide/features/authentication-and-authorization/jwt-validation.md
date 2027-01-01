# JWT validation

**Category:** [Authentication and authorization](/guide/features#authentication-and-authorization)  
**AWS / ALB equivalent:** ALB  JWT verification  
**Platform implementation:** SecurityPolicy  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

There are two distinct authentication layers: (1) the **Portal's own OIDC session** using Keycloak (authorization code + PKCE, server-side refresh, bearer-token mode), documented in `docs/session-service.md`; and (2) **data-plane authentication at the Gateway**, configured with Envoy Gateway `SecurityPolicy` (OIDC, JWT, API key, Basic Auth, external authorization, CORS/CSRF). In this repository, Tenant self-service is not granted `SecurityPolicy`; Kyverno `edge-disable-unreviewed-extensions` denies `securitypolicies` in Tenant Namespaces. Platform administrators own/qualify Gateway authentication policies.

### Gateway JWT verification

Envoy Gateway can validate bearer JWTs on a route with `SecurityPolicy.spec.jwt`.
The provider checks the token issuer (when configured), audience (when configured)
and fetches/caches the JWKS. This is a data-plane check independent of the Portal's
own OIDC login session.

**Current enablement:** `SecurityPolicy` is denied in Tenant Namespaces by Kyverno
and is not in the `edge-editor` RBAC; platform administrators own and qualify this
policy in the current repository.

Clients send `Authorization: Bearer <token>`. By default a missing/invalid token is
rejected; `jwt.optional: true` allows missing tokens (invalid ones still fail), and
`claimToHeaders` forwards validated claims as request headers. Combine with
`authorization` rules for role/scope checks. Inspect `SecurityPolicy`/route status
and the Portal **Events** tab for `JWT`/configuration errors.

For local Portal/API bearer tokens, see [CLI and API automation](/guide/api-automation);
those tokens authenticate the Portal API, not the data-plane JWT filter unless the
same issuer/audience is configured in the Gateway SecurityPolicy.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: shared-public-jwt
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  jwt:
    providers:
      - name: keycloak
        issuer: https://keycloak.example.com/realms/customers
        remoteJWKS:
          uri: https://keycloak.example.com/realms/customers/protocol/openid-connect/certs
        audiences:
          - edge-api
        claimToHeaders:
          - header: x-auth-user
            claim: preferred_username
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
