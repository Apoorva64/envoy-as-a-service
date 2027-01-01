# gRPC

**Category:** [Listener and protocol management](/guide/features#listener-and-protocol-management)  
**AWS / ALB equivalent:** ALB  gRPC  
**Platform implementation:** GRPCRoute  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

Listeners are declared on Gateway API `Gateway` (dedicated or shared) or `ListenerSet` (`shared-public`/`shared-private`). Tenant policy currently enforces one exact-host HTTPS/443 listener per team ListenerSet/Gateway; protocol and listener tuning beyond Gateway API requires Envoy Gateway traffic policies, which are platform-admin managed.

The catalogue maps **gRPC** to **GRPCRoute** (AWS/ALB equivalent: **ALB  gRPC**).

Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.

## Target configuration / design

```yaml
# Platform-admin target; GRPCRoute is blocked by Kyverno policy 17 in Tenant Namespaces.
# Platform-admin target GRPCRoute; GRPCRoutes are denied in Tenant Namespaces.
apiVersion: gateway.networking.k8s.io/v1
kind: GRPCRoute
metadata:
  name: grpc-api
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
    - backendRefs:
        - group: ""
          kind: Service
          name: grpc-backend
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
