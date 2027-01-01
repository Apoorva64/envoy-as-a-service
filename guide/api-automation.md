# CLI and API automation flows

**Who this is for:** scripts, CI jobs or operators using the Portal HTTP API with
their own short-lived Kubernetes bearer token. The API never uses a shared admin
credential: it forwards your token to the fixed Kubernetes API server, so the same
RBAC and Kyverno rules apply as in the UI.

## Authentication and conventions

- Base URL: your Portal origin, for example `http://localhost:3000` in the sandbox
  (use the configured `PORTAL_URL` if you changed the Portal host port).
- Header: `Authorization: Bearer <kubernetes-access-token>`.
- Responses are JSON. Upstream errors keep their Kubernetes statuses (403, 409, 422,
  404) with `{"error":"..."}`. `managedFields`, `resourceVersion` and `selfLink` are
  stripped.
- Bearer requests are **not** cookie requests, so CSRF headers are not required.
  Browser cookie requests still require `X-CSRF-Token` from `/api/v1/me` for mutations.
- Writes use server-side apply with field manager `edge-portal` and `force=false`.
  A field-management conflict returns HTTP 409.
- The API expects JSON request bodies even though the browser UI accepts YAML and
  converts it to JSON before sending. Use YAML in your editor and send JSON from the
  API.
- Secrets, RBAC, workloads and ClusterIssuers are not exposed by the generic API.

### Get a bearer token

In a real deployment, obtain an access token from your OIDC provider for the client
configured for the platform (for example using authorization code + PKCE or your
organization's token helper). For the local sandbox only, Keycloak has direct access
grants enabled for convenience:

```bash
TOKEN="$(curl -sk -X POST https://localhost:8085/realms/edge/protocol/openid-connect/token \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d grant_type=password -d client_id=edge-portal -d client_secret=sandbox-secret \
  -d username=editor -d password=editor | jq -r .access_token)"
export EDGE=http://localhost:3000
```

Use `admin`/`admin` for admin API calls and `viewer`/`viewer` for read-only checks.

## Tutorial: verify identity

```bash
curl -sS -H "Authorization: Bearer $TOKEN" "$EDGE/api/v1/me" | jq .
```

Session responses return subject/email/name/groups/expiry and a CSRF token. Bearer
responses call Kubernetes `SelfSubjectReview` and return your Kubernetes username
and groups, for example `oidc:editor`.

## Tutorial: read a Namespace overview and Events

```bash
curl -sS -H "Authorization: Bearer $TOKEN" \
  "$EDGE/api/v1/namespaces/retail-prod/overview" > overview.json

jq 'keys' overview.json
jq '{namespace: .namespace.metadata.name, quota: .quotas[0].metadata.name,
     resources: (.resources | map_values(.items | length))}' overview.json

# Warning Kubernetes Events (for example InvalidListener or certificate issues)
jq '[.events[] | select(.type == "Warning") |
     {reason, type, object: (.involvedObject | "\(.kind)/\(.name)"),
      message, count, lastTimestamp, source: .source.component}]' overview.json
```

The overview response includes `namespace`, `quotas`, `events`, `resources` and
`warnings`. `resources` contains `backends`, `issuers`, `certificates`, `listenersets`,
`gateways`, `httproutes` and `egresspolicies`; an unreadable list adds an `error`
entry and a warning instead of failing the whole overview.

## Tutorial: list, get, apply, update and delete a resource

Supported resource keys: `backends`, `issuers`, `certificates`, `listenersets`,
`gateways`, `httproutes`, `egresspolicies`.

```bash
# List
curl -sS -H "Authorization: Bearer $TOKEN" \
  "$EDGE/api/v1/namespaces/retail-prod/resources/backends" | jq .

# Get one
curl -sS -H "Authorization: Bearer $TOKEN" \
  "$EDGE/api/v1/namespaces/retail-prod/resources/backends/portal-origin" | jq .

# Apply (POST uses metadata.name from the JSON body)
curl -sS -X POST -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  "$EDGE/api/v1/namespaces/retail-prod/resources/backends" \
  --data-binary @- <<'JSON'
{
  "apiVersion": "gateway.envoyproxy.io/v1alpha1",
  "kind": "Backend",
  "metadata": {"name": "checkout-origin", "namespace": "retail-prod"},
  "spec": {
    "endpoints": [{"fqdn": {"hostname": "checkout.origin.example.net", "port": 443}}],
    "tls": {"sni": "checkout.origin.example.net", "wellKnownCACertificates": "System"}
  }
}
JSON

# Update the named item (PUT path name must match metadata.name)
curl -sS -X PUT -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  "$EDGE/api/v1/namespaces/retail-prod/resources/backends/checkout-origin" \
  --data-binary @checkout-origin.json

# Delete
curl -sS -X DELETE -H "Authorization: Bearer $TOKEN" \
  "$EDGE/api/v1/namespaces/retail-prod/resources/backends/checkout-origin" | jq .
```

API rules match the UI warnings:

- **Create** with a name that does not exist creates a new object.
- **POST** with an existing name updates/replaces that object server-side.
- **PUT** to `/resources/{resource}/{name}` requires `metadata.name` in the body to
  match the path; changing `metadata.name` is rejected (`metadata.name does not
  match request path`) instead of creating a different object. The UI blocks a
  changed name in Edit YAML client-side for the same reason.
- `status` and server-managed metadata are removed from apply bodies; `apiVersion`
  and `kind` must match the selected resource key when provided.
- Kyverno/admission denials are returned with their original messages (for example
  hostname outside zones, missing Backend, invalid TLS, protected baseline policy).

## Tutorial: admin API flows

Admin endpoints perform the same caller-identity checks; a non-admin token receives
403 before data is returned.

```bash
ADMIN_TOKEN="$(curl -sk -X POST https://localhost:8085/realms/edge/protocol/openid-connect/token \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d grant_type=password -d client_id=edge-portal -d client_secret=sandbox-secret \
  -d username=admin -d password=admin | jq -r .access_token)"

# Admin overview: tenants, namespaces, sharedGateways, gatewayClasses,
# egressPolicies, originCAs, warnings
curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" "$EDGE/api/v1/admin/overview" | jq .

# Create/apply a Tenant (server-side apply; allowOwnerPromotion must not be true)
curl -sS -X POST -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  "$EDGE/api/v1/admin/tenants" \
  --data-binary @tenant.json

# Read/delete a Tenant
curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" "$EDGE/api/v1/admin/tenants/finance" | jq .
curl -sS -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" "$EDGE/api/v1/admin/tenants/finance"

# Manage origin CA sources in edge-platform-system (certificate-only ca.crt)
curl -sS -X POST -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  "$EDGE/api/v1/admin/origincas" --data-binary @origin-ca.json

# Read/delete an origin CA source
curl -sS -H "Authorization: Bearer $ADMIN_TOKEN" "$EDGE/api/v1/admin/origincas/staff-origin-ca" | jq .
curl -sS -X DELETE -H "Authorization: Bearer $ADMIN_TOKEN" "$EDGE/api/v1/admin/origincas/staff-origin-ca"
```

Notes:

- There is no `/api/v1/admin/platform-policy` endpoint. Platform policy is expressed
  by live shared Gateways/GatewayClasses labels (entitlements), Tenant annotations
  and static Kyverno reserved hostnames, all changed through reviewed GitOps/admin
  workflows (see [Platform administrator flows](/guide/platform-admin)).
- Origin CA writes are restricted to `edge-platform-system`, require a
  `edge.example.com/origin-ca-tenant` label, only `ca.crt` with valid PEM
  `CERTIFICATE` blocks, and reject private keys or extra data keys.
- Tenant deletes do not delete Namespaces.

## Error handling and troubleshooting

| Status | Meaning / action |
|---|---|
| 401 | Missing/expired token; obtain a new token and retry. |
| 403 | Your Kubernetes RBAC or Kyverno denied the operation; the error names the user/group and resource. Check role binding or admission message. |
| 400 | Invalid body, namespace/name, kind/apiVersion mismatch, missing `metadata.name`, or invalid policy/CA payload. |
| 409 | Server-side apply field-ownership conflict with another manager. Reconcile rather than forcing. |
| 422 | Kubernetes/admission validation error, including Kyverno denial text. |
| `warnings` in overview | A resource list or Events list could not be read (for example missing RBAC or CRD); the rest of the overview is still returned. |

For UI-driven walkthroughs see [Tenant owner flows](/guide/tenant-owner),
[Tenant editor flows](/guide/tenant-editor), and
[Platform administrator flows](/guide/platform-admin).
