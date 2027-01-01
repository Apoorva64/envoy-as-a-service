# Multiple listener ports

**Category:** [Listener and protocol management](/guide/features#listener-and-protocol-management)  
**AWS / ALB equivalent:** ALB  Listeners  
**Platform implementation:** ListenerSet  
**Status:** **Limited / constrained**

This capability works today but is constrained by the current platform policy, UI or Orphan/scope rules; review the limitations below before relying on it.

## How this maps to this platform

Listeners are declared on Gateway API `Gateway` (dedicated or shared) or `ListenerSet` (`shared-public`/`shared-private`). Tenant policy currently enforces one exact-host HTTPS/443 listener per team ListenerSet/Gateway; protocol and listener tuning beyond Gateway API requires Envoy Gateway traffic policies, which are platform-admin managed.

The catalogue maps **Multiple listener ports** to **ListenerSet** (AWS/ALB equivalent: **ALB  Listeners**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: ListenerSet
metadata:
  name: portal
  namespace: retail-prod
spec:
  parentRef:
    name: shared-public
    namespace: edge-public-system
  listeners:
    - name: retail-prod-portal
      hostname: portal.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: retail-prod-portal-tls
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
