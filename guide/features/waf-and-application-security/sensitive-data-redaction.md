# Sensitive data redaction

**Category:** [WAF and application security](/guide/features#waf-and-application-security)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** ext_proc  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

The target WAF is Coraza/OWASP CRS integrated at the Envoy data plane through platform-owned extensions. The current repository does not deploy Coraza, CrowdSec, GeoIP or an external bot/DDoS provider, and Tenant Namespaces cannot create EnvoyExtensionPolicy/EnvoyPatchPolicy or executable modules. Some built-in Envoy protections are active by default; platform administrators can enable supported SecurityPolicy/ClientTrafficPolicy controls.

The catalogue maps **Sensitive data redaction** to **ext_proc** (AWS/ALB equivalent: **Extended**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

**No applyable manifest exists in this repository for Sensitive data redaction.** The target implementation is **ext_proc**. No response/request redaction processor is deployed; requires a platform ext_proc/WASM service.

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
