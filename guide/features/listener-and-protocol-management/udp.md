# UDP

**Category:** [Listener and protocol management](/guide/features#listener-and-protocol-management)  
**AWS / ALB equivalent:** AWS  NLB  
**Platform implementation:** UDPRoute  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

Listeners are declared on Gateway API `Gateway` (dedicated or shared) or `ListenerSet` (`shared-public`/`shared-private`). Tenant policy currently enforces one exact-host HTTPS/443 listener per team ListenerSet/Gateway; protocol and listener tuning beyond Gateway API requires Envoy Gateway traffic policies, which are platform-admin managed.

The catalogue maps **UDP** to **UDPRoute** (AWS/ALB equivalent: **AWS  NLB**).

Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# Platform-admin target: UDPRoute and UDP listeners are blocked in Tenant Namespaces.
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: udp-gateway
  namespace: edge-public-system
spec:
  gatewayClassName: edge-public
  listeners:
    - name: udp
      port: 9001
      protocol: UDP
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: UDPRoute
---
apiVersion: gateway.networking.k8s.io/v1
kind: UDPRoute
metadata:
  name: udp-api
  namespace: edge-public-system
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: udp-gateway
      sectionName: udp
  rules:
    - backendRefs:
        - group: ""
          kind: Service
          name: udp-backend
          port: 9001
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
