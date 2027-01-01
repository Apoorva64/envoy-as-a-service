# Weighted routing

**Category:** [Routing and traffic matching](/guide/features#routing-and-traffic-matching)  
**AWS / ALB equivalent:** ALB  Weighted target groups  
**Platform implementation:** BackendRef weights  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

HTTP routing is expressed with Gateway API `HTTPRoute`. Current Tenant admission (Kyverno `edge-httproute-rules`) allows one exact hostname and PathPrefix/Exact matches on paths, request timeouts of 1-60s and 1-4 weighted local Backend references. Filters, header/query/method matchers and other route kinds are denied until separately enabled by the platform.

Weighted routing uses 1-4 local Backend references with
positive weights in HTTPRoute `backendRefs`. Weights split traffic for canary or
blue/green releases; each Backend must already exist in the same Namespace. The
Portal form creates weighted routes and shows the resulting table/status.

## Configuration example

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shared-main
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
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 90
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin-canary
          weight: 10
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
