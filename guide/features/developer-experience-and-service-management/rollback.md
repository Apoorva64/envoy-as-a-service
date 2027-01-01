# Rollback

**Category:** [Developer experience and service management](/guide/features#developer-experience-and-service-management)  
**AWS / ALB equivalent:** IaC deployment workflow  
**Platform implementation:** GitOps  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

The repository ships a self-service Next.js Portal/Admin console, a Go Portal API, Kubernetes-native Gateway API and Kyverno admission validation, Argo CD manifests and a task-oriented `/guide`. A dedicated platform CLI, OpenAPI document, automated connectivity probe and multi-stage onboarding wizard are roadmap items; teams use the Portal, kubectl, curl and GitOps today.

The catalogue maps **Rollback** to **GitOps** (AWS/ALB equivalent: **IaC deployment workflow**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

```bash
# Example only; review `git diff` and restore the file afterwards.
# Roll back by re-applying the previous approved manifest revision from Git.
git checkout HEAD~1 -- examples/team/retail-prod/shared/backend.yaml
kubectl apply --server-side --field-manager=portal-team -n retail-prod \
  -f examples/team/retail-prod/shared/backend.yaml
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
