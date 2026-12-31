# Optional browser session / Portal service

`cmd/edge-session-service` / `internal/session` implements the optional platform
HTTP service from section 3. It handles browser sign-in, callback, session
status/renewal, sign-out, the same-origin Kubernetes reverse proxy and the Portal
JSON API (`/api/v1/*`). The browser GUI is the separate Next.js app in
[`portal/`](../portal/README.md) (App Router, Tailwind CSS, shadcn/ui), served
at the same portal origin and proxying `/api/*` and `/auth/*` to this service
with `Host`/`Origin` preserved. The Go service holds no routing payload,
manifest renderer, release database or load-balancer CRUD state; API writes are
server-side applies directly to Kubernetes as the signed-in user. See
[`portal-api.md`](portal-api.md) for the API endpoints, authentication modes,
curl examples and GUI guide.

## Endpoints

| Method and path | Purpose |
|---|---|
| `GET /healthz`, `GET /readyz` | Liveness/readiness |
| `GET /auth/login?return_to=/local/path` | Create one-time login transaction, set short-lived HttpOnly/Secure/SameSite=Lax transaction cookie, redirect to OIDC authorization endpoint with state, nonce and S256 PKCE challenge |
| `GET /auth/callback` | Validate cookie-bound single-use state, redeem code with PKCE verifier, verify ID-token signature/issuer/audience/expiry/nonce, create server-side session, set session cookie, redirect only to a safe local path |
| `GET /api/session` | Return `authenticated`, identity/group claims, session/token expiry and session-bound CSRF token. Never returns access, refresh or ID tokens |
| `POST /api/session/refresh` | Require session cookie, `X-CSRF-Token` and same-origin, refresh tokens server-side, rotate refresh token, extend session |
| `POST /auth/logout` | Require session + CSRF, delete server-side session, clear cookie |
| `/k8s/*` | Authenticated same-origin reverse proxy to the fixed regional Kubernetes API server |
| `/api/v1/*` | Portal JSON API for the Next.js GUI and bearer-token clients; see [`portal-api.md`](portal-api.md) |

## Security properties

- **Authorization code + PKCE, state, nonce:** the transaction ID is held in a
  short-lived HttpOnly Secure SameSite=Lax cookie; state, nonce and PKCE verifier
  are stored server-side and consumed once. A callback without the matching
  cookie, with the wrong state, replay, or with an ID-token nonce mismatch is
  rejected.
- **Server-side refresh credentials:** refresh tokens are stored only in the
  server-side session store and never sent to the browser. If a provider omits
  `id_token` on refresh, existing verified claims are preserved while tokens
  rotate.
- **Cookies:** session and transaction cookies are `Secure`, `HttpOnly`,
  `SameSite=Lax`; transaction cookie is scoped to `/auth`; session cookie to `/`.
- **CSRF:** refresh, logout, Portal API mutations and proxy mutations require
  the per-session `X-CSRF-Token` header (constant-time compare); cross-origin
  `Origin`/`Referer` is rejected. Bearer-authenticated Portal API calls do not
  use cookies and do not require CSRF. The cookie is not accepted as a CSRF
  token.
- **Fixed Kubernetes target:** the proxy target, CA and transport are built at
  startup; no request headers can change them. Incoming `Authorization`,
  `Cookie`, `Impersonate-*`, `X-Remote-*`, `X-Forwarded-*`, `Forwarded`,
  `X-Real-IP`, `Proxy-Authorization`, `X-Original-URL`, `X-Rewrite-URL` and
  Connection-nominated spoofed headers are stripped. The proxy sets only
  `Authorization: Bearer <short-lived per-user token>` and the fixed API Host.
- **Per-user identity:** requests are never performed as a shared administrator.
  The configured token source is either the session access token or ID token;
  the OIDC client/provider must be configured so that token is accepted by the
  regional Kubernetes API server for the user's stable subject/groups (for
  example an API audience-scoped access token or token exchange performed by
  the IdP). Refresh occurs server-side before expiry or on proxy use; refresh
  failure never falls back to another identity.
- **Watches/cancellation:** `FlushInterval: -1`, no server `WriteTimeout` and
  request-context propagation preserve watch streaming and cancellation/errors.
- **No tenant data in logs:** authentication failures log provider error
  categories only; tokens and cookies are never logged.

## Configuration

Environment variables (or equivalent flags; environment is preferred for
secrets):

| Variable | Flag | Description |
|---|---|---|
| `LISTEN_ADDR` | `--listen-addr` | Listen address, default `:8084` |
| `OIDC_ISSUER` | `--issuer` | HTTPS OIDC issuer with discovery |
| `OIDC_CLIENT_ID` | `--client-id` | OIDC client ID |
| `OIDC_CLIENT_SECRET` | `--client-secret` | Prefer env; confidential client secret |
| `OIDC_REDIRECT_URL` | `--redirect-url` | Exact `/auth/callback` URL |
| `OIDC_SCOPES` | `--scopes` | Comma-separated, default `openid,profile,email,offline_access` |
| `POST_LOGIN_PATH` | `--post-login-path` | Local path after sign-in, default `/` |
| `SECURE_COOKIES` | `--secure-cookies` | Default `true`; cannot be disabled outside `ALLOW_INSECURE_ISSUER` local development |
| `KUBE_API_URL` | `--kube-api-url` | Fixed regional API URL; empty disables the proxy and Portal API |
| `KUBE_CA_FILE` | `--kube-ca-file` | CA bundle for API server |
| `KUBE_TOKEN_SOURCE` | `--kube-token-source` | `access_token` (default) or `id_token` |
| `ALLOW_INSECURE_ISSUER`, `ALLOW_INSECURE_KUBE_API` | flags | Disposable local tests only |

Example:

```bash
export OIDC_ISSUER=https://idp.example.com/realms/retail
export OIDC_CLIENT_ID=edge-portal
export OIDC_CLIENT_SECRET=... # from secret manager, never Git
export OIDC_REDIRECT_URL=https://portal.paris.edge.example.com/auth/callback
export KUBE_API_URL=https://api.paris.edge.example.com:6443
export KUBE_CA_FILE=/etc/edge/kube-ca/ca.crt
export KUBE_TOKEN_SOURCE=access_token
./bin/edge-session-service
```

## Deployment notes and limitations

A reference Deployment/Service/ConfigMap manifest is in `optional/session-service/`.
It disables service-account token automounting and expects the OIDC client secret
out-of-band as `edge-session-service-oidc`; pin the image by digest and replace
placeholder OIDC/Kubernetes URLs before applying.

- The reference store is concurrency-safe in-memory with expiry cleanup on
  writes. For multiple replicas, use session affinity and a shared store that
  preserves opaque cookies, server-side refresh tokens and one-time transaction
  semantics; do not move refresh tokens into browser-readable storage.
- The Next.js frontend (`portal/`) is stateless and needs only `BACKEND_ORIGIN`
  pointing at this service. It reads Namespace overviews and resource lists via
  `/api/v1/*`, shows protected Namespace metadata/quota, host, listener, Gateway
  address, certificate status and failure reasons, and writes with server-side
  apply (`fieldManager=edge-portal`, `force=false`) so conflicts and admission
  errors are surfaced instead of force-applied. DNS remains team-managed.
- The session service is optional: CLI access with independent short-lived OIDC
  credentials works during a portal outage.
