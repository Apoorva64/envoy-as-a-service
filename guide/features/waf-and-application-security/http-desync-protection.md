# HTTP desync protection

**Category:** [WAF and application security](/guide/features#waf-and-application-security)  
**AWS / ALB equivalent:** ALB  Desync mitigation  
**Platform implementation:** Envoy HTTP validation  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

The target WAF is Coraza/OWASP CRS integrated at the Envoy data plane through platform-owned extensions. The current repository does not deploy Coraza, CrowdSec, GeoIP or an external bot/DDoS provider, and Tenant Namespaces cannot create EnvoyExtensionPolicy/EnvoyPatchPolicy or executable modules. Some built-in Envoy protections are active by default; platform administrators can enable supported SecurityPolicy/ClientTrafficPolicy controls.

The catalogue maps **HTTP desync protection** to **Envoy HTTP validation** (AWS/ALB equivalent: **ALB  Desync mitigation**).

This is available through the team-facing Portal/API and Kubernetes resources described in the linked guides.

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

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
