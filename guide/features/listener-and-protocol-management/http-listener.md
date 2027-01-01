# HTTP listener

**Category:** [Listener and protocol management](/guide/features#listener-and-protocol-management)  
**AWS / ALB equivalent:** ALB  HTTP  
**Platform implementation:** Gateway / ListenerSet  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

Listeners are declared on Gateway API `Gateway` (dedicated or shared) or `ListenerSet` (`shared-public`/`shared-private`). Tenant policy currently enforces one exact-host HTTPS/443 listener per team ListenerSet/Gateway; protocol and listener tuning beyond Gateway API requires Envoy Gateway traffic policies, which are platform-admin managed.

Envoy Gateway supports plain HTTP listeners, but the
current Tenant policy (`edge-listenerset`/`edge-dedicated-gateway`) requires HTTPS/443
TLS Terminate for team-created listeners. A platform administrator can add an
admin-owned HTTP listener or a reviewed policy change if plaintext HTTP is required
(for example a redirect-only listener); ensure redirects to HTTPS are configured
before serving application traffic.

## Target configuration / design

```yaml
# Platform-admin target listener in a platform-owned Gateway. Current Tenant
# Kyverno policy requires HTTPS/443 TLS Terminate for team listeners.
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: portal-http
  namespace: edge-public-system
spec:
  gatewayClassName: edge-public
  listeners:
    - name: http
      hostname: http.example.com
      port: 80
      protocol: HTTP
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
