# Cookie-based routing

**Category:** [Routing and traffic matching](/guide/features#routing-and-traffic-matching)  
**AWS / ALB equivalent:** ALB  Header condition  
**Platform implementation:** HTTPRoute / cookie filter  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

HTTP routing is expressed with Gateway API `HTTPRoute`. Current Tenant admission (Kyverno `edge-httproute-rules`) allows one exact hostname and PathPrefix/Exact matches on paths, request timeouts of 1-60s and 1-4 weighted local Backend references. Filters, header/query/method matchers and other route kinds are denied until separately enabled by the platform.

The catalogue maps **Cookie-based routing** to **HTTPRoute / cookie filter** (AWS/ALB equivalent: **ALB  Header condition**).

Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.

## Target configuration / design

```yaml
# Platform-admin target configuration. Current Kyverno policy
# edge-httproute-rules denies this route filter/match in Tenant Namespaces;
# qualify it before enabling for tenants.
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: cookie-route
  namespace: retail-prod
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: ListenerSet
      name: portal
      sectionName: retail-prod-portal
  hostnames:
    - portal.example.com
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /
          headers:
            - name: cookie
              type: RegularExpression
              value: ".*session=blue.*"
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
