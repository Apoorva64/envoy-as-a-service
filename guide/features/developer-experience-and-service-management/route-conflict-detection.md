# Route conflict detection

**Category:** [Developer experience and service management](/guide/features#developer-experience-and-service-management)  
**AWS / ALB equivalent:** ALB rule validation  
**Platform implementation:** Admission controller  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

The repository ships a self-service Next.js Portal/Admin console, a Go Portal API, Kubernetes-native Gateway API and Kyverno admission validation, Argo CD manifests and a task-oriented `/guide`. A dedicated platform CLI, OpenAPI document, automated connectivity probe and multi-stage onboarding wizard are roadmap items; teams use the Portal, kubectl, curl and GitOps today.

Kyverno validates listener/route structure at
admission and performs live lookups for local ListenerSets/Gateways/Backends; Gateway
API/Envoy Gateway status reports listener conflicts and route acceptance. The Portal
shows status badges and Warning Events (for example `InvalidListener`) to surface
conflicts.

## Configuration example

```bash
kubectl apply --dry-run=server -f examples/team/retail-prod/shared/route.yaml
kubectl get httproute -n retail-prod -o custom-columns='NAME:.metadata.name,HOSTS:.spec.hostnames[*],PARENTS:.spec.parentRefs[*].name'
kubectl get events -n retail-prod --field-selector type=Warning --sort-by=.lastTimestamp
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
