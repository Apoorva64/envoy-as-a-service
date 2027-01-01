# Weighted individual endpoints

**Category:** [Load balancing algorithms](/guide/features#load-balancing-algorithms)  
**AWS / ALB equivalent:** ALB  Automatic Target Weights, partial equivalent  
**Platform implementation:** Endpoint weights  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

Envoy Gateway uses an Envoy cluster per Backend/route target. Weighted routing is available today through HTTPRoute `backendRefs[].weight`; other algorithms and hash policies require a `BackendTrafficPolicy` (platform-admin managed; currently denied in Tenant Namespaces by Kyverno `edge-disable-unreviewed-extensions`).

The catalogue maps **Weighted individual endpoints** to **Endpoint weights** (AWS/ALB equivalent: **ALB  Automatic Target Weights, partial equivalent**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Target configuration / design

**Limited:** Backend has exactly one endpoint under current Kyverno policy, so per-endpoint weights cannot be expressed inside one Backend. Use HTTPRoute `backendRefs[].weight` across multiple Backends (both in the same Namespace) to approximate weighted targets.

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
