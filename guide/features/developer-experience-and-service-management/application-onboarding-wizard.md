# Application onboarding wizard

**Category:** [Developer experience and service management](/guide/features#developer-experience-and-service-management)  
**AWS / ALB equivalent:** ALB console wizard  
**Platform implementation:** Platform portal  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

The repository ships a self-service Next.js Portal/Admin console, a Go Portal API, Kubernetes-native Gateway API and Kyverno admission validation, Argo CD manifests and a task-oriented `/guide`. A dedicated platform CLI, OpenAPI document, automated connectivity probe and multi-stage onboarding wizard are roadmap items; teams use the Portal, kubectl, curl and GitOps today.

The catalogue maps **Application onboarding wizard** to **Platform portal** (AWS/ALB equivalent: **ALB console wizard**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Target configuration / design

**No multi-stage wizard exists.** Use the Portal **New** dialogs and **Apply YAML** assistant in the Namespace workspace. The current onboarding sequence is documented in the [Tenant editor flows](/guide/tenant-editor): create TLS Issuer/Certificate, Backend, ListenerSet/Gateway, then HTTPRoute.

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
