# Edge platform — regional Kubernetes Gateway API multi-tenancy

Reference implementation of `Edge_Platform_Spec.md` (Draft 2.5, 27 December 2026).

Teams are Capsule Tenant owners. They create Namespaces through Capsule, create
their own cert-manager `Issuer` and `Certificate` (or TLS Secret), declare
external `Backend` and Gateway API route objects, and point their own DNS at the
Gateway status addresses. The platform has **no Domain CRD**, no platform DNS
creation/update and no platform certificate issuance or probing.

## What is implemented

| Area | Implementation |
|---|---|
| Tenant rights | `tenants/paris/retail`: administrator-owned Capsule Tenant. Annotations are the rights source: `edge.example.com/entitlements` (enabled shared/dedicated offerings), `edge.example.com/zones` (allowed listener DNS zones) and optional discovery metadata. Team groups are Tenant owners with custom narrow ClusterRoles instead of Capsule default `admin`/namespace-deleter; viewers use `additionalRoleBindings`. |
| Namespace creation | Team Tenant owners create a Namespace through Capsule with only `capsule.clastix.io/tenant: retail`. The Namespace name is the project identity; there is no project/environment label. Capsule validates quota, assigns the ownerReference with the live UID and binds the custom ClusterRoles. |
| Namespace initializer | `internal/platform`, `cmd/edge-platform-controller`: derives protected organization/region/entitlement labels and zones/discovery annotations from Tenant metadata plus live platform shared Gateway/GatewayClass labels, sets `edge.example.com/metadata-ready=true`, creates baseline `ResourceQuota` and default-deny `NetworkPolicy`, replicates admin-approved origin CA source ConfigMaps, maintains resourceNames-limited Namespace metadata `get`, and removes legacy/unauthorized labels. |
| Admission | 14 Kyverno `ValidatingPolicy` resources in `foundation/paris/kyverno` covering Namespace creation/metadata, shared ListenerSets, dedicated Gateways, HTTPRoute parents/rules/backendRefs, Backend TLS/origin structure/immutability/name reuse, metadata allowlists, unreviewed extensions, forbidden team workloads/RBAC/policy objects, team cert-manager Certificate policy, cert-manager internal resources and status writes. |
| Routing/TLS ownership | Teams create namespaced cert-manager `Issuer` objects and `Certificate` objects referencing them (or their own TLS Secret), and reference the resulting Secret in the ListenerSet/dedicated Gateway listener. Kyverno requires local Tenant-zone hostnames, local Secret references and local Issuer kind. Teams create DNS records pointing at Gateway status addresses; the platform never creates, updates or probes DNS. |
| Foundation | `foundation/paris`: namespaces, Envoy Gateway startup config (`extensionApis.enableBackend: true`, `GatewayNamespace` deployment mode) and cluster-wide GatewayNamespace infra RBAC, public/private EnvoyProxy profiles with Gateway merging disabled, `edge-public`/`edge-private` GatewayClasses (exposure/entitlement labels), platform base certificates/issuers, shared Gateways with `allowedListeners` selectors and role/exposure/entitlement labels, tenant-scoped ClusterRoles, Kyverno cluster-scoped GatewayClass read RBAC, Cilium egress allow/deny reference policy and release pins. |
| Origin approval | Every Tenant Namespace gets a controller-owned default-deny `CiliumNetworkPolicy` (`edge-default-deny-egress`, `egress: [{}]`) selecting Envoy proxy pods. Teams own additional `CiliumNetworkPolicy` allow rules in their Namespace for dedicated Gateways. Shared Gateways use administrator-managed namespaced Cilium policies in their platform namespaces because one shared proxy serves multiple Tenants. A cluster-wide deny policy still blocks forbidden internal CIDRs; regional firewall is the second layer. There is no `edge-catalog`/`origins.json`. |
| GitOps | `argocd`: trusted AppProject and ApplicationSets for foundation and Tenants only. Team-created Namespaces, Issuers/Certificates/Secrets, Backends, ListenerSets, Gateways, HTTPRoutes and controller-created Namespace baseline resources are never in platform Applications; pruning is disabled. |
| Optional Portal service (session + API + Next.js GUI) | `internal/session`, `cmd/edge-session-service`, `optional/session-service`, `portal/`: OIDC authorization code + PKCE + state/nonce, server-side refresh, Secure/HttpOnly/SameSite cookies, CSRF-protected refresh/logout, fixed-target Kubernetes reverse proxy, Portal JSON API (`/api/v1/*`), and a Next.js (App Router) web GUI using Tailwind CSS and shadcn/ui. The API/GUI uses only the signed-in user credential or an explicit bearer token; writes are server-side applies as that identity. |
| Team examples | `examples/team/retail-prod`: shared public Backend + Issuer/Certificate + ListenerSet + HTTPRoute, 90/10 canary, private delegated-zone example, dedicated Gateway example. |
| Tests | Go tests for Namespace initializer/Tenant metadata/entitlement discovery/CA replication/idempotence and session service; Kyverno compile check; live admission smoke script; Kustomize manifest validation. |

## Repository map

```text
cmd/edge-platform-controller/         Namespace initializer controller
cmd/edge-session-service/             Optional browser session + Portal API service
internal/platform/                    Tenant policy, Namespace initializer and tests
internal/session/                     OIDC session, Portal API and Kubernetes proxy
portal/                               Next.js + Tailwind CSS + shadcn/ui Portal frontend
config/rbac/                          Controller ClusterRole/ServiceAccount
config/manager/                       Controller Deployment + PDB
guide/                                Task-oriented user flows and tutorials (served at /guide in the Portal)
foundation/paris/                     Namespaces, GatewayClasses, profiles,
                                      shared Gateways, base certificates/issuers,
                                      tenant-scoped ClusterRoles, Kyverno policies, Cilium egress
tenants/paris/retail/                 Capsule Tenant and admin origin CA source template
examples/team/retail-prod/           Team-owned examples for each offering
argocd/                               AppProject and ApplicationSets
scripts/                              Admin Namespace provisioning, policy compile, smoke tests
tests/kyverno/                        Live admission smoke fixtures/script
optional/session-service/             Optional session/Portal API deployment manifest
observability/paris/                  Optional Prometheus Operator rules
docs/                                 Installation, operations, policies, network, session, portal API, acceptance
sandbox/                              Full k3s + Keycloak Docker Compose demo (manifest/CRD/seed assets)
docker-compose.yml                    Single-command full sandbox stack
```

## Quick start (disposable cluster)

Prerequisites and placeholder replacement are in
[`docs/installation.md`](docs/installation.md). In short:

```bash
make validate
make build

# Install prerequisites (Gateway API v1.5.1+, Envoy Gateway with Backend and
# ListenerSet support, Kyverno ValidatingPolicy with CEL, cert-manager, Capsule,
# Argo CD) and a conformant CNI/firewall. Replace image, repository URL,
# load-balancer, issuer, origin and CA placeholders in Git.

kubectl apply -k argocd

# Shared Gateways and GatewayClasses are part of the foundation (their labels
# are the entitlement source); apply the Tenant
kubectl apply -k tenants/paris/retail

# A team Tenant owner creates a Namespace through Capsule with only the Tenant label
kubectl apply -f - <<'YAML'
apiVersion: v1
kind: Namespace
metadata:
  name: retail-prod
  labels:
    capsule.clastix.io/tenant: retail
YAML
kubectl wait --for=jsonpath='{.metadata.annotations.edge\.example\.com/metadata-ready}'=true namespace/retail-prod --timeout=2m

# Team workflow (see examples/team/retail-prod/shared)
export NS=retail-prod
kubectl auth can-i get secrets -n "$NS"             # team manages its own namespace secrets
kubectl apply --server-side --field-manager=portal-team -n "$NS" -f examples/team/retail-prod/shared/backend.yaml
kubectl apply --server-side --field-manager=portal-team -n "$NS" -f examples/team/retail-prod/shared/issuer-certificate.yaml
kubectl apply --server-side --field-manager=portal-team -n "$NS" -f examples/team/retail-prod/shared/listenerset.yaml
# Point portal.example.com DNS at the shared-public Gateway status.addresses
kubectl apply --server-side --field-manager=portal-team -n "$NS" -f examples/team/retail-prod/shared/route.yaml
```

The dedicated example uses `dedicated.example.com` so it can coexist with the
shared portal. The private example uses `staff.corp.example.com`. Examples use
`selfSigned` issuers as structural placeholders; teams replace them with their
own approved ACME/CA namespaced `Issuer` and credentials.

## Full local sandbox (k3s + Keycloak, one Docker Compose command)

```bash
docker compose up --build
```

This launches the official k3s server image directly in Docker Compose
(no k3d) with native kube-apiserver OIDC against Keycloak, Cilium (CNI,
kube-proxy replacement, network policy, LB IPAM/L2 announcements), pinned
Gateway API, Envoy Gateway, cert-manager, Kyverno, Capsule, the platform
foundation, the in-cluster Namespace initializer controller and seeded Tenant
resources, plus the real Portal/Admin API service and the Next.js Portal/Admin
GUI. Open <http://localhost:3000>, <http://localhost:3000/admin> and
<http://localhost:4466> (Headlamp Kubernetes view).

Demo Keycloak users: `admin` / `admin` (platform admin), `editor` / `editor`
(retail editor), `viewer` / `viewer` (retail viewer). See
[`sandbox/README.md`](sandbox/README.md) for architecture, sandbox
substitutions/limitations (self-signed Keycloak HTTPS for the native OIDC
issuer, self-signed sandbox ClusterIssuers, Cilium-specific mount wrapper for
running k3s in Docker) and cleanup.

## How it works

- **Rights live on the Tenant.** `edge.example.com/entitlements` lists enabled
  shared/dedicated offerings; `edge.example.com/zones` lists zones in which the
  Tenant may request listener hostnames. The Namespace initializer validates
  entitlements against labels on live platform shared Gateways and
  GatewayClasses. Kyverno reads live Tenant-derived Namespace metadata and
  GatewayClasses plus the static reserved-hostname list, enforcing exact
  canonical hostnames, reserved-name rejection, entitlement checks and
  parent/listener matching.
- **No Domain CRD/controller.** There is no hostname reservation, pool ledger,
  platform Certificate, probe or renewal controller. Gateway API/Envoy Gateway
  status (`Accepted`, `Programmed`, `ResolvedRefs`) reports listener/certificate
  readiness; teams own DNS and TLS lifecycle.
- **Team TLS.** Teams create namespaced cert-manager `Issuer` and `Certificate`
  objects in their Namespace (allowed by custom ClusterRoles and Kyverno). A
  `Certificate` must reference a local namespaced `Issuer` kind; cert-manager
  creates the TLS Secret referenced by the ListenerSet/dedicated Gateway
  listener. Teams may also create their own TLS Secret directly. ClusterIssuer
  creation is not granted.
- **DNS.** Teams create/update DNS records pointing to the shared-public,
  shared-private or dedicated Gateway `status.addresses`. The platform does not
  publish, update or withdraw DNS records.
- **Origin approval.** The Namespace initializer creates
  `edge-default-deny-egress` with `egress: [{}]` (one empty default-deny rule) selecting Envoy proxies in every
  Tenant Namespace, so dedicated Gateway egress is empty by default. Teams add
  their own `CiliumNetworkPolicy` rules (for example DNS and approved FQDN:443)
  and may not modify/delete the baseline. Shared Gateway pools use
  administrator-managed namespaced Cilium policies in their platform namespaces;
  teams needing to own egress policy use a dedicated Gateway. A cluster-wide
  deny policy blocks forbidden internal CIDRs and the regional firewall is the
  second layer. Backend admission enforces static FQDN, valid port, SNI equal to
  FQDN, verification enabled, System or local admin-labelled CA ConfigMap trust,
  immutability and name-reuse protection.
- **Namespace baseline.** Baseline ResourceQuota (Gateways 0/2, Routes 50,
  ListenerSets 0/10, Backends 20, Certificates 10, Issuers 10), default-deny
  NetworkPolicy and the default-deny Cilium egress policy (`egress: [{}]`) are created by
  the initializer from Tenant entitlements. Origin
  CA ConfigMaps with `edge.example.com/origin-ca-tenant=<tenant>` in
  `edge-platform-system` are replicated into every Tenant Namespace.

## Security highlights

- Capsule Tenant owners never receive default `admin` or
  `capsule-namespace-deleter`; custom ClusterRoles grant only Gateway API,
  Backend, Issuer/Certificate and Namespace Secret access. Workloads, Services,
  RBAC writes, ClusterIssuers, internal cert-manager resources and status writes
  remain denied.
- Namespace metadata (`edge.example.com/*` labels/annotations) is
  controller/admin-owned; teams can create a Namespace only with the Capsule
  Tenant label. `metadata-ready=true` gates edge object admission.
- Kyverno fails closed (`failurePolicy: Fail`), uses live lookups for the
  Namespace, GatewayClasses, ListenerSets/Gateways, Backends and ConfigMaps,
  and denies cross-namespace Secret/certificate references and direct shared
  Gateway parents.
- Admission does not terminate existing connections; origin withdrawal uses the
  egress NetworkPolicy/firewall and listener removal steps in
  [`docs/operations.md`](docs/operations.md).

## Documentation

- [`guide/`](guide/README.md) — task-oriented guides by user type (platform admin, Tenant owner/editor, dedicated Gateway editor, viewer, API automation), sandbox tutorial and troubleshooting, rendered in the Portal at `/guide`.
- [`docs/user-guide.md`](docs/user-guide.md) — team/Tenant-owner guide: Namespace creation, TLS, DNS, shared vs dedicated listeners, Cilium egress, routing and troubleshooting.
- [`docs/cloud-provider-parallels.md`](docs/cloud-provider-parallels.md) — mapping to AWS, Google Cloud and Azure load balancing, DNS, certificates, NAT/SNAT and multi-tenancy models.
- [`docs/installation.md`](docs/installation.md)
- [`docs/operations.md`](docs/operations.md)
- [`docs/kyverno-policies.md`](docs/kyverno-policies.md)
- [`docs/network-enforcement.md`](docs/network-enforcement.md)
- [`docs/session-service.md`](docs/session-service.md) — optional OIDC session/Portal API service configuration and security properties.
- [`docs/portal-api.md`](docs/portal-api.md) — Portal JSON API, bearer/session auth, curl examples and Next.js web GUI.
- [`portal/README.md`](portal/README.md) — Next.js (App Router) + Tailwind CSS + shadcn/ui frontend: development, proxy architecture and deployment.
- [`sandbox/README.md`](sandbox/README.md) — one-command full sandbox on k3s in Docker Compose + Keycloak: demo identities, architecture, limitations and cleanup.
- [`docs/acceptance-tests.md`](docs/acceptance-tests.md)
