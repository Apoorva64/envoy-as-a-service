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

```bash
# Envoy's HTTP/1.1 codec rejects malformed/ambiguous headers by default; there is
# no tenant-facing toggle. Verify against your Gateway address with curl.
curl -sk --http1.1 --resolve portal.example.com:443:172.30.0.200 \
  -o /dev/null -w '%{http_code}\n' https://portal.example.com/
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
