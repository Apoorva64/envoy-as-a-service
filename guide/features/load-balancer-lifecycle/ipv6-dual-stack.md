# IPv6 / dual-stack

**Category:** [Load balancer lifecycle](/guide/features#load-balancer-lifecycle)  
**AWS / ALB equivalent:** ALB  Dual-stack  
**Platform implementation:** Dual-stack Service  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

A load balancer is represented by a Gateway API `Gateway`. Shared Gateways (`shared-public`, `shared-private`) live in platform namespaces and use ListenerSets delegated to Tenant Namespaces; dedicated Gateways live in the Tenant Namespace and get their own Envoy proxy Deployment/Service through Envoy Gateway `GatewayNamespace` mode.

The catalogue maps **IPv6 / dual-stack** to **Dual-stack Service** (AWS/ALB equivalent: **ALB  Dual-stack**).

Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.

## Target configuration / design

```yaml
# Platform-admin target configuration; not supported by the current sandbox provider.
# Platform-admin target in envoy-gateway-system. Requires an IPv6-capable cloud
# LoadBalancer/provider; the sandbox Cilium LB pool is IPv4-only.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: EnvoyProxy
metadata:
  name: public-profile
  namespace: envoy-gateway-system
spec:
  provider:
    type: Kubernetes
    kubernetes:
      envoyService:
        type: LoadBalancer
        patch:
          type: StrategicMerge
          value:
            spec:
              ipFamilyPolicy: PreferDualStack
              ipFamilies:
                - IPv4
                - IPv6
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
