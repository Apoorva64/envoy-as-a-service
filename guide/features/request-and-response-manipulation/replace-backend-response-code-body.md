# Replace backend response code/body

**Category:** [Request and response manipulation](/guide/features#request-and-response-manipulation)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** ResponseOverride / ext_proc  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

HTTPRoute filters (`RequestRedirect`, `URLRewrite`, `RequestHeaderModifier`, `ResponseHeaderModifier`, `RequestMirror`) and Envoy Gateway policies can perform these transforms. Current Tenant admission explicitly denies HTTPRoute filters/retries/mirroring and unreviewed Envoy policies, and team RBAC does not grant those resources; a platform administrator must enable and qualify them before tenants can use them.

The catalogue maps **Replace backend response code/body** to **ResponseOverride / ext_proc** (AWS/ALB equivalent: **Extended**).

Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: shared-public-response-replace
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  responseOverride:
    - match:
        statusCodes:
          - type: Value
            value: 404
      response:
        statusCode: 200
        contentType: application/json
        body:
          type: Inline
          inline: '{"message":"not found","source":"gateway"}'
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
