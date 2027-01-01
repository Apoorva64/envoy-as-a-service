# Maintenance schedules

**Category:** [Developer experience and service management](/guide/features#developer-experience-and-service-management)  
**AWS / ALB equivalent:** Custom AWS workflows  
**Platform implementation:** Platform controller  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

The repository ships a self-service Next.js Portal/Admin console, a Go Portal API, Kubernetes-native Gateway API and Kyverno admission validation, Argo CD manifests and a task-oriented `/guide`. A dedicated platform CLI, OpenAPI document, automated connectivity probe and multi-stage onboarding wizard are roadmap items; teams use the Portal, kubectl, curl and GitOps today.

The catalogue maps **Maintenance schedules** to **Platform controller** (AWS/ALB equivalent: **Custom AWS workflows**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

**No applyable manifest exists in this repository for Maintenance schedules.** The target implementation is **Platform controller**. No maintenance-window controller is deployed. Use GitOps-driven changes or an HTTPRouteFilter DirectResponse maintenance page during a planned window.

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
