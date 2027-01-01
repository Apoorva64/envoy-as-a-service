# gRPC method matching

**Category:** [Routing and traffic matching](/guide/features#routing-and-traffic-matching)  
**AWS / ALB equivalent:** ALB  gRPC path routing  
**Platform implementation:** GRPCRoute  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

HTTP routing is expressed with Gateway API `HTTPRoute`. Current Tenant admission (Kyverno `edge-httproute-rules`) allows one exact hostname and PathPrefix/Exact matches on paths, request timeouts of 1-60s and 1-4 weighted local Backend references. Filters, header/query/method matchers and other route kinds are denied until separately enabled by the platform.

The catalogue maps **gRPC method matching** to **GRPCRoute** (AWS/ALB equivalent: **ALB  gRPC path routing**).

Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.

## Target configuration / design

```yaml
# Platform-admin target; GRPCRoute is denied in Tenant Namespaces.
# Platform-admin target. GRPCRoute is blocked in Tenant Namespaces.
apiVersion: gateway.networking.k8s.io/v1
kind: GRPCRoute
metadata:
  name: orders-grpc-method
  namespace: edge-public-system
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
      sectionName: platform-public
  hostnames:
    - grpc.edge.example.com
  rules:
    - matches:
        - method:
            service: example.v1.Orders
            method: GetOrder
      backendRefs:
        - group: ""
          kind: Service
          name: orders-grpc
          port: 50051
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
