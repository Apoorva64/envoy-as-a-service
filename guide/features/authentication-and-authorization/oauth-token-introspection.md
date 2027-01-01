# OAuth token introspection

**Category:** [Authentication and authorization](/guide/features#authentication-and-authorization)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** External authorization  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

There are two distinct authentication layers: (1) the **Portal's own OIDC session** using Keycloak (authorization code + PKCE, server-side refresh, bearer-token mode), documented in `docs/session-service.md`; and (2) **data-plane authentication at the Gateway**, configured with Envoy Gateway `SecurityPolicy` (OIDC, JWT, API key, Basic Auth, external authorization, CORS/CSRF). In this repository, Tenant self-service is not granted `SecurityPolicy`; Kyverno `edge-disable-unreviewed-extensions` denies `securitypolicies` in Tenant Namespaces. Platform administrators own/qualify Gateway authentication policies.

The catalogue maps **OAuth token introspection** to **External authorization** (AWS/ALB equivalent: **Extended**).

Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# The external service performs RFC 7662 introspection with the caller's bearer token.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: shared-public-introspection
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
        name: token-introspector
        port: 8080
      path: /oauth2/introspect
    headersToExtAuth:
      - authorization
    timeout: 3s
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
