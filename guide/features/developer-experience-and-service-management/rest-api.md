# REST API

**Category:** [Developer experience and service management](/guide/features#developer-experience-and-service-management)  
**AWS / ALB equivalent:** ELB API  
**Platform implementation:** Platform API  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

The repository ships a self-service Next.js Portal/Admin console, a Go Portal API, Kubernetes-native Gateway API and Kyverno admission validation, Argo CD manifests and a task-oriented `/guide`. A dedicated platform CLI, OpenAPI document, automated connectivity probe and multi-stage onboarding wizard are roadmap items; teams use the Portal, kubectl, curl and GitOps today.

The Go session service exposes `/api/v1/*` and `/auth/*` behind
the Portal origin. Bearer tokens are forwarded to Kubernetes as the caller; writes use
server-side apply `fieldManager=edge-portal`, `force=false`. See
[CLI and API automation](/guide/api-automation) and the reference `docs/portal-api.md`.

## Configuration example

```bash
# Set EDGE to your Portal URL if it is not http://localhost:3000 (for example http://localhost:3001).
TOKEN="$(curl -sk -X POST https://localhost:8085/realms/edge/protocol/openid-connect/token \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d grant_type=password -d client_id=edge-portal -d client_secret=sandbox-secret \
  -d username=editor -d password=editor | jq -r .access_token)"
export EDGE="${EDGE:-http://localhost:3000}"
curl -sS -H "Authorization: Bearer $TOKEN" "$EDGE/api/v1/me" | jq .
curl -sS -H "Authorization: Bearer $TOKEN" \
  "$EDGE/api/v1/namespaces/retail-prod/overview" | jq 'keys'
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
