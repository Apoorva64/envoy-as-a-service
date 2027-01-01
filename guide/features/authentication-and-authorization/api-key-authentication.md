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

Store the credentials in the Secret format expected by Envoy Gateway (`credentials`)
and rotate/revoke keys operationally.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# API key Secret entries map client IDs (keys) to API keys (values); here the client ID is partner-a.
apiVersion: v1
kind: Secret
metadata:
  name: shared-public-api-clients
  namespace: edge-public-system
type: Opaque
stringData:
  partner-a: replace-with-api-key
---
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: shared-public-api-key
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  apiKeyAuth:
    credentialRefs:
      - group: ""
        kind: Secret
        name: shared-public-api-clients
    extractFrom:
      - headers:
          - x-api-key
    forwardClientIDHeader: x-client-id
    sanitize: true
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
