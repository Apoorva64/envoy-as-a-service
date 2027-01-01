# API key authentication

**Category:** [Authentication and authorization](/guide/features#authentication-and-authorization)  
**AWS / ALB equivalent:** AWS  API Gateway  
**Platform implementation:** SecurityPolicy  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

There are two distinct authentication layers: (1) the **Portal's own OIDC session** using Keycloak (authorization code + PKCE, server-side refresh, bearer-token mode), documented in `docs/session-service.md`; and (2) **data-plane authentication at the Gateway**, configured with Envoy Gateway `SecurityPolicy` (OIDC, JWT, API key, Basic Auth, external authorization, CORS/CSRF). In this repository, Tenant self-service is not granted `SecurityPolicy`; Kyverno `edge-disable-unreviewed-extensions` denies `securitypolicies` in Tenant Namespaces. Platform administrators own/qualify Gateway authentication policies.

Envoy Gateway `SecurityPolicy.spec.apiKeyAuth`
validates API keys from Kubernetes Secret credential refs; keys can be extracted from
headers, query parameters or cookies, forwarded as a client-ID header and sanitized
from the request. Current Tenant policy denies `SecurityPolicy`; this is platform-admin
managed.

High-level shape:
```yaml
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  apiKeyAuth:
    credentialRefs:
      - name: api-key-credentials
    extractFrom:
      - headers: [x-api-key]
    forwardClientIDHeader: x-client-id
    sanitize: true
```
Store the credentials in the Secret format expected by Envoy Gateway (`credentials`)
and rotate/revoke keys operationally.

## Target configuration / design

```yaml
# Platform-admin managed SecurityPolicy (not a tenant-owned resource today).
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: api-jwt
  namespace: retail-prod
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  jwt:
    providers:
      - name: keycloak
        issuer: https://keycloak.example.com/realms/customers
        audiences: [edge-api]
        remoteJWKS:
          uri: https://keycloak.example.com/realms/customers/protocol/openid-connect/certs
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
