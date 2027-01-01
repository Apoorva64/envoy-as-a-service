# Raw TCP

**Category:** [Listener and protocol management](/guide/features#listener-and-protocol-management)  
**AWS / ALB equivalent:** AWS  NLB  
**Platform implementation:** TCPRoute  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

Listeners are declared on Gateway API `Gateway` (dedicated or shared) or `ListenerSet` (`shared-public`/`shared-private`). Tenant policy currently enforces one exact-host HTTPS/443 listener per team ListenerSet/Gateway; protocol and listener tuning beyond Gateway API requires Envoy Gateway traffic policies, which are platform-admin managed.

The catalogue maps **Raw TCP** to **TCPRoute** (AWS/ALB equivalent: **AWS  NLB**).

Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# Platform-admin target: TCPRoute and non-HTTP listeners are blocked in Tenant Namespaces.
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: tcp-gateway
  namespace: edge-public-system
spec:
  gatewayClassName: edge-public
  listeners:
    - name: tcp
      port: 9000
      protocol: TCP
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: TCPRoute
---
apiVersion: gateway.networking.k8s.io/v1
kind: TCPRoute
metadata:
  name: tcp-api
  namespace: edge-public-system
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: tcp-gateway
      sectionName: tcp
  rules:
    - backendRefs:
        - group: ""
          kind: Service
          name: tcp-backend
          port: 9000
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
