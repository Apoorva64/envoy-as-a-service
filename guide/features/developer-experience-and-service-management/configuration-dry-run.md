# Configuration dry-run

**Category:** [Developer experience and service management](/guide/features#developer-experience-and-service-management)  
**AWS / ALB equivalent:** CloudFormation change sets, partial  
**Platform implementation:** Admission validation  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

The repository ships a self-service Next.js Portal/Admin console, a Go Portal API, Kubernetes-native Gateway API and Kyverno admission validation, Argo CD manifests and a task-oriented `/guide`. A dedicated platform CLI, OpenAPI document, automated connectivity probe and multi-stage onboarding wizard are roadmap items; teams use the Portal, kubectl, curl and GitOps today.

The catalogue maps **Configuration dry-run** to **Admission validation** (AWS/ALB equivalent: **CloudFormation change sets, partial**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

```bash
kubectl apply --dry-run=server -f examples/team/retail-prod/shared/backend.yaml
kubectl apply --dry-run=server -f examples/team/retail-prod/shared/listenerset.yaml
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
