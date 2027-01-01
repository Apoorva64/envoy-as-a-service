# Certificate diagnostics

**Category:** [Developer experience and service management](/guide/features#developer-experience-and-service-management)  
**AWS / ALB equivalent:** ACM  
**Platform implementation:** cert-manager status  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

The repository ships a self-service Next.js Portal/Admin console, a Go Portal API, Kubernetes-native Gateway API and Kyverno admission validation, Argo CD manifests and a task-oriented `/guide`. A dedicated platform CLI, OpenAPI document, automated connectivity probe and multi-stage onboarding wizard are roadmap items; teams use the Portal, kubectl, curl and GitOps today.

Certificates and Issuers show status badges
in the Portal; cert-manager emits Kubernetes Events (`Issuing`, `Failed`,
`BadRequest`, challenge errors) visible in the **Events** tab. Use
`kubectl describe certificate,issuer -n <ns>` and `kubectl get events` for details.

## Configuration example

```bash
# Portal API read
curl -sS -H "Authorization: Bearer $TOKEN" \
  "$EDGE/api/v1/namespaces/retail-prod/overview" | jq 'keys'

# Server-side dry-run admission validation
kubectl apply --dry-run=server -f backend.yaml

# In-product guide
open "$EDGE/guide"
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
