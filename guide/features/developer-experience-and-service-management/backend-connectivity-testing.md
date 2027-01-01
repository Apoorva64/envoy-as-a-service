# Backend connectivity testing

**Category:** [Developer experience and service management](/guide/features#developer-experience-and-service-management)  
**AWS / ALB equivalent:** Reachability Analyzer, partial  
**Platform implementation:** Network probe service  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

The repository ships a self-service Next.js Portal/Admin console, a Go Portal API, Kubernetes-native Gateway API and Kyverno admission validation, Argo CD manifests and a task-oriented `/guide`. A dedicated platform CLI, OpenAPI document, automated connectivity probe and multi-stage onboarding wizard are roadmap items; teams use the Portal, kubectl, curl and GitOps today.

The catalogue maps **Backend connectivity testing** to **Network probe service** (AWS/ALB equivalent: **Reachability Analyzer, partial**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

```bash
# No network-probe service is deployed. Verify Backend admission and Gateway responses from your client.
kubectl get backend portal-origin -n retail-prod -o jsonpath='{.status.conditions}{"\n"}'
# See examples/team/retail-prod/shared/route.yaml for the Gateway test URL.
```

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
