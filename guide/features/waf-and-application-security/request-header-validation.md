# Request header validation

**Category:** [WAF and application security](/guide/features#waf-and-application-security)  
**AWS / ALB equivalent:** ALB  Invalid header filtering  
**Platform implementation:** ClientTrafficPolicy  
**Status:** **Limited / constrained**

This capability works today but is constrained by the current platform policy, UI or Orphan/scope rules; review the limitations below before relying on it.

## How this maps to this platform

The target WAF is Coraza/OWASP CRS integrated at the Envoy data plane through platform-owned extensions. The current repository does not deploy Coraza, CrowdSec, GeoIP or an external bot/DDoS provider, and Tenant Namespaces cannot create EnvoyExtensionPolicy/EnvoyPatchPolicy or executable modules. Some built-in Envoy protections are active by default; platform administrators can enable supported SecurityPolicy/ClientTrafficPolicy controls.

The catalogue maps **Request header validation** to **ClientTrafficPolicy** (AWS/ALB equivalent: **ALB  Invalid header filtering**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

```yaml
# Platform-admin target example: SecurityPolicy CORS/CSRF are supported by
# Envoy Gateway but SecurityPolicy is currently denied in Tenant Namespaces.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: portal-cors
  namespace: retail-prod
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  cors:
    allowOrigins:
      - type: Exact
        value: https://portal.example.com
    allowMethods: [GET, POST]
    allowHeaders: [Authorization, Content-Type]
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
