# Edge Platform Portal — Next.js frontend

Next.js (App Router) web frontend for the regional Edge Platform Portal, built
with Tailwind CSS v4 and shadcn/ui (Base UI primitives). It talks only to the
Go session/Portal API service (`cmd/edge-session-service`); there is no portal
database and no shared administrator credential.

## What it does

- OIDC sign-in through `/auth/login` (authorization code + PKCE, server-side
  refresh tokens, HttpOnly session cookie) or an explicit short-lived Kubernetes
  bearer token kept in the tab's `sessionStorage`.
- Tenant Namespace overview: `metadata-ready`, protected Tenant
  labels/annotations (entitlements, zones, discovery), initializer errors and
  `ResourceQuota` usage bars.
- Tabs and tables for Backends, Issuers, Certificates, ListenerSets, Gateways,
  HTTPRoutes and Cilium egress policies, including status badges and Gateway
  addresses.
- shadcn/ui forms for creating each supported resource (HTTPRoute supports 1–4
  weighted Backends and a request timeout; egress policy supports DNS + FQDN
  allow rules).
- Raw YAML **Apply**, **Edit YAML** and **Delete** using Kubernetes server-side
  apply as the signed-in user (`fieldManager=edge-portal`, `force=false`).
  Conflicts and Kyverno admission errors are shown in the dialog. The
  controller-owned `edge-default-deny-egress` baseline is protected in the UI.
- Kubernetes Events tab with warning filtering, involved object, reason,
  message, count, last seen and source (for example invalid listeners or
  certificate issuance errors); Warning events are also summarised above the
  tabs.
- Session refresh/sign-out; cookie-authenticated mutations send `X-CSRF-Token`.
  Bearer-token requests use `Authorization: Bearer` and skip CSRF.
- **Admin console** at `/admin` (for identities with the platform admin RBAC):
  create/edit/delete Capsule Tenants and origin CA source ConfigMaps and view
  shared Gateways, GatewayClasses and shared-pool egress read-only. Entitlement
  options are derived from the exposure/entitlement labels on those live
  resources; admin writes use server-side apply as the signed-in identity.
- Secrets are intentionally not exposed by the Portal API or GUI. Create
  Issuer/TLS Secrets with `kubectl` or let cert-manager create the Certificate
  Secret.

## Architecture

```text
browser ── same origin ──▶ Next.js (this app, :3000)
                              ├── /, /_next/*          Next.js UI
                              ├── /api/*               proxy (Host + Origin preserved)
                              └── /auth/*              proxy (Host + Origin preserved)
                                        │
                                        ▼
                              edge-session-service (:8084)
                              ├── OIDC session + CSRF
                              ├── /api/v1/* Portal API
                              └── forwards only the caller's token to the fixed
                                  regional Kubernetes API server
```

The App Router route handlers at `src/app/api/[...path]/route.ts` and
`src/app/auth/[...path]/route.ts` proxy requests server-side to
`BACKEND_ORIGIN`. They deliberately preserve the browser-visible `Host` and
`Origin` headers so the Go service's same-origin CSRF check compares the public
portal host correctly and cookies/redirects remain same-origin. `Set-Cookie` and
`Location` headers are passed through unchanged.

If you prefer to route `/api/*` and `/auth/*` directly to the Go service at your
ingress instead, that also works as long as the public `Host`/`Origin` are
preserved and everything shares the portal origin.

## Full sandbox

The repository root includes a one-command full sandbox:

```bash
docker compose up --build
```

It runs the official k3s server directly in Docker Compose with native
kube-apiserver OIDC against Keycloak, plus Cilium, Gateway API, Envoy Gateway,
cert-manager, Kyverno, Capsule, the platform foundation, the Namespace
initializer controller, the real `edge-session-service` and this
Next.js Portal/Admin GUI. Demo Keycloak users are `admin/admin`, `editor/editor`
and `viewer/viewer`; open <http://localhost:3000>,
<http://localhost:3000/admin> and <http://localhost:4466> (Headlamp).
See [`../sandbox/README.md`](../sandbox/README.md).

## Local development

Requirements: Node.js `>=20.9` (tested with Node 20.17) and npm.

```bash
# Terminal 1: run the Go session/API service (default LISTEN_ADDR :8084)
cd ..
make build
./bin/edge-session-service   # with OIDC_* and KUBE_* env configured

# Terminal 2: run the frontend
cd portal
cp .env.example .env.local   # BACKEND_ORIGIN=http://127.0.0.1:8084
npm install
npm run dev                  # http://localhost:3000
```

Open `http://localhost:3000`. The OIDC redirect URL configured on the Go
service must point at the public portal origin's `/auth/callback` (for example
`http://localhost:3000/auth/callback` in development or
`https://portal.paris.edge.example.com/auth/callback` in production). Set
`SECURE_COOKIES=false` only for local HTTP development as allowed by the Go
service.

### Environment

| Variable | Default | Purpose |
|---|---|---|
| `BACKEND_ORIGIN` | `http://127.0.0.1:8084` | Server-side origin of `edge-session-service` used by the `/api/*` and `/auth/*` proxy handlers. |
| `PORT` | `3000` | Next.js listen port for `npm start`/`npm run dev`. |

The `/guide` route renders the repository `guide/` markdown folder. In the full
sandbox Compose mounts `./guide` at `/app/guide` and sets `GUIDE_DIR`; for local
development the server automatically looks for `guide/` in the Portal directory or
one level above (the repository root). Set `GUIDE_DIR` if your deployment mounts the
guide elsewhere. No secrets are needed by the Next.js app. OIDC client secrets, the
Kubernetes CA and session state live in the Go service.

## Scripts

```bash
npm run dev      # development server (Turbopack)
npm run build    # production build
npm start        # serve the production build
npm run lint     # ESLint (Next.js core-web-vitals + TypeScript)
```

## Production

```bash
npm ci
npm run build
BACKEND_ORIGIN=http://edge-session-service.edge-portal-system.svc.cluster.local:8084 \
  HOSTNAME=0.0.0.0 PORT=3000 npm start
```

Terminate TLS at the ingress for the portal hostname, route `/` to this app and
keep `/api/*` and `/auth/*` on the same origin (either through this app's proxy
or directly to the Go service with preserved `Host`/`Origin`). See
[`docs/portal-api.md`](../docs/portal-api.md) for the full API, auth and
security contract, and [`optional/session-service/`](../optional/session-service/)
for the backend deployment.

### Container image

```bash
cd portal
docker build -t edge-portal:0.1.0 .
docker run --rm -p 3000:3000 \
  -e BACKEND_ORIGIN=http://host.docker.internal:8084 \
  edge-portal:0.1.0
```

The Dockerfile runs the Next.js server as a non-root user on Node 22 Alpine.

## Source layout

```text
src/app/layout.tsx                     fonts, metadata, Sonner toaster
src/app/page.tsx                       renders PortalApp
src/app/api/[...path]/route.ts         proxy to Go service (/api/*)
src/app/auth/[...path]/route.ts        proxy to Go service (/auth/*)
src/components/portal/portal-app.tsx   auth, namespace loading, header, dialogs
src/components/portal/overview.tsx     summary cards, quota, protected metadata
src/components/portal/resource-workspace.tsx  tabs, tables, empty/error states
src/components/portal/resource-dialogs.tsx    create forms + raw YAML dialogs
src/components/portal/status-badge.tsx status pill for Gateway/cert conditions
src/components/ui/                     shadcn/ui components (Base UI "base-nova")
src/lib/guide.ts                       reads guide/manifest.json and markdown files (server only)
src/components/portal/guide-shell.tsx  /guide page shell, sidebar and markdown renderer
src/app/guide/                         /guide and /guide/[slug] routes
src/lib/portal.ts                      API client, types, summaries, templates
src/lib/backend-proxy.ts               Host/Origin-preserving reverse proxy
```
