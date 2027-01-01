# Capacity reservation

**Category:** [Load balancer lifecycle](/guide/features#load-balancer-lifecycle)  
**AWS / ALB equivalent:** ALB  LCU reservation  
**Platform implementation:** Reserved replicas and resources  
**Status:** **Limited / constrained**

This capability works today but is constrained by the current platform policy, UI or Orphan/scope rules; review the limitations below before relying on it.

## How this maps to this platform

A load balancer is represented by a Gateway API `Gateway`. Shared Gateways (`shared-public`, `shared-private`) live in platform namespaces and use ListenerSets delegated to Tenant Namespaces; dedicated Gateways live in the Tenant Namespace and get their own Envoy proxy Deployment/Service through Envoy Gateway `GatewayNamespace` mode.

The catalogue maps **Capacity reservation** to **Reserved replicas and resources** (AWS/ALB equivalent: **ALB  LCU reservation**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: web
  namespace: retail-prod
spec:
  gatewayClassName: edge-public
  listeners:
    - name: web
      hostname: dedicated.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: web-tls
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute
```

Verify with `kubectl get gateway -n retail-prod web -o yaml` or the Portal Gateways tab; status conditions show `Accepted`/`Programmed` and addresses.

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
