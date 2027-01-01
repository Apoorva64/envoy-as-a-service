# Portal API and Next.js web GUI

The portal layer has two deployable parts:

- **`edge-session-service`** (`cmd/edge-session-service`, `internal/session`) —
  OIDC browser sign-in/session/renewal/logout (`/auth/*`, `/api/session`), the
  same-origin Kubernetes reverse proxy (`/k8s/*`), and the Portal JSON API
  (`/api/v1/*`).
- **`portal/`** — a Next.js (App Router) web GUI built with Tailwind CSS and
  shadcn/ui. It is the browser frontend and proxies `/api/*` and `/auth/*` to
  the session service at the same origin.

This is a portal/API layer, not a replacement control plane. The API never uses
a shared administrator credential. It forwards the signed-in user's short-lived
Kubernetes credential (or an explicit bearer token supplied by an API client) to
the fixed regional Kubernetes API server, so Kubernetes RBAC and Kyverno
admission remain the authoritative security boundary. There is no portal
database, load-balancer CRUD state, manifest renderer or routing payload.

```text
browser ── https://portal.paris.edge.example.com ──▶ Next.js portal
                                                    ├── /               GUI
                                                    ├── /api/*          proxy ─┐
                                                    └── /auth/*         proxy ─┤ same Host/Origin
                                                                                ▼
                                                                     edge-session-service
                                                                     ├── OIDC session + CSRF
                                                                     ├── /api/v1/* Portal API
                                                                     └── per-user token ──▶ regional K8s API
```

## Authentication

### Browser session (OIDC)

Open the portal host (for example `https://portal.paris.edge.example.com/`) and
choose **Sign in with OIDC**. The existing authorization-code + PKCE flow
creates a server-side session and a Secure, HttpOnly, SameSite cookie. The
frontend uses that cookie for API calls; mutating calls include the per-session
CSRF token from `GET /api/session` in `X-CSRF-Token`. Session refresh and
sign-out use the existing session endpoints. Refresh tokens never leave the
server.

The Next.js app proxies `/auth/*` and `/api/*` server-side to `BACKEND_ORIGIN`
while preserving the browser-visible `Host` and `Origin`, so redirects, cookies
and the Go service's same-origin CSRF check behave as if the browser called the
service directly. Routing those paths directly to the Go service at the ingress
is equivalent if Host/Origin are preserved.

### Bearer token (CLI/API automation and GUI token mode)

API clients may send an explicit Kubernetes bearer token:

```bash
export EDGE=https://portal.paris.edge.example.com
export TOKEN="..." # short-lived Kubernetes bearer token (OIDC access token or ServiceAccount token)

curl -sS -H "Authorization: Bearer $TOKEN" "$EDGE/api/v1/me"
curl -sS -H "Authorization: Bearer $TOKEN" \
  "$EDGE/api/v1/namespaces/retail-prod/overview"
```

The API forwards that token to Kubernetes unchanged. Use a short-lived token for
a member of the Tenant Namespace; never use an administrator token to work
around RBAC or Kyverno. Bearer requests do not require a CSRF cookie, but should
only be sent over HTTPS.

The GUI supports the same mode: enter a token on the sign-in screen (or use
**Change token** while in bearer mode). The token is kept only in the tab's
`sessionStorage` and sent as `Authorization: Bearer ...`. **Clear** removes it;
if an OIDC session is also present, the UI returns to that session.

## API endpoints

All responses are JSON. Errors use `{"error":"..."}` and preserve upstream
Kubernetes HTTP statuses (for example 403 forbidden, 409 field-ownership
conflict, 404 not found, 422 admission/validation failure). Kubernetes
`managedFields`, `resourceVersion` and `selfLink` are stripped from responses;
tokens/cookies are never returned.

| Method & path | Purpose |
|---|---|
| `GET /api/v1/me` | Current authentication mode and identity. Session mode returns subject/email/name/groups, expiry and CSRF token. Bearer mode calls Kubernetes `SelfSubjectReview` to show user/groups. |
| `GET /api/v1/namespaces/{namespace}/overview` | Aggregate read for the Namespace: Namespace object/protected metadata, `ResourceQuota` hard/used status, Kubernetes `Event` list, and lists of Backends, Issuers, Certificates, ListenerSets, Gateways, HTTPRoutes and egress CiliumNetworkPolicies. If the Namespace is readable but an individual CRD/list is unavailable/forbidden, that resource entry contains `error` and a warning is returned rather than hiding the rest. |
| `GET /api/v1/namespaces/{namespace}/resources/{resource}` | List objects of one supported resource type (Kubernetes list shape). |
| `POST /api/v1/namespaces/{namespace}/resources/{resource}` | Server-side apply a JSON object (name comes from `metadata.name`). |
| `GET /api/v1/namespaces/{namespace}/resources/{resource}/{name}` | Get one object. |
| `PUT /api/v1/namespaces/{namespace}/resources/{resource}/{name}` | Server-side apply/update one object. |
| `DELETE /api/v1/namespaces/{namespace}/resources/{resource}/{name}` | Delete one object. |

Supported `{resource}` keys (whitelist; Secrets are intentionally not exposed
by this generic API):

| Key | Kubernetes API | Kind |
|---|---|---|
| `backends` | `gateway.envoyproxy.io/v1alpha1` `backends` | `Backend` |
| `issuers` | `cert-manager.io/v1` `issuers` | `Issuer` |
| `certificates` | `cert-manager.io/v1` `certificates` | `Certificate` |
| `listenersets` | `gateway.networking.k8s.io/v1` `listenersets` | `ListenerSet` |
| `gateways` | `gateway.networking.k8s.io/v1` `gateways` | `Gateway` |
| `httproutes` | `gateway.networking.k8s.io/v1` `httproutes` | `HTTPRoute` |
| `egresspolicies` | `cilium.io/v2` `ciliumnetworkpolicies` | `CiliumNetworkPolicy` |

Apply behavior:

- Namespace and resource names are validated as DNS labels/subdomains; the path
  is fixed to the configured Kubernetes API server (the client never supplies an
  upstream URL).
- The API sets `apiVersion`/`kind` if omitted, rejects mismatched
  `kind`/`apiVersion`, removes `status` and server-managed metadata, and
  requires `metadata.name`/`metadata.namespace` (when present) to match the
  validated request path.
- Requests use Kubernetes Server-Side Apply with field manager `edge-portal` and
  `force=false`. Conflicting field ownership returns 409 instead of silently
  overwriting another manager's fields. Neither the API nor the GUI offers
  force-apply.
- The API only uses the caller's credential. No admin kubeconfig or shared
  service-account token is used for tenant operations.

### Example API calls

```bash
export EDGE=https://portal.paris.edge.example.com
export TOKEN="..." # short-lived token for a Tenant member
export NS=retail-prod
AUTH=(-H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json")

# Overview (status + protected Namespace metadata + quota)
curl -sS -H "Authorization: Bearer $TOKEN" "$EDGE/api/v1/namespaces/$NS/overview" | jq .

# Create/apply a Backend (same shape as the Kubernetes object)
curl -sS -X POST "${AUTH[@]}" "$EDGE/api/v1/namespaces/$NS/resources/backends" -d '{
  "apiVersion": "gateway.envoyproxy.io/v1alpha1",
  "kind": "Backend",
  "metadata": {"name": "portal-origin"},
  "spec": {
    "endpoints": [{"fqdn": {"hostname": "portal.origin.example.net", "port": 443}}],
    "tls": {"sni": "portal.origin.example.net", "wellKnownCACertificates": "System"}
  }
}'

# List / delete
curl -sS -H "Authorization: Bearer $TOKEN" "$EDGE/api/v1/namespaces/$NS/resources/backends"
curl -sS -X DELETE -H "Authorization: Bearer $TOKEN" \
  "$EDGE/api/v1/namespaces/$NS/resources/backends/portal-origin"
```

For browser-session curl usage, pass the session cookie and include the CSRF
token from `/api/session` on POST/PUT/DELETE.

## Full sandbox

Run `docker compose up --build` from the repository root for a full local stack:
the official k3s server directly in Docker Compose with native
kube-apiserver OIDC against Keycloak, Cilium, pinned Gateway API, Envoy Gateway,
cert-manager, Kyverno, Capsule, the platform foundation, Namespace initializer
controller and seeded Tenant resources, plus the real
`edge-session-service` and this Next.js Portal/Admin GUI. Open
`http://localhost:3000`, `http://localhost:3000/admin` and
`http://localhost:4466` (Headlamp Kubernetes view); demo Keycloak users are
`admin/admin` (platform admin), `editor/editor` (retail editor) and
`viewer/viewer` (retail viewer). See
[`../sandbox/README.md`](../sandbox/README.md) for architecture, sandbox
substitutions/limitations and cleanup.

## Next.js web GUI

The frontend lives in [`portal/`](../portal/README.md). It uses Next.js App
Router, Tailwind CSS v4, and shadcn/ui components (Base UI "base-nova" style),
with no external CDN scripts or fonts at runtime.

Open `https://<portal-host>/`:

1. **Authenticate** with OIDC (**Sign in with OIDC**) or paste a short-lived
   bearer token (kept in tab `sessionStorage`).
2. **Load a Tenant Namespace** (for example `retail-prod`). The last Namespace
   is remembered in `localStorage` and the `?namespace=` query parameter.
3. Review:
   - **Summary cards**: Backends, listeners (shared ListenerSets vs dedicated
     Gateways), routes, Certificates/Issuers and egress policies;
   - **Namespace quota** usage bars from `ResourceQuota` hard/used values;
   - **Protected metadata and rights**: `metadata-ready`, org/region, Tenant
     labels, entitlements, zones and any initializer metadata error;
   - warnings when an individual CRD/list is unavailable or forbidden.
4. Use tabs to manage:
   - **Backends**: FQDN/port/SNI, System roots or a custom CA ConfigMap;
   - **Issuers** and **Certificates**: team-owned cert-manager TLS lifecycle
     (self-signed, ACME and CA forms; use JSON for advanced ACME solvers);
   - **ListenerSets**: shared Gateway listener (listener name auto
     `<namespace>-<name>`, local TLS Secret, hostname inside Tenant zones);
   - **Gateways**: dedicated Gateway (entitled class, local Secret, no
     infrastructure overrides);
   - **Routes**: HTTPRoute with explicit local parent/sectionName, hostname,
     optional 1–60s request timeout and 1–4 weighted Backends;
   - **Egress policies**: `CiliumNetworkPolicy` allow rules for dedicated
     Gateway proxy egress (DNS + origin FQDNs/port). The controller-owned
     `edge-default-deny-egress` is shown as **Protected** and has no
     edit/delete actions in the GUI.
   - **Events**: recent Kubernetes Events in the Namespace from Gateway API,
     Envoy Gateway, cert-manager and other controllers, with Warning filtering,
     involved object, reason, message, count, last seen and source. Warning
     events are also summarised above the tabs.
5. **New** opens a form dialog for the active tab. **Apply YAML** opens a raw
   YAML editor with an example object. Every non-protected row has **Edit YAML**
   (server-side apply with conflict reporting) and **Delete** (confirmation
   dialog). Errors from Kubernetes/Kyverno are shown inside the dialog or as an
   alert without leaking tokens.

The GUI does not create/read Secrets through the generic API; create Issuer
credentials or custom TLS Secrets with `kubectl` (or let cert-manager create the
Certificate Secret). It also does not create DNS records — point team DNS at the
Gateway `status.addresses` shown on the Gateways tab or via kubectl.

## Security properties

- Browser auth uses OIDC authorization code + PKCE + state + nonce, server-side
  refresh tokens, Secure HttpOnly SameSite cookies; CSRF is required for
  mutating cookie-authenticated API calls.
- API calls use only the caller's token against the fixed Kubernetes API server;
  no impersonation/forwarding headers pass through.
- The Next.js proxy forwards `/api/*` and `/auth/*` server-side to the configured
  backend origin, preserves Host/Origin, and does not expose `BACKEND_ORIGIN` or
  any OIDC secret to the browser. It does not log or persist bearer tokens.
- The resource whitelist excludes Secrets, RBAC, workloads, ClusterIssuers and
  cert-manager internal resources; Kubernetes authorization and Kyverno
  validation still apply to every call.
- The frontend has no external script/font/CDN dependencies and relies on React
  escaping rather than injecting HTML from Kubernetes objects. Bearer tokens are
  stored only in `sessionStorage` and cleared with **Clear** or when the tab
  closes.

## Configuration and deployment

### Session/API service

The existing session service environment variables apply (`OIDC_ISSUER`,
`OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URL`, `KUBE_API_URL`,
`KUBE_CA_FILE`, `KUBE_TOKEN_SOURCE`, etc.). `KUBE_API_URL`/`KUBE_CA_FILE` must
be configured for the API and GUI to read/write Kubernetes; without them the
API returns `503 kubernetes_api_not_configured`. The Go service no longer embeds
a GUI; `/` returns 404 there.

### Next.js frontend

```bash
cd portal
npm ci
npm run build
BACKEND_ORIGIN=http://edge-session-service.edge-portal-system.svc.cluster.local:8084 \
  HOSTNAME=0.0.0.0 PORT=3000 npm start
```

`BACKEND_ORIGIN` defaults to `http://127.0.0.1:8084` for local development. The
Next.js server must be able to reach the session service; browsers only need
the public portal hostname. Terminate TLS at the same-origin ingress/reverse
proxy, route `/` to the Next.js app, and keep `/api/*` and `/auth/*` on the same
origin (through the Next.js proxy or directly to the Go service with
`Host`/`Origin` preserved). Set `OIDC_REDIRECT_URL` to
`https://<portal-host>/auth/callback`.

Reference backend deployment: `optional/session-service/`. Frontend container
build: `portal/Dockerfile`.
