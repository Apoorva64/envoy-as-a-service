# Edge Platform feature checklist

Status: `[x]` = implemented, available in the Portal/Admin UI or API, and documented
with an example or tutorial in this repository. `[ ]` = intentionally not provided,
read-only/GitOps-owned, or out of scope by design.

See also the task-oriented [guide](guide/README.md), rendered on the Portal site at
`/guide`, the per-feature ALB capability documentation at `/guide/features`
(generated from [alb-featires.md](alb-featires.md) into `guide/features/`), and the
full tenant reference in [docs/user-guide.md](docs/user-guide.md).

## 1. Identity, authentication and access

- [x] **OIDC browser sign-in** — authorization code + PKCE, state/nonce, server-side
  refresh tokens, HttpOnly/SameSite cookies, refresh and sign-out.
  **Docs:** [guide/README.md](guide/README.md), [docs/session-service.md](docs/session-service.md)
  **Example:** [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md) (`admin`/`editor`/`viewer` sign-in)
- [x] **Kubernetes bearer-token access** — short-lived token in the UI (`sessionStorage`)
  or `Authorization: Bearer` for API/CLI; bearer requests skip CSRF and are never
  stored server-side.
  **Docs:** [docs/portal-api.md](docs/portal-api.md), [guide/api-automation.md](guide/api-automation.md)
  **Example:** [guide/api-automation.md](guide/api-automation.md) (`curl /api/v1/me` and token command)
- [x] **Native k3s OIDC against Keycloak** — kube-apiserver validates Keycloak tokens
  natively (`oidc:` username prefix, group claim, HTTPS issuer CA); no token-webhook shim.
  **Docs:** [sandbox/README.md](sandbox/README.md), [docs/installation.md](docs/installation.md)
  **Example:** [sandbox/keycloak/edge-realm.json](sandbox/keycloak/edge-realm.json), [docker-compose.yml](docker-compose.yml)
- [x] **Per-user Kubernetes credential forwarding** — every Portal/Admin read and write
  runs as the caller's Kubernetes identity; no shared administrator credential exists.
  **Docs:** [docs/session-service.md](docs/session-service.md), [docs/portal-api.md](docs/portal-api.md)
  **Example:** [guide/api-automation.md](guide/api-automation.md), [internal/session/portal.go](internal/session/portal.go)
- [x] **RBAC roles for team/admin separation** — `edge-editor`,
  `dedicated-gateway-editor`, `edge-viewer`, `edge-platform-admin` and `kyverno-edge-reader`.
  **Docs:** [docs/user-guide.md](docs/user-guide.md), [guide/README.md](guide/README.md)
  **Example:** [foundation/paris/tenant-rbac.yaml](foundation/paris/tenant-rbac.yaml), [foundation/paris/platform-admin-rbac.yaml](foundation/paris/platform-admin-rbac.yaml)
- [x] **Admin access gate** — admin overview requires cluster-scoped Kubernetes reads;
  Tenant members/viewers receive 403 before any admin data is returned.
  **Docs:** [guide/platform-admin.md](guide/platform-admin.md)
  **Example:** [guide/tenant-viewer.md](guide/tenant-viewer.md) (viewer denied `/admin`)
- [x] **No Secrets/RBAC/workloads/ClusterIssuer exposure in the Portal API** — generic
  API has a fixed resource whitelist and rejects other kinds.
  **Docs:** [docs/portal-api.md](docs/portal-api.md), [guide/README.md](guide/README.md)
  **Example:** [internal/session/portal.go](internal/session/portal.go) (`portalResources`)
- [ ] **Shared administrator kubeconfig/token in the Portal** — deliberately not used.
  **Docs:** [docs/session-service.md](docs/session-service.md)

## 2. Platform administrator flows (Admin console)

- [x] **Admin console overview and resource graph** — Tenants, Tenant Namespaces,
  shared Gateways, shared egress, origin CAs, GatewayClasses, warnings and topology.
  **Docs:** [guide/platform-admin.md](guide/platform-admin.md), [portal/README.md](portal/README.md)
  **Example:** [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md) (admin walkthrough)
- [x] **Create a Capsule Tenant** — form with quota, region, owner groups/roles, viewer
  groups, allowed DNS zones and entitlement switches; server-side apply with duplicate
  name warning/disabled Create.
  **Docs:** [guide/platform-admin.md](guide/platform-admin.md)
  **Example:** [tenants/paris/retail/tenant.yaml](tenants/paris/retail/tenant.yaml), [sandbox/bootstrap/manifests/07-tenant-finance.yaml](sandbox/bootstrap/manifests/07-tenant-finance.yaml)
- [x] **Edit Tenant YAML safely** — fixed `metadata.name` while editing, warning and
  disabled submit on rename, update entitlements/zones/quota/owners via SSA.
  **Docs:** [guide/platform-admin.md](guide/platform-admin.md)
  **Example:** [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md) (edit `sandbox-demo`)
- [x] **Delete a Capsule Tenant** — confirmation, finalizer-aware polling, Namespaces
  preserved and initializer reports missing Tenant.
  **Docs:** [guide/platform-admin.md](guide/platform-admin.md)
  **Example:** [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md) (delete `sandbox-demo`)
- [x] **Origin CA trust management** — create/edit/delete certificate-only `ca.crt`
  ConfigMaps in `edge-platform-system`, tenant-labelled; initializer replicates copies
  into Tenant Namespaces; private keys/extra keys rejected.
  **Docs:** [guide/platform-admin.md](guide/platform-admin.md), [docs/user-guide.md](docs/user-guide.md)
  **Example:** [tenants/paris/retail/origin-ca-staff.yaml](tenants/paris/retail/origin-ca-staff.yaml), [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md)
- [x] **Admin Apply YAML with create/replace warnings** — warns “create new” vs
  “update existing” for Tenant and Origin CA sources; server-side apply, conflict
  reporting.
  **Docs:** [guide/platform-admin.md](guide/platform-admin.md), [docs/portal-api.md](docs/portal-api.md)
  **Example:** [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md) (Apply YAML warning demo)
- [x] **Read-only shared Gateways, GatewayClasses and shared-pool egress** — visible in
  Admin **Gateways & egress**; deliberately not writable from the UI.
  **Docs:** [guide/platform-admin.md](guide/platform-admin.md)
  **Example:** [foundation/paris/shared-gateways.yaml](foundation/paris/shared-gateways.yaml), [foundation/paris/gatewayclasses.yaml](foundation/paris/gatewayclasses.yaml), [foundation/paris/network/cilium-egress.yaml](foundation/paris/network/cilium-egress.yaml)
- [x] **Open any Tenant Namespace in the Portal** — Namespaces tab jumps to the tenant
  Namespace view as the admin identity for resources, graph and Events.
  **Docs:** [guide/platform-admin.md](guide/platform-admin.md)
  **Example:** [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md)
- [x] **GitOps label-driven entitlements and static reserved hostnames** — no policy
  ConfigMap: shared Gateways/GatewayClasses labels map exposure → entitlement; reserved
  hostnames live in the three Kyverno hostname policies.
  **Docs:** [docs/installation.md](docs/installation.md), [docs/kyverno-policies.md](docs/kyverno-policies.md), [guide/platform-admin.md](guide/platform-admin.md)
  **Example:** [foundation/paris/shared-gateways.yaml](foundation/paris/shared-gateways.yaml), [foundation/paris/kyverno/12-dedicated-gateway.yaml](foundation/paris/kyverno/12-dedicated-gateway.yaml)
- [ ] **Editing shared Gateways/GatewayClasses/reserved hostnames from the Admin UI** —
  read-only; changes go through reviewed GitOps/admin manifests.
  **Docs:** [guide/platform-admin.md](guide/platform-admin.md)

## 3. Tenant onboarding and Namespace initialization

- [x] **Self-service Tenant Namespace creation through Capsule** — Tenant owner creates
  a human-readable Namespace (for example `retail-prod`) with only
  `capsule.clastix.io/tenant`; Capsule validates quota, sets ownerRef and binds roles.
  **Docs:** [guide/tenant-owner.md](guide/tenant-owner.md), [docs/user-guide.md](docs/user-guide.md)
  **Example:** [sandbox/bootstrap/manifests/08-team-namespaces.yaml](sandbox/bootstrap/manifests/08-team-namespaces.yaml), [guide/tenant-owner.md](guide/tenant-owner.md) (`namespace.yaml` + `kubectl wait`)
- [x] **Namespace initializer metadata** — derives organization/region/entitlement
  labels and zones/discovery annotations from Tenant + live shared
  Gateway/GatewayClass labels; sets `metadata-ready=true`, surfaces `metadata-error`.
  **Docs:** [docs/user-guide.md](docs/user-guide.md), [guide/tenant-owner.md](guide/tenant-owner.md)
  **Example:** [internal/platform/namespace_reconciler.go](internal/platform/namespace_reconciler.go), [sandbox/bootstrap/manifests/08-team-namespaces.yaml](sandbox/bootstrap/manifests/08-team-namespaces.yaml)
- [x] **Baseline ResourceQuota** — Gateways 0/2, HTTPRoutes 50, ListenerSets 0/10,
  Backends 20, Certificates 10, Issuers 10 based on Tenant entitlements.
  **Docs:** [docs/user-guide.md](docs/user-guide.md), [guide/tenant-owner.md](guide/tenant-owner.md)
  **Example:** [internal/platform/namespace_reconciler.go](internal/platform/namespace_reconciler.go) (`ensureBaselineQuota`)
- [x] **Baseline NetworkPolicy and Cilium default-deny egress** —
  `NetworkPolicy/default-deny-all` excludes Envoy proxy pods;
  `CiliumNetworkPolicy/edge-default-deny-egress` uses valid `egress: [{}]` and reports
  Cilium `Valid: True`.
  **Docs:** [docs/network-enforcement.md](docs/network-enforcement.md), [docs/user-guide.md](docs/user-guide.md)
  **Example:** [sandbox/bootstrap/manifests/09-demo-resources.yaml](sandbox/bootstrap/manifests/09-demo-resources.yaml), [internal/platform/namespace_reconciler.go](internal/platform/namespace_reconciler.go) (`ensureDefaultDenyEgressPolicy`)
- [x] **Origin CA replication into Tenant Namespaces** — admin source ConfigMaps are
  copied to every Namespace of the selected Tenant and removed when deleted.
  **Docs:** [docs/user-guide.md](docs/user-guide.md), [guide/platform-admin.md](guide/platform-admin.md)
  **Example:** [tenants/paris/retail/origin-ca-staff.yaml](tenants/paris/retail/origin-ca-staff.yaml), [internal/platform/namespace_reconciler.go](internal/platform/namespace_reconciler.go) (`ensureOriginCACopies`)
- [x] **Namespace metadata read access** — resourceNames-limited ClusterRole/Binding
  lets Tenant members `get` only their Namespace metadata for Kyverno lookups.
  **Docs:** [docs/user-guide.md](docs/user-guide.md), [docs/kyverno-policies.md](docs/kyverno-policies.md)
  **Example:** [internal/platform/namespace_reconciler.go](internal/platform/namespace_reconciler.go) (`ensureMetadataViewerAccess`)

## 4. Tenant Portal UI (editors, owners, viewers)

- [x] **Tenant Namespace overview** — summary cards, quota usage bars, protected
  metadata/rights, initializer warnings, warning-Event summary.
  **Docs:** [guide/tenant-viewer.md](guide/tenant-viewer.md), [portal/README.md](portal/README.md)
  **Example:** [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md) (load `retail-prod`)
- [x] **Tenant aggregate view** — across readable Namespace(s): counts, per-Namespace
  cards, quotas, event/warning summary, topology graph.
  **Docs:** [guide/tenant-owner.md](guide/tenant-owner.md), [guide/tenant-viewer.md](guide/tenant-viewer.md)
  **Example:** [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md)
- [x] **Resource tabs and tables with status badges** — Backends, Issuers, Certificates,
  ListenerSets, Gateways, HTTPRoutes, Egress policies; Gateway/HTTPRoute/certificate
  status conditions and CNP Valid condition.
  **Docs:** [guide/tenant-editor.md](guide/tenant-editor.md), [guide/tenant-viewer.md](guide/tenant-viewer.md)
  **Example:** [portal/src/components/portal/resource-workspace.tsx](portal/src/components/portal/resource-workspace.tsx)
- [x] **Create forms for supported resources** — Backend, Issuer, Certificate,
  ListenerSet, dedicated Gateway, HTTPRoute (1–4 weighted Backends, timeout 1–60s),
  dedicated egress CiliumNetworkPolicy (DNS + xDS + FQDN allow rules); duplicate name
  warnings disable Create.
  **Docs:** [guide/tenant-editor.md](guide/tenant-editor.md), [guide/dedicated-gateway-editor.md](guide/dedicated-gateway-editor.md)
  **Example:** [portal/src/components/portal/resource-dialogs.tsx](portal/src/components/portal/resource-dialogs.tsx)
- [x] **Raw YAML Apply / Edit / Delete with server-side apply** — `fieldManager=edge-portal`,
  `force=false`, 409 conflict reporting, admission errors shown verbatim; YAML (JSON
  accepted as YAML) and inline JSON details.
  **Docs:** [guide/tenant-editor.md](guide/tenant-editor.md), [docs/portal-api.md](docs/portal-api.md)
  **Example:** [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md) (Edit YAML and Apply YAML demos)
- [x] **Safe YAML create/replace and fixed-name warnings** — Apply YAML warns create vs
  replace; Edit YAML blocks `metadata.name`/`metadata.namespace` changes; New forms
  detect duplicates; protected default-deny row has no edit/delete actions.
  **Docs:** [guide/README.md](guide/README.md), [guide/tenant-owner.md](guide/tenant-owner.md)
  **Example:** [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md) (rename warning, Apply YAML warning, duplicate New name)
- [x] **Kubernetes Events tab** — Namespace Events with Type, Reason, involved object,
  message, count, last seen, source; All/Warnings filter; warning summary above tabs.
  **Docs:** [guide/troubleshooting.md](guide/troubleshooting.md), [docs/portal-api.md](docs/portal-api.md)
  **Example:** [guide/tenant-viewer.md](guide/tenant-viewer.md), [portal/src/components/portal/events-table.tsx](portal/src/components/portal/events-table.tsx)
- [x] **Topology resource graph and netflow** — dagre layout, pan/zoom, node inspector
  with status/details/connections, flow vs reference links, blocked egress paths, React
  Flow stylesheet loaded.
  **Docs:** [guide/tenant-owner.md](guide/tenant-owner.md), [guide/tenant-viewer.md](guide/tenant-viewer.md)
  **Example:** [portal/src/lib/topology.ts](portal/src/lib/topology.ts), [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md)
- [x] **In-product Guide** — `/guide` and `/guide/[slug]` routes render the `guide/`
  markdown folder with role-grouped sidebar, Markdown/GFM tables/code blocks, prev/next
  navigation and a Guide nav link.
  **Docs:** [portal/README.md](portal/README.md), [guide/README.md](guide/README.md)
  **Example:** [guide/manifest.json](guide/manifest.json), [portal/src/components/portal/guide-shell.tsx](portal/src/components/portal/guide-shell.tsx)
- [x] **Read-only viewer experience** — viewers can inspect overview, graph, tables and
  Events; attempted writes return Kubernetes 403; Admin console denied.
  **Docs:** [guide/tenant-viewer.md](guide/tenant-viewer.md)
  **Example:** [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md) (viewer flow)

## 5. TLS, routing and DNS lifecycle

- [x] **Team-owned cert-manager Issuer and Certificate** — local namespaced Issuer only
  (ClusterIssuer references denied), Certificate `secretName` and DNS names; self-signed,
  ACME HTTP-01 placeholder, CA Secret forms plus raw YAML/kubectl for advanced solvers.
  **Docs:** [guide/tenant-owner.md](guide/tenant-owner.md), [docs/user-guide.md](docs/user-guide.md)
  **Example:** [examples/team/retail-prod/shared/issuer-certificate.yaml](examples/team/retail-prod/shared/issuer-certificate.yaml), [examples/team/retail-prod/private/issuer-certificate.yaml](examples/team/retail-prod/private/issuer-certificate.yaml)
- [x] **Shared ListenerSet exposure** — delegate `shared-public` or `shared-private`
  listener; exact hostname inside Tenant zones/not reserved; TLS Terminate; local Secret;
  `allowedRoutes` Same HTTPRoute; listener name `<namespace>-<name>` auto-generated.
  **Docs:** [guide/tenant-owner.md](guide/tenant-owner.md), [docs/user-guide.md](docs/user-guide.md)
  **Example:** [examples/team/retail-prod/shared/listenerset.yaml](examples/team/retail-prod/shared/listenerset.yaml), [examples/team/retail-prod/private/listenerset.yaml](examples/team/retail-prod/private/listenerset.yaml)
- [x] **Backend external origin** — one static FQDN/port, SNI equal FQDN, verification
  enabled, System roots or admin-replicated CA ConfigMap; immutable destination/TLS;
  name reuse guarded.
  **Docs:** [guide/tenant-editor.md](guide/tenant-editor.md), [docs/user-guide.md](docs/user-guide.md)
  **Example:** [examples/team/retail-prod/shared/backend.yaml](examples/team/retail-prod/shared/backend.yaml), [examples/team/retail-prod/private/backend.yaml](examples/team/retail-prod/private/backend.yaml), [examples/team/retail-prod/dedicated/backend.yaml](examples/team/retail-prod/dedicated/backend.yaml)
- [x] **HTTPRoute rules** — explicit local parent/sectionName, exact listener hostname,
  PathPrefix/Exact matches, request timeout 1–60s, 1–4 weighted Backends, no filters or
  cross-namespace Backend refs.
  **Docs:** [guide/tenant-editor.md](guide/tenant-editor.md), [docs/user-guide.md](docs/user-guide.md)
  **Example:** [examples/team/retail-prod/shared/route.yaml](examples/team/retail-prod/shared/route.yaml), [examples/team/retail-prod/shared/canary-route.yaml](examples/team/retail-prod/shared/canary-route.yaml), [examples/team/retail-prod/dedicated/route.yaml](examples/team/retail-prod/dedicated/route.yaml)
- [x] **Dedicated Gateway** — entitled `edge-public`/`edge-private` GatewayClass, one
  exact-host HTTPS/443 listener, local Secret, no infrastructure/address/TLS overrides;
  Envoy Gateway `GatewayNamespace` mode places proxy pods in the Gateway Namespace.
  **Docs:** [guide/dedicated-gateway-editor.md](guide/dedicated-gateway-editor.md), [docs/user-guide.md](docs/user-guide.md)
  **Example:** [examples/team/retail-prod/dedicated/gateway.yaml](examples/team/retail-prod/dedicated/gateway.yaml)
- [x] **Team DNS pointing at Gateway addresses** — Portal/topology shows Gateway
  `status.addresses`; DNS remains team-managed; verification commands documented.
  **Docs:** [guide/tenant-owner.md](guide/tenant-owner.md), [docs/user-guide.md](docs/user-guide.md)
  **Example:** [guide/tenant-owner.md](guide/tenant-owner.md) (`curl --resolve` tutorial)
- [x] **Gateway API status display** — accepts/programmed/resolvedRefs conditions,
  including HTTPRoute `status.parents[].conditions` mapped to status badges.
  **Docs:** [guide/troubleshooting.md](guide/troubleshooting.md), [guide/tenant-owner.md](guide/tenant-owner.md)
  **Example:** [portal/src/lib/portal.ts](portal/src/lib/portal.ts) (`statusOf`), [sandbox/bootstrap/manifests/09-demo-resources.yaml](sandbox/bootstrap/manifests/09-demo-resources.yaml)

## 6. Egress and network enforcement

- [x] **Cilium default-deny egress baseline** — controller-owned
  `edge-default-deny-egress` selecting Envoy proxy pods with single empty rule
  `egress: [{}]`; status Valid True; protected from team edits/deletes.
  **Docs:** [docs/network-enforcement.md](docs/network-enforcement.md), [guide/dedicated-gateway-editor.md](guide/dedicated-gateway-editor.md)
  **Example:** [sandbox/bootstrap/manifests/09-demo-resources.yaml](sandbox/bootstrap/manifests/09-demo-resources.yaml), [tests/kyverno/fixture-project.yaml](tests/kyverno/fixture-project.yaml)
- [x] **Dedicated Gateway team egress allow rules** — CiliumNetworkPolicy selecting
  the dedicated proxy; DNS, xDS service `envoy-gateway-system/envoy-gateway:18000` and
  approved origin FQDN/port; additive policies; graph blocked/allow visualization.
  **Docs:** [guide/dedicated-gateway-editor.md](guide/dedicated-gateway-editor.md), [docs/network-enforcement.md](docs/network-enforcement.md)
  **Example:** [examples/team/retail-prod/dedicated/egress-policy.yaml](examples/team/retail-prod/dedicated/egress-policy.yaml), [sandbox/bootstrap/manifests/09-demo-resources.yaml](sandbox/bootstrap/manifests/09-demo-resources.yaml)
- [x] **Shared-pool administrator egress policies** — shared Gateway allowlists remain
  admin/GitOps-owned in platform namespaces; team-owned egress uses dedicated Gateways.
  **Docs:** [docs/network-enforcement.md](docs/network-enforcement.md), [guide/platform-admin.md](guide/platform-admin.md)
  **Example:** [foundation/paris/network/cilium-egress.yaml](foundation/paris/network/cilium-egress.yaml)
- [x] **Cluster-wide forbidden destination deny** — CiliumClusterwideNetworkPolicy
  blocks metadata/link-local/loopback/cluster CIDRs regardless of allow rules; regional
  firewall remains second layer.
  **Docs:** [docs/network-enforcement.md](docs/network-enforcement.md)
  **Example:** [foundation/paris/network/cilium-egress.yaml](foundation/paris/network/cilium-egress.yaml) (`edge-proxy-forbidden-destinations`)
- [x] **Cilium LB IPAM and L2 announcements in sandbox** — LoadBalancer addresses for
  shared/dedicated Gateways; k3s ServiceLB disabled.
  **Docs:** [sandbox/README.md](sandbox/README.md)
  **Example:** [sandbox/bootstrap/manifests/01-cilium-lb.yaml](sandbox/bootstrap/manifests/01-cilium-lb.yaml), [sandbox/bootstrap/cilium-values.yaml](sandbox/bootstrap/cilium-values.yaml)

## 7. Admission and policy guardrails

- [x] **Kyverno live admission validation** — 14 ValidatingPolicies with CEL live
  lookups, fail-closed webhook; covers Namespace labels, protected admin config,
  ListenerSets, dedicated Gateways, HTTPRoute parent/rules, Backend origin/TLS,
  Namespace metadata, forbidden extensions/workloads/RBAC, Cilium egress protection,
  Certificates, cert-manager internals and status writes.
  **Docs:** [docs/kyverno-policies.md](docs/kyverno-policies.md), [guide/troubleshooting.md](guide/troubleshooting.md)
  **Example:** [foundation/paris/kyverno/](foundation/paris/kyverno/), [tests/kyverno/fixture-project.yaml](tests/kyverno/fixture-project.yaml), [scripts/run-kyverno-smoke.sh](scripts/run-kyverno-smoke.sh)
- [x] **Kyverno cluster-scoped GatewayClass reads** — `kyverno-edge-cluster-reader`
  ClusterRole/Binding for the admission controller ServiceAccount; namespaced
  `kyverno-edge-reader` bound by Capsule in Tenant Namespaces; no Secret access.
  **Docs:** [docs/kyverno-policies.md](docs/kyverno-policies.md), [docs/installation.md](docs/installation.md)
  **Example:** [foundation/paris/kyverno-rbac.yaml](foundation/paris/kyverno-rbac.yaml), [foundation/paris/tenant-rbac.yaml](foundation/paris/tenant-rbac.yaml)
- [x] **Controller-owned baseline resources** — Namespace initializer creates/keeps
  quota, NetworkPolicy, Cilium baseline, CA copies, metadata role; Kyverno protects
  controller-owned resources and denies team tampering.
  **Docs:** [docs/user-guide.md](docs/user-guide.md), [docs/operations.md](docs/operations.md)
  **Example:** [internal/platform/namespace_reconciler.go](internal/platform/namespace_reconciler.go), [foundation/paris/kyverno/19-cilium-egress-policy.yaml](foundation/paris/kyverno/19-cilium-egress-policy.yaml)
- [ ] **Unreviewed Gateway API extensions / workloads / RBAC / ClusterIssuers** — denied
  in Tenant Namespaces by policy/RBAC by design.
  **Docs:** [docs/kyverno-policies.md](docs/kyverno-policies.md)

## 8. API, events and automation

- [x] **Portal namespace overview API** — namespace object, ResourceQuota, resource
  collections, Kubernetes Events, per-resource error/warning isolation.
  **Docs:** [docs/portal-api.md](docs/portal-api.md), [guide/api-automation.md](guide/api-automation.md)
  **Example:** [guide/api-automation.md](guide/api-automation.md) (`jq` Events/overview commands)
- [x] **Resource CRUD API** — list/get/POST apply/PUT update/DELETE for supported
  resources; SSA field manager/force false; metadata stripping; kind/apiVersion checks.
  **Docs:** [docs/portal-api.md](docs/portal-api.md), [guide/api-automation.md](guide/api-automation.md)
  **Example:** [guide/api-automation.md](guide/api-automation.md) (`curl` Backend CRUD)
- [x] **Admin API** — overview, Tenants CRUD, Origin CA CRUD; caller credential only;
  no platform-policy endpoint (labels/static Kyverno policy are GitOps-owned).
  **Docs:** [guide/platform-admin.md](guide/platform-admin.md), [guide/api-automation.md](guide/api-automation.md)
  **Example:** [guide/api-automation.md](guide/api-automation.md) (`ADMIN_TOKEN` curl flows)
- [x] **Structured API errors and conflict reporting** — preserves 401/403/404/409/422
  statuses and upstream admission messages, strips managedFields/resourceVersion/selfLink.
  **Docs:** [docs/portal-api.md](docs/portal-api.md), [guide/api-automation.md](guide/api-automation.md)
  **Example:** [guide/troubleshooting.md](guide/troubleshooting.md) (error table), [internal/session/api_test.go](internal/session/api_test.go)

## 9. Sandbox, local development and operations

- [x] **Single-command sandbox** — single-node k3s directly in Docker Compose (official
  k3s image, no k3d), Keycloak HTTPS native OIDC, Cilium CNI/LB IPAM/L2, Gateway API,
  Envoy Gateway, cert-manager, Kyverno, Capsule, session-service, Next.js Portal/Admin,
  Headlamp read-only view.
  **Docs:** [sandbox/README.md](sandbox/README.md), [README.md](README.md)
  **Example:** [docker-compose.yml](docker-compose.yml), [sandbox/k3s/entrypoint.sh](sandbox/k3s/entrypoint.sh), [sandbox/bootstrap/bootstrap.sh](sandbox/bootstrap/bootstrap.sh)
- [x] **Persistent k3s state and image cache** — `k3s-data` volume for
  `/var/lib/rancher/k3s` across restarts; `docker compose down -v` full reset.
  **Docs:** [sandbox/README.md](sandbox/README.md)
  **Example:** [docker-compose.yml](docker-compose.yml) (`k3s-data` volume)
- [x] **Demo Tenants, human-readable Namespaces, identities and seeded resources** —
  `retail`/`finance`, `retail-prod`/`finance-prod`, `admin`/`editor`/`viewer`, seeded
  Backends/certs/listeners/routes/egress and Headlamp viewer kubeconfig.
  **Docs:** [sandbox/README.md](sandbox/README.md), [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md)
  **Example:** [sandbox/bootstrap/manifests/07-tenant-finance.yaml](sandbox/bootstrap/manifests/07-tenant-finance.yaml), [sandbox/bootstrap/manifests/08-team-namespaces.yaml](sandbox/bootstrap/manifests/08-team-namespaces.yaml), [sandbox/bootstrap/manifests/09-demo-resources.yaml](sandbox/bootstrap/manifests/09-demo-resources.yaml)
- [x] **Configurable Portal host port / OIDC callback** — default `3000`, override
  `PORTAL_PORT`/`PORTAL_URL` (for example `3001`) with Keycloak accepting both callback
  URLs.
  **Docs:** [sandbox/README.md](sandbox/README.md), [docker-compose.yml](docker-compose.yml)
  **Example:** [sandbox/keycloak/edge-realm.json](sandbox/keycloak/edge-realm.json)
- [x] **Continuous validation** — Go unit/race tests, Kustomize validation, Kyverno
  policy compile check, live admission smoke script, Portal lint/build.
  **Docs:** [Makefile](Makefile), [docs/acceptance-tests.md](docs/acceptance-tests.md), [tests/kyverno/README.md](tests/kyverno/README.md)
  **Example:** [scripts/run-kyverno-smoke.sh](scripts/run-kyverno-smoke.sh), [scripts/check-policies.sh](scripts/check-policies.sh)
- [x] **Read-only Headlamp Kubernetes view in Docker** — dedicated ServiceAccount
  token kubeconfig with `get/list/watch` only at port `4466`.
  **Docs:** [sandbox/README.md](sandbox/README.md), [guide/sandbox-tutorial.md](guide/sandbox-tutorial.md)
  **Example:** [sandbox/bootstrap/bootstrap.sh](sandbox/bootstrap/bootstrap.sh) (`headlamp-config`), [docker-compose.yml](docker-compose.yml) (`headlamp` service)

## 10. Intentionally out of scope

- [ ] **Platform DNS record management** — teams own DNS records pointing at Gateway
  addresses. **Docs:** [docs/user-guide.md](docs/user-guide.md), [guide/tenant-owner.md](guide/tenant-owner.md)
- [ ] **Platform certificate issuance, probes or hostname/domain CRD** — teams own
  cert-manager Issuers/Certificates and DNS; there is no Domain CRD or platform probe.
  **Docs:** [docs/user-guide.md](docs/user-guide.md), [README.md](README.md)
- [ ] **Platform policy ConfigMap / runtime policy JSON editor** — replaced by live
  labeled shared Gateways/GatewayClasses and static Kyverno reserved hostnames.
  **Docs:** [guide/platform-admin.md](guide/platform-admin.md), [docs/installation.md](docs/installation.md)
- [ ] **Team self-service Namespace deletion** — Namespaces are retired by platform
  administrators/automation after drain. **Docs:** [docs/user-guide.md](docs/user-guide.md), [guide/platform-admin.md](guide/platform-admin.md)
- [ ] **Argo CD/cloud load balancer/AWS issuer integration in the sandbox** — sandbox
  substitutes bootstrap + self-signed ClusterIssuers + Cilium LB pool; production
  profiles are in `foundation/paris/`.
  **Docs:** [sandbox/README.md](sandbox/README.md), [docs/installation.md](docs/installation.md)
