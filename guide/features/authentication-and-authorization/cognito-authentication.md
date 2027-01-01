# Cognito authentication

**Category:** [Authentication and authorization](/guide/features#authentication-and-authorization)  
**AWS / ALB equivalent:** ALB  authenticate-cognito  
**Platform implementation:** OIDC provider  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

There are two distinct authentication layers: (1) the **Portal's own OIDC session** using Keycloak (authorization code + PKCE, server-side refresh, bearer-token mode), documented in `docs/session-service.md`; and (2) **data-plane authentication at the Gateway**, configured with Envoy Gateway `SecurityPolicy` (OIDC, JWT, API key, Basic Auth, external authorization, CORS/CSRF). In this repository, Tenant self-service is not granted `SecurityPolicy`; Kyverno `edge-disable-unreviewed-extensions` denies `securitypolicies` in Tenant Namespaces. Platform administrators own/qualify Gateway authentication policies.

Amazon Cognito is an OIDC provider. Use
`SecurityPolicy.spec.oidc` with the Cognito user-pool issuer/domain as `provider.issuer`
and a Cognito app client ID/secret Secret. No Cognito-specific resource is required;
Envoy performs OIDC discovery against the issuer. Platform-admin managed in this
repository because Tenant Namespaces cannot create SecurityPolicy.

Example issuer: `https://cognito-idp.<region>.amazonaws.com/<user-pool-id>`. Configure
the app client callback URL as `https://<route-host>/oauth2/callback` and logout
path as needed.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# Register https://portal.example.com/oauth2/callback on the Cognito app client.
apiVersion: v1
kind: Secret
metadata:
  name: shared-public-cognito-client
  namespace: edge-public-system
type: Opaque
stringData:
  client-id: replace-with-cognito-app-client-id
  client-secret: replace-with-cognito-app-client-secret
---
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: shared-public-cognito
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  oidc:
    provider:
      issuer: https://cognito-idp.eu-west-1.amazonaws.com/eu-west-1_demo
    clientIDRef:
      group: ""
      kind: Secret
      name: shared-public-cognito-client
    clientSecret:
      group: ""
      kind: Secret
      name: shared-public-cognito-client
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
