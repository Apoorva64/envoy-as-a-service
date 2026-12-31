# Regional load balancing with Kubernetes Gateway API

**Technical specification • Draft 2.5 • 27 December 2026**

## 1. Service contract

A Capsule Tenant owner creates a protected regional Namespace, creates a
team-owned cert-manager Issuer/Certificate (or TLS Secret), declares external
Backends, creates Gateway API listeners and HTTPRoutes, and points the team's own
DNS records at the Gateway status addresses. Kubernetes stores all objects.
Envoy Gateway translates them into proxy configuration and Envoy forwards
requests to origins allowed by the governing egress policy (team-owned Cilium
policies for dedicated Gateways, administrator shared-pool policies for shared
Gateways) and regional firewall outside the gateway cluster. Teams can use kubectl, Terraform, Helm, their own GitOps pipeline or a
portal that submits the same Kubernetes objects.

The optional Portal service provides browser sign-in/session renewal/sign-out,
a same-origin Kubernetes proxy and a thin JSON API (`/api/v1/*`) in
`edge-session-service`, plus a separate Next.js (Tailwind CSS + shadcn/ui) web
GUI in `portal/` at the same portal origin. The API/GUI only submits and
observes standard Kubernetes objects using the signed-in user's short-lived
credential (or an explicit bearer token); it holds no routing payload, manifest
renderer, release database, hostname CRD, DNS manager or platform load-balancer
CRUD state.
Initial organization/Tenant onboarding and origin approval use reviewed
administrator changes. Routine Namespace creation is delegated to team Capsule
Tenant owners; routing, TLS and DNS changes require no platform Git commit.

| Offering | Administrator provides | Team creates |
|---|---|---|
| Shared public | Tenant ownership/rights, internet-facing Gateway with delegated listeners, approved origin egress policy | Namespace (via Capsule), Issuer/Certificate (or TLS Secret), Backend, ListenerSet, HTTPRoute and DNS |
| Shared private | Tenant ownership/rights, internal Gateway with delegated listeners, approved origin egress policy | Namespace (via Capsule), Issuer/Certificate (or TLS Secret), Backend, ListenerSet, HTTPRoute and DNS |
| Dedicated public | Approved public GatewayClass, proxy profile and regional firewall | Namespace (via Capsule), Issuer/Certificate (or TLS Secret), Backend, Gateway, team Cilium egress policy, HTTPRoute and DNS |
| Dedicated private | Approved private GatewayClass, proxy profile and regional firewall | Namespace (via Capsule), Issuer/Certificate (or TLS Secret), Backend, Gateway, team Cilium egress policy, HTTPRoute and DNS |

A Tenant groups an organization and its owner groups. The Tenant's annotations
are the authority for Tenant rights: `edge.example.com/entitlements` lists
enabled shared/dedicated offerings and `edge.example.com/zones` lists DNS zones
in which the Tenant may expose listener hostnames. Each Tenant Namespace is the
project namespace: the Namespace name is the identity, the Tenant name is the
organization identity and regional policy supplies the region. There is no
project ID or environment label and no hostname CRD. One trusted cluster serves
the region in this release. All application origins live outside it. A private
origin on a corporate network is eligible when approved by administrator egress
policy. A Kubernetes Service in this cluster is ineligible even if it has a
public address. Shared projects consume listener capacity without allocating an
L4 endpoint per project. Each dedicated Gateway requests an independent
endpoint. DNS is user-managed and points at Gateway IP/addresses; the platform
never creates, updates, withdraws or probes DNS records.

Scope covers HTTPS termination, exact hostnames, path routing, weighted HTTP
backends and availability across zones. A future global service may compose N
regional endpoints. Cross-region orchestration, DNS steering/failover and
platform-managed certificates are outside this contract.

## 2. Architecture and ownership

```mermaid
flowchart TD
  IdP[OIDC provider] --> Client[Portal or CLI]
  Client --> K[Kubernetes API]
  Team[Team identity or Tenant owner] --> K
  Git[Platform Git] --> Argo[Argo CD]
  Argo --> K
  K --> C[Capsule]
  K --> N[Namespace initializer]
  N --> K
  K --> E[Envoy Gateway controller]
  E --> P[Envoy proxies]
  K --> CM[cert-manager and team Issuer/Certificate]
  CM --> K
  Traffic[User-managed DNS -> Gateway address] --> P
  P -->|approved egress NetworkPolicy and firewall| S[External HTTPS origins]
```

All writes pass Kubernetes authentication, authorization and admission.
Controllers watch persisted objects and reconcile asynchronously. Traffic
continues on existing healthy proxies during a portal outage. A successful apply
confirms persistence only.

| Resource or field | Sole desired-state owner | Boundary |
|---|---|---|
| Controllers, CRDs, GatewayClasses, EnvoyProxy profiles, platform issuers/certificates, admission configuration | Platform Argo CD | Administrator repositories only |
| Capsule Tenant, Tenant rights/default annotations, tenant-scoped ClusterRoles, origin CA source templates | Platform Argo CD | Reviewed administrator onboarding and retirement |
| Namespace association and Tenant ownerReference | Capsule | Team Tenant-owner creation within Tenant quota, or explicit administrator/break-glass association |
| Namespace derived labels/annotations, metadata-ready marker, baseline quota/NetworkPolicy, CA copies and metadata-get binding | Namespace initializer controller | Derived only from admin Tenant annotations and regional policy |
| Shared public/private Gateways, allowedListeners selectors and Kyverno policies | Platform Argo CD | Administrator-owned, no per-tenant listener edits |
| ListenerSet spec, dedicated Gateway spec, HTTPRoute spec | Team | Tenant Namespace only; local parent/listener, local TLS Secret |
| Envoy Gateway Backend spec | Team | Same Namespace as HTTPRoute, external destinations only |
| Team Issuer/Certificate/TLS Secret and DNS records | Team / cert-manager | Namespaced Issuer/Certificate; team creates DNS pointing at Gateway addresses; platform has no DNS or certificate lifecycle |
| Gateway and route status, proxy infrastructure | Envoy Gateway | Team identities cannot write status |
| Origin reachability, exposure approval and egress rules | Teams for dedicated Gateways; platform administrators for shared Gateways/pools | Controller-owned empty default-deny CiliumNetworkPolicy per Tenant Namespace plus team allow rules for dedicated proxies; admin namespaced shared-pool policies; cluster-wide forbidden-destination deny and regional firewall |

Custom development covers the Namespace initializer controller and optional
Portal service (OIDC session, Kubernetes proxy, thin Portal API and GUI). Kyverno enforces section 8 admission rules through
ValidatingPolicy resources. Kubernetes RBAC grants operations through narrow
custom ClusterRoles, Capsule manages Tenant ownership/Namespace
creation/association and Envoy Gateway reconciles Gateway API resources.
cert-manager reconciles team Issuer/Certificate objects. There is no custom
hostname CRD/controller, validating webhook or central process merging team
listeners into a Gateway.

## 3. Identity and Tenant onboarding

### Identity paths

- **CLI.** Use a regional kubeconfig with trusted server address/CA. An exec
  credential plugin obtains a short-lived OIDC credential for the Kubernetes
  audience. Configure issuer, audience, stable subject and prefixed group claims
  on the cluster. Use the distribution's supported identity integration if
  direct OIDC is unavailable.
- **Portal.** Use authorization code flow with PKCE, state and nonce. The
  optional Portal service exposes sign-in, callback, session, refresh and logout
  operations, a same-origin Kubernetes reverse proxy and a thin JSON API, with a
  Next.js web GUI at the same portal origin. Keep refresh credentials
  server-side. Use Secure, HttpOnly,
  SameSite cookies and CSRF protection for cookie-authenticated mutations. API
  clients may use an explicit short-lived bearer token, or the session cookie;
  forward only the caller's short-lived credential to a fixed regional API
  server. Strip client-supplied impersonation and forwarding headers. Preserve
  watches, errors and cancellation. Never perform tenant requests as a shared
  administrator. API writes use Kubernetes server-side apply with conflict
  reporting (no force-apply), a whitelisted resource set excluding Secrets/RBAC/
  workloads/ClusterIssuers/internal cert-manager resources, and no local release
  state.
- **Automation.** Use short-lived federated credentials or a bound service
  account per Tenant with the same custom ClusterRoles. Never distribute an
  administrator kubeconfig. A separate team Argo CD installation must use
  credentials restricted to its own destination.
- **Visibility.** Tenant members read the protected Namespace metadata through a
  resourceNames-limited `get` on their Namespace and list edge resources in that
  Namespace. Avoid cluster-wide namespace list privileges. Capsule Proxy is
  optional for filtered discovery after compatibility testing.

### Tenant and Namespace onboarding

1. A platform administrator submits a reviewed Git change for the organization
   Tenant containing its name (organization identity), owner groups, enabled
   entitlements, allowed DNS zones, namespace quota, optional discovery
   annotations and origin CA source templates. CI validates uniqueness, approved
   group ownership and the region-to-cluster mapping. No user-provided repository
   URL or cluster endpoint is accepted.
2. Argo CD syncs tenant-scoped custom ClusterRoles, the Capsule Tenant and
   administrator CA source ConfigMaps. Team owner groups are declared as Tenant
   owners with custom `clusterRoles`; Capsule's default `admin` and
   `capsule-namespace-deleter` roles are replaced, and ServiceAccount owner
   promotion is disabled. Viewer groups receive `additionalRoleBindings` instead
   of ownership if they must not create Namespaces.
3. A team Tenant owner creates a Namespace through Capsule using only the
   `capsule.clastix.io/tenant` label; the Namespace name is the project
   identity. Capsule validates the Tenant namespace quota, assigns the Namespace
   to the Tenant and sets the ownerReference using the live local Tenant UID. An
   administrator/break-glass automation may instead create the Namespace and
   explicitly set the live Tenant UID; a restored/recreated Tenant requires
   explicit reassociation review.
4. The platform Namespace initializer validates Tenant annotations and
   initializes the Namespace: it stamps protected organization/region labels and
   entitlement labels derived from `edge.example.com/entitlements`, copies
   `edge.example.com/zones` and optional discovery annotations, sets
   `edge.example.com/metadata-ready=true`, creates baseline ResourceQuota and
   default-deny NetworkPolicy, replicates approved origin CA source ConfigMaps
   with label `edge.example.com/origin-ca=true`, and maintains resourceNames-
   limited Namespace `get` access for Tenant members. It removes stale/legacy
   project/environment/probe/pool labels or annotations and any entitlement not
   allowed by the Tenant. Missing/invalid Tenant metadata or baseline failures
   keep the Namespace not ready and expose `edge.example.com/metadata-error`.
5. Kyverno policies match all Namespaces carrying `capsule.clastix.io/tenant`.
   ListenerSet/Gateway/HTTPRoute admission requires `metadata-ready=true`,
   authorized Tenant zones and derived entitlements. Teams can make routing,
   TLS and DNS changes within enabled rights. Where production approval is
   mandatory, bind write access to the reviewed team GitOps identity or narrow
   the Tenant owner group rather than granting broad Capsule admin.

## 4. Capsule, RBAC and quotas

The platform creates each Tenant once through a privileged foundation
Application. The Tenant is administrator-owned; team groups are Tenant owners so
they can create Namespaces through Capsule, but they receive only custom narrow
ClusterRoles, never inherited Capsule default namespace admin rights.
Application deployment and origin availability remain the external service
owner's responsibility.

```yaml
apiVersion: capsule.clastix.io/v1beta2
kind: Tenant
metadata:
  name: retail
  annotations:
    edge.example.com/entitlements: "shared-public,shared-private,dedicated-public,dedicated-private"
    edge.example.com/zones: "example.com,corp.example.com"
    edge.example.com/classes: "edge-public,edge-private"
    edge.example.com/features: "shared-public,shared-private,dedicated-public,dedicated-private,weighted-backends,request-timeouts"
spec:
  namespaceOptions:
    quota: 20
  permissions:
    allowOwnerPromotion: false
  owners:
    - kind: Group
      name: oidc:retail-portal-editors
      clusterRoles:
        - edge-editor
    - kind: Group
      name: oidc:retail-dedicated-editors
      clusterRoles:
        - dedicated-gateway-editor
  additionalRoleBindings:
    - clusterRoleName: edge-viewer
      subjects:
        - kind: Group
          name: oidc:retail-portal-viewers
          apiGroup: rbac.authorization.k8s.io
    - clusterRoleName: kyverno-edge-reader
      subjects:
        - kind: ServiceAccount
          name: kyverno-admission-controller
          namespace: kyverno
```

Key rules:

- Tenant annotations are the administrator source of truth for rights
  (`edge.example.com/entitlements`, `edge.example.com/zones`) and optional
  discovery metadata. Tenant name is organization; regional policy supplies
  region, shared Gateways/classes and reserved hostnames.
- Capsule `clusterRoles` replaces default `admin`/`capsule-namespace-deleter`
  owner RoleBindings. Omitting `capsule-namespace-deleter` lets team owners
  create Namespaces but not delete them; add it only if team deletion is
  explicitly desired.
- Dedicated Gateway egress defaults to empty: the Namespace initializer creates
  `edge-default-deny-egress` (`CiliumNetworkPolicy`, `egress: []`) selecting
  Envoy proxy pods in every Tenant Namespace. Teams add their own
  `CiliumNetworkPolicy` allow rules (for example cluster DNS and approved origin
  FQDNs) and cannot modify/delete the empty baseline. Shared Gateways remain on
  administrator-managed namespaced Cilium policies because one shared proxy
  serves multiple Tenants and cannot be selected by a team Namespace policy.
- `edge-editor`, `edge-viewer`, `dedicated-gateway-editor` and
  `kyverno-edge-reader` are cluster-scoped ClusterRoles bound by Capsule in every
  Tenant Namespace.
- Viewer groups use `additionalRoleBindings` rather than Tenant ownership so
  they cannot create Namespaces.
- Capsule user/group scope must include only intended Tenant owner groups;
  strict-RBAC installations must make custom ClusterRoles bindable by Capsule.
- Restrict ServiceAccount owner promotion in `CapsuleConfiguration` and
  `Tenant.spec.permissions.allowOwnerPromotion: false`.

A team Tenant owner creates a Namespace with only the Tenant label. The
Namespace name is the project identity and is immutable:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: retail-prod
  labels:
    capsule.clastix.io/tenant: retail
```

Capsule assigns the Tenant ownerReference with the live UID and binds owner
ClusterRoles. The Namespace initializer writes protected metadata derived from
the Tenant and regional policy; teams cannot set or change `edge.example.com/*`
labels or annotations. No project/environment label is stored.

```yaml
# Controller-derived metadata for the Namespace above (not team-supplied)
metadata:
  labels:
    capsule.clastix.io/tenant: retail
    edge.example.com/organization: retail
    edge.example.com/region: paris
    edge.example.com/shared-public: "true"
    edge.example.com/shared-private: "true"
    edge.example.com/dedicated-public: "true"
    edge.example.com/dedicated-private: "true"
  annotations:
    edge.example.com/metadata-ready: "true"
    edge.example.com/zones: "example.com,corp.example.com"
    edge.example.com/classes: "edge-public,edge-private"
    edge.example.com/features: "shared-public,shared-private,dedicated-public,dedicated-private,weighted-backends,request-timeouts"
```

The initializer also owns per-Namespace baseline resources and removes
unauthorized/legacy labels:

```yaml
apiVersion: v1
kind: ResourceQuota
metadata:
  name: edge-objects
  namespace: retail-prod
spec:
  hard:
    count/gateways.gateway.networking.k8s.io: "2"       # "0" when no dedicated entitlement
    count/httproutes.gateway.networking.k8s.io: "50"
    count/listenersets.gateway.networking.k8s.io: "10"  # "0" when no shared entitlement
    count/backends.gateway.envoyproxy.io: "20"
    count/certificates.cert-manager.io: "10"
    count/issuers.cert-manager.io: "10"
```

The initializer also ensures a default-deny `NetworkPolicy` and the empty
default-deny `edge-default-deny-egress` `CiliumNetworkPolicy` (empty `egress`
for Envoy proxy pods), replicates administrator-approved origin CA source
ConfigMaps (labelled
`edge.example.com/origin-ca=true` and `edge.example.com/origin-ca-tenant=<tenant>`)
into the Namespace, and creates a resourceNames-limited
ClusterRole/ClusterRoleBinding allowing Tenant owner/member subjects to `get`
only that Namespace's metadata.

Tenant-scoped custom ClusterRoles replace namespaced team Roles:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: edge-editor
rules:
  - apiGroups: ["gateway.networking.k8s.io"]
    resources: ["httproutes", "listenersets"]
    verbs: [get, list, watch, create, update, patch, delete]
  - apiGroups: ["gateway.envoyproxy.io"]
    resources: ["backends"]
    verbs: [get, list, watch, create, update, patch, delete]
  - apiGroups: ["cert-manager.io"]
    resources: ["issuers", "certificates"]
    verbs: [get, list, watch, create, update, patch, delete]
  - apiGroups: [""]
    resources: ["secrets"]
    verbs: [get, list, watch, create, update, patch, delete]
  - apiGroups: ["cilium.io"]
    resources: ["ciliumnetworkpolicies"]
    verbs: [get, list, watch, create, update, patch, delete]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: dedicated-gateway-editor
rules:
  - apiGroups: ["gateway.networking.k8s.io"]
    resources: ["gateways"]
    verbs: [get, list, watch, create, update, patch, delete]
```

`edge-viewer` grants read-only Domains-less edge resources (Backends,
ListenerSets, HTTPRoutes, dedicated Gateways, Certificates/Issuers) via
`additionalRoleBindings`. Never bind built-in edit/admin in an edge Namespace
and never leave Capsule's default owner `admin` role in place. Teams manage
Secrets, Issuers and Certificates in their own Namespace (for listener TLS and
issuer credentials), but never receive workloads, Services, RBAC writes,
ClusterIssuers, internal cert-manager resources, Namespace metadata changes,
impersonation or status writes through RBAC; Kyverno enforces additional
admission limits. Verify effective access including Capsule-generated owner
RoleBindings. Tenant users do not need to read a shared Gateway containing other
teams' hostnames.

## 5. Listener, certificate and DNS lifecycle

There is no custom hostname CRD/controller, no hostname reservation/pool ledger,
no platform certificate issuance, no platform DNS publisher and no platform
probe. Teams own these lifecycles with Gateway API and cert-manager.

### 5.1 Shared ListenerSet

The platform owns shared-public and shared-private Gateways. A Tenant Namespace
entitled to a shared exposure creates a ListenerSet with:

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: ListenerSet
metadata: {name: portal, namespace: retail-prod}
spec:
  parentRef: {name: shared-public, namespace: edge-public-system}
  listeners:
    - name: retail-prod-portal
      hostname: portal.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs: [{kind: Secret, name: retail-prod-portal-tls}]
      allowedRoutes:
        namespaces: {from: Same}
        kinds: [{kind: HTTPRoute}]
```

Requirements:

- Listener name must equal `<namespace>-<ListenerSet name>` (for example
  `retail-prod-portal`), giving shared-Gateway listeners a deterministic name
  derived from the immutable Namespace name and local ListenerSet name.
- Exact canonical lowercase ASCII hostname inside Tenant `edge.example.com/zones`
  and not in administrator reserved hostnames; wildcards/raw IPs are denied.
- Parent must be the exact shared-public/shared-private Gateway authorized by
  the Tenant-derived entitlement; no section targeting.
- One HTTPS/443 listener, TLS Terminate, no custom TLS options, exactly one
  local Secret certificateRef, allowedRoutes Same-namespace HTTPRoute only.
- The referenced TLS Secret is team-owned (issued by a team Certificate or
  created directly by the team in the Namespace).

### 5.2 Dedicated Gateway

For dedicated exposure the Tenant Namespace creates a Gateway with an entitled
GatewayClass:

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata: {name: web, namespace: retail-prod}
spec:
  gatewayClassName: edge-public
  listeners:
    - name: web
      hostname: dedicated.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs: [{kind: Secret, name: web-tls}]
      allowedRoutes:
        namespaces: {from: Same}
        kinds: [{kind: HTTPRoute}]
```

Requirements: entitled class (derived entitlement label); one exact-host
HTTPS/443 listener inside Tenant zones and not reserved; local Secret
certificateRef; Same-namespace HTTPRoutes only; no addresses, infrastructure,
allowedListeners, TLS/scope overrides or arbitrary annotations. Envoy Gateway
reports Programmed/status addresses; controllers/teams must not rely on a
platform Domain condition.

### 5.3 Team certificates and issuers

Teams create their own namespaced cert-manager `Issuer` objects (for example
ACME or CA issuers) and `Certificate` objects referencing that local Issuer:

```yaml
apiVersion: cert-manager.io/v1
kind: Issuer
metadata: {name: portal-issuer, namespace: retail-prod}
spec:
  selfSigned: {} # replace with team's approved ACME/CA Issuer
---
apiVersion: cert-manager.io/v1
kind: Certificate
metadata: {name: portal-tls, namespace: retail-prod}
spec:
  secretName: retail-prod-portal-tls
  dnsNames: [portal.example.com]
  issuerRef: {group: cert-manager.io, kind: Issuer, name: portal-issuer}
```

Kyverno requires `issuerRef.kind: Issuer` (local namespaced Issuer, no
ClusterIssuer kind) and a non-empty secretName. Teams may instead create their
own TLS Secret directly. cert-manager issues/rotates the Secret; the
ListenerSet/Gateway references it. Teams may create credentials Secrets needed
by their Issuer in their Namespace. No platform Certificate or key material is
managed in Tenant Namespaces.

### 5.4 DNS

Teams create/update DNS records for their listener hostnames pointing at the
shared Gateway or dedicated Gateway `status.addresses` (IPs or provider-assigned
address). The platform does not create, update, withdraw, verify or probe DNS
records and does not expose a DNS API. Teams are responsible for TTLs, rotation,
external DNS provider credentials and removing records during retirement.
Gateway API/Envoy Gateway status and direct client checks report listener/TLS
health; there is no platform readiness probe.

### 5.5 HTTPRoute

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: {name: main, namespace: retail-prod}
spec:
  parentRefs:
    - {group: gateway.networking.k8s.io, kind: ListenerSet, name: portal, sectionName: retail-prod-portal}
  hostnames: [portal.example.com]
  rules:
    - matches:
        - path: {type: PathPrefix, value: /}
      timeouts: {request: 15s}
      backendRefs:
        - {group: gateway.envoyproxy.io, kind: Backend, name: portal-origin, weight: 100}
```

Routes require one explicit local parent and sectionName matching a listener
hostname in the local ListenerSet (shared) or local dedicated Gateway
(dedicated), exact hostname inside Tenant zones/not reserved, and explicit
Backend refs. Direct shared Gateway parents are denied. Backends are local
objects identifying external origins; cross-namespace references are prohibited.
No ReferenceGrant is required for the local attachment.

## 6. Shared gateways with ListenerSet

A shared Gateway delegates listener configuration to eligible Tenant
Namespaces. Platform Argo CD owns two long-lived Gateways per region (one public,
one private). The Namespace initializer derives protected entitlement labels
`edge.example.com/shared-public` / `edge.example.com/shared-private` from the
Tenant `edge.example.com/entitlements` annotation; only administrators/controller
change them. Each Gateway has a reserved HTTPS listener with an
administrator-managed base certificate; reserve those hostnames outside Tenant
allocations. Base listeners accept only local system routes; team routes target
their own ListenerSet.

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata: {name: shared-public, namespace: edge-public-system}
spec:
  gatewayClassName: edge-public
  allowedListeners:
    namespaces:
      from: Selector
      selector:
        matchLabels: {edge.example.com/shared-public: "true"}
  listeners:
    - name: platform-public
      hostname: health.edge.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs: [{kind: Secret, name: platform-public-tls}]
      allowedRoutes:
        namespaces: {from: Same}
---
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata: {name: shared-private, namespace: edge-private-system}
spec:
  gatewayClassName: edge-private
  allowedListeners:
    namespaces:
      from: Selector
      selector:
        matchLabels: {edge.example.com/shared-private: "true"}
  listeners:
    - name: platform-private
      hostname: health.edge.corp.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs: [{kind: Secret, name: platform-private-tls}]
      allowedRoutes:
        namespaces: {from: Same}
```

The staff example uses a second ListenerSet named staff with hostname
staff.corp.example.com, listener/Secret `retail-prod-staff` /
`retail-prod-staff-tls` and parent shared-private. Its Tenant Namespace
requires the private entitlement. Do not copy Secrets to shared namespaces or
grant tenants access to platform Secrets.

## 7. Dedicated gateways

Administrator installs edge-public/edge-private GatewayClasses with separate
EnvoyProxy profiles and disables Gateway merging for dedicated endpoints. The
team owns the Gateway, its listener Secret from a team Issuer/Certificate,
issuer credentials Secrets and DNS pointing at Gateway status addresses.
Kyverno enforces entitled class, one exact-host HTTPS/443 listener inside Tenant
zones/not reserved, local managed Secret ref, allowedRoutes Same HTTPRoutes and
rejects user-provided infrastructure overrides, addresses, allowedListeners,
TLS/scope parameters and arbitrary annotations. Use provider internal load
balancer settings for private Gateways and test from both network boundaries.

## 8. External origins and admission

### 8.1 Routing contract

All application traffic leaves the gateway cluster. An origin can be a VM,
appliance, managed API or endpoint of another platform reachable over approved
network. No application Deployment, Service, EndpointSlice or ReferenceGrant is
required in the cluster. Envoy's own infrastructure Services remain necessary.

```mermaid
flowchart LR
  Client --> LB[Regional L4 endpoint / Gateway address]
  LB --> Proxy[Envoy proxy]
  Proxy -->|Verified HTTPS| Origin[External origin]
  Proxy -.-> DNS[Approved DNS resolver]
```

The public/private offering controls who can reach Envoy. The governing egress
policy and firewall control where Envoy may connect: dedicated Gateway egress
starts empty with a controller-owned default-deny CiliumNetworkPolicy and teams
add their own allow policies; shared Gateways use administrator-managed Cilium
policies. A public Gateway may forward to a private origin only when the
governing egress policy and firewall explicitly permit it for public exposure.
A private origin address alone grants no approval.
Initial profile: static FQDN entries, HTTPS and administrator-allowed port
(normally 443); raw IPs, plaintext HTTP, arbitrary URL proxies and dynamic
destinations are excluded.

### 8.2 Administrator setup

Install Envoy Gateway Backend CRD. Merge into platform-managed EnvoyGateway
configuration:

```yaml
extensionApis:
  enableBackend: true
```

There is no origin catalog ConfigMap or origins.json. For dedicated Gateways,
the Namespace initializer creates `edge-default-deny-egress` with `egress: []`
and teams add their own CiliumNetworkPolicy allow rules plus coordinate the
regional firewall. For shared Gateways, administrators maintain namespaced
Cilium policies in the shared platform namespaces plus firewall rules in
reviewed changes. Origin owner supplies DNS name, port, TLS identity, trust
source, expected authority, exposure and reachable address ranges; the regional
firewall remains an administrator boundary for both modes. Probe paths are
team/client responsibility; the platform has no probe.

Origin CA bundles are administrator-owned source ConfigMaps in
`edge-platform-system`, named as they should appear in Tenant Namespaces with
PEM in `ca.crt` and labels `edge.example.com/origin-ca: "true"` and
`edge.example.com/origin-ca-tenant: <tenant>`. The Namespace initializer copies
them into every Namespace of that Tenant with `edge.example.com/origin-ca=true`.
No private key belongs in a ConfigMap.

### 8.3 Team-owned Backend resources

```yaml
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata: {name: portal-origin, namespace: retail-prod}
spec:
  endpoints:
    - fqdn: {hostname: portal.origin.example.net, port: 443}
  tls:
    sni: portal.origin.example.net
    wellKnownCACertificates: System
---
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata: {name: staff-origin, namespace: retail-prod}
spec:
  endpoints:
    - fqdn: {hostname: staff.origin.corp.example.net, port: 443}
  tls:
    sni: staff.origin.corp.example.net
    caCertificateRefs:
      - {group: "", kind: ConfigMap, name: staff-origin-ca}
```

The HTTPRoute names the Backend with group gateway.envoyproxy.io and kind
Backend. The upstream port belongs to the endpoint; omitting group/kind can
select a Service and is denied. Use separate Backends for weighted canary
targets; each origin must be allowed by matching egress policy/firewall. Envoy
resolves FQDN, sends SNI (Kyverno requires SNI equal endpoint FQDN) and verifies
upstream chain/DNS identity against the approved origin. Preserve client-facing
Host/`:authority`; origins must accept that authority. SNI does not rewrite HTTP
headers; arbitrary hostname rewrites require separately approved profile.

### 8.4 Network enforcement

Envoy resolves FQDNs at runtime; admission cannot guarantee where a later DNS
answer points. Constrain data-plane pods using enforcing CNI and regional egress
firewall. The default origin egress for a Tenant Namespace is empty: the
Namespace initializer creates `edge-default-deny-egress`, a
`CiliumNetworkPolicy` selecting Envoy proxy pods with `egress: []`, which
isolates egress and allows nothing (including DNS). Teams own additional
`CiliumNetworkPolicy` allow rules in their Namespace for dedicated Gateway
proxies (for example cluster DNS plus approved origin FQDNs/ports); Kyverno
protects the empty baseline from team modification/deletion but allows team
policies. Shared Gateways live in platform namespaces and one proxy serves
multiple Tenants, so namespaced team policies cannot select them; shared-pool
egress allowlists remain administrator-managed namespaced Cilium policies in
`edge-public-system`/`edge-private-system`. A cluster-wide `egressDeny` policy
selects all Envoy proxy pods and blocks cluster Service/Pod/node/API/metadata/
loopback/link-local/platform ingress networks even if a team/admin policy or DNS
answer permits them. The regional firewall independently allows only approved
networks/ports/resolvers. Use dedicated Gateways when a team must own its egress
allowlist; shared pool allowlists apply to all Tenants on that pool. Account for
IPv4/IPv6, aliases, split DNS, address rotation, NAT and outbound source IPs.
Do not allow arbitrary private ranges for internal origins.

### 8.5 Kyverno enforcement

Install Kyverno through platform Argo CD. Use policies.kyverno.io/v1
ValidatingPolicy with CEL, validationActions Deny, failurePolicy Fail and
disabled background evaluation. Scope policies to all Namespaces carrying
`capsule.clastix.io/tenant`; require `edge.example.com/metadata-ready=true` and
derived Tenant metadata. Give Kyverno namespace-scoped read access via Capsule
`additionalRoleBindings` (`kyverno-edge-reader` ClusterRole); no Secret read.
Keep CEL resource.Get/resource.List enabled. Do not translate to native
Kubernetes admission policy lacking Kyverno's resource library.

Example ListenerSet policy:

```yaml
apiVersion: policies.kyverno.io/v1
kind: ValidatingPolicy
metadata:
  name: edge-listenerset
spec:
  validationActions: [Deny]
  failurePolicy: Fail
  evaluation:
    background:
      enabled: false
  matchConstraints:
    namespaceSelector:
      matchExpressions:
        - {key: capsule.clastix.io/tenant, operator: Exists}
    resourceRules:
      - apiGroups: ["gateway.networking.k8s.io"]
        apiVersions: ["v1"]
        operations: [CREATE, UPDATE]
        resources: [listenersets]
  variables:
    - name: namespace
      expression: resource.Get("v1", "namespaces", "", object.metadata.namespace)
    - name: labels
      expression: variables.namespace.metadata.?labels.orValue({})
    - name: annotations
      expression: variables.namespace.metadata.?annotations.orValue({})
    - name: policy
      expression: >-
        json.unmarshal(resource.Get("v1", "configmaps", "edge-platform-system", "edge-platform-policy").data["policy.json"])
    - name: parent
      expression: object.spec.parentRef
    - name: zones
      expression: >-
        ('edge.example.com/zones' in variables.annotations ?
          variables.annotations['edge.example.com/zones'].split(',') : [])
  validations:
    - expression: >-
        !has(variables.namespace.metadata.deletionTimestamp) &&
        variables.annotations['edge.example.com/metadata-ready'] == 'true' &&
        variables.labels['edge.example.com/organization'] != '' &&
        variables.labels['edge.example.com/region'] != ''
      message: A current, initialized Tenant Namespace is required.
    - expression: >-
        ((variables.parent.name == 'shared-public' &&
          variables.parent.namespace == 'edge-public-system' &&
          variables.labels['edge.example.com/shared-public'] == 'true') ||
         (variables.parent.name == 'shared-private' &&
          variables.parent.namespace == 'edge-private-system' &&
          variables.labels['edge.example.com/shared-private'] == 'true'))
      message: Select the exact shared Gateway authorized by Tenant entitlement.
    - expression: >-
        size(object.spec.listeners) == 1 &&
        object.spec.listeners.all(l,
          l.name == string(object.metadata.namespace) + '-' + string(object.metadata.name) &&
          has(l.hostname) &&
          l.hostname.matches('^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$') &&
          variables.zones.exists(z, z != '' && (l.hostname == z || l.hostname.endsWith('.' + z))) &&
          !variables.policy.?reservedHostnames.orValue([]).exists(r,
            l.hostname == r ||
            (r.startsWith('*.') && l.hostname.endsWith(r.substring(1)) && size(l.hostname) > size(r.substring(1)))) &&
          l.protocol == 'HTTPS' && l.port == 443 && has(l.tls) && l.tls.mode == 'Terminate' &&
          size(l.tls.certificateRefs) == 1 &&
          l.tls.certificateRefs.all(r,
            has(r.name) && r.name != '' &&
            (!has(r.kind) || r.kind == 'Secret') &&
            (!has(r.group) || r.group == '') &&
            (!has(r.namespace) || r.namespace == object.metadata.namespace)) &&
          l.allowedRoutes.namespaces.from == 'Same' &&
          size(l.allowedRoutes.kinds) == 1 &&
          l.allowedRoutes.kinds.all(k, k.kind == 'HTTPRoute'))
      message: Use one authorized HTTPS listener with a local TLS Secret and same-namespace HTTPRoutes.
```

Required policy coverage:

| Object | Required checks |
|---|---|
| Namespace | Team Tenant owners may create only the Capsule Tenant label; protected `edge.example.com/*` metadata and platform Namespace deletion are admin/controller-only; probe/pool/legacy labels removed by initializer |
| Dedicated Gateway | Entitled class, one exact-host HTTPS/443 listener in Tenant zones/not reserved, local Secret reference, allowedRoutes Same HTTPRoute only, no infrastructure/address/TLS/scope overrides |
| ListenerSet | Exact shared Gateway parent authorized by entitlement; one listener `<namespace>-<listenerset>`, exact host in Tenant zones/not reserved, no section targeting, HTTPS/443 TLS Terminate, one local Secret, no TLS options, Same HTTPRoutes only |
| HTTPRoute | One exact canonical hostname in Tenant zones/not reserved; one explicit local parent and sectionName matching a listener hostname in local ListenerSet or dedicated Gateway via live lookup; reject direct shared Gateway parents |
| Backend | One static FQDN endpoint with valid DNS hostname/port, fixed SNI equal to FQDN, verification enabled, exactly one trust source: System or one local CA ConfigMap labelled `edge.example.com/origin-ca=true`; deny insecure verification, raw IPs, sockets, KubernetesService, DynamicResolver, fallback, arbitrary Secret refs and unapproved fields; destination/TLS immutable; no name reuse while referenced |
| Every backendRef | Explicit gateway.envoyproxy.io group, Backend kind, same namespace, no port override, existing Backend; reject Service, ExternalName, ServiceImport, mirrors and filter-based upstreams; reachability/exposure by egress policy/firewall |
| Route rules | Exact/PathPrefix matches only, positive total weight, up to four targets, request timeout 1–60s, no filters/mirroring/redirects/retries/session persistence/identity header changes |
| Certificate | Team Certificate must reference local namespaced Issuer kind (`issuerRef.kind: Issuer`), non-empty secretName; no ClusterIssuer kind; CertificateRequests/Orders/Challenges cert-manager-only |
| Metadata | Allowlisted tooling annotations on edge resources; protect platform labels; deny arbitrary ownerReferences/controller injection; team metadata cannot change protected Namespace fields |
| Cilium egress policy | Protect controller-owned `edge-default-deny-egress` (`egress: []`) from team modification/deletion; allow teams to create/update/delete their own `CiliumNetworkPolicy` allow rules in Tenant Namespaces |
| Extensions/workloads | Deny unreviewed route kinds, ReferenceGrants, Envoy policies/patch/EnvoyProxy, workloads, Services, EndpointSlices, RBAC/team policy objects and token/exec access; allow Capsule/platform RoleBindings and cert-manager controller operations only |
| Status | Team identities cannot write Gateway API, Backend, Certificate or Issuer status |

Validate all rules/targets, require matching Namespace/name, treat omitted
Gateway API namespace/group/kind fields by native defaults. Canary uses a second
egress-approved Backend and relative weights 90/10; Envoy handles distribution.

### Runtime protection

Kyverno checks Backend/route writes independently and uses resource.Get for
referenced Backends/CA ConfigMaps. Make destination/TLS immutable; replacement
uses a new name; prevent name reuse while referenced. Admission does not revoke
running connections. On origin withdrawal remove the origin from the governing egress policy
(team CiliumNetworkPolicy for dedicated Gateways, administrator shared-pool
policy for shared Gateways) and regional firewall first, freeze new references,
drain/terminate connections, remove affected Backend/listener/route and confirm
forwarding stops. Shared egress/firewall changes may affect other Tenants on a
shared pool; prefer dedicated proxy/listener isolation for Tenant-scoped
revocation. Monitor
origin DNS/TLS failures, 5xx, connect timeouts and policy drift. For a revoked
hostname delete only the affected team's ListenerSet/listener or ask the team to
do so; never edit administrator shared Gateways. Track revocation latency and
page if proxy keeps serving. Withdrawing DNS alone is insufficient because
clients can reach Gateway IPs directly. No platform probe exists; use direct
origin/Gateway probes for qualification and monitoring.

## 9. GitOps and day-two workflow

### Platform repository

| Path | Contents |
|---|---|
| foundation/paris/ | CRDs/controllers, Envoy Gateway config/profiles/GatewayClasses, regional policy, shared Gateways, platform base certificates/issuers, tenant-scoped ClusterRoles, Kyverno policies (including empty-default egress baseline protection), shared-pool egress Cilium policies and cluster-wide forbidden deny, release pins |
| tenants/paris/retail/ | Capsule Tenant (rights annotations, owners/roles), origin CA source templates |

Use administrator ApplicationSets with trusted destinations. Argo CD owns
foundation and Tenants only. Never include team Namespaces, Issuer/Certificate/
Secrets, Backends, ListenerSets, Gateways, HTTPRoutes or controller-created
Namespace baselines in platform Applications. Keep tenant credentials separate.
Block automatic pruning of Tenants/namespaces; preserve resources on deletion.

### Team workflow

1. As Tenant owner create Namespace with only `capsule.clastix.io/tenant`; wait
   for `edge.example.com/metadata-ready=true`; inspect protected Namespace
   metadata (zones/entitlements) and confirm origin allowed by administrator
   egress policy/firewall.
2. Apply external Backend (section 8), then create your namespaced cert-manager
   Issuer and Certificate (or own TLS Secret) in the Namespace.
3. Apply shared ListenerSet or dedicated Gateway with local TLS Secret and
   hostname inside Tenant zones. For dedicated Gateways, add your own
   `CiliumNetworkPolicy` allowing DNS and approved origins (the Namespace default
   `edge-default-deny-egress` is empty). Point your DNS at Gateway
   `status.addresses`.
4. Apply HTTPRoute with local parent+sectionName matching the listener and exact
   hostname. Inspect Gateway/ListenerSet/HTTPRoute status and direct TLS yourself.
5. Edit rules/TLS/DNS directly with chosen owner. For team GitOps store only
   team-owned specs and reconcile in dependency order. Roll back by restoring a
   prior manifest after revalidating rights/egress policy. Native API writes are
   not an atomic multi-object release.

```bash
export NS=retail-prod
kubectl auth can-i create httproutes.gateway.networking.k8s.io -n "$NS"
kubectl auth can-i create issuers.cert-manager.io -n "$NS"
kubectl auth can-i create clusterissuers.cert-manager.io  # expected no
kubectl get namespace "$NS" -o yaml
kubectl apply --server-side --field-manager=portal-team -n "$NS" -f backend.yaml
kubectl apply --server-side --field-manager=portal-team -n "$NS" -f issuer-certificate.yaml
kubectl wait -n "$NS" --for=condition=Ready certificate/portal-tls --timeout=10m
kubectl apply --server-side --field-manager=portal-team -n "$NS" -f listenerset.yaml
kubectl get listenersets.gateway.networking.k8s.io portal -n "$NS" -o yaml
kubectl get gateway shared-public -n edge-public-system -o jsonpath='{.status.addresses}'
# create/update team DNS for portal.example.com to the Gateway address, then:
kubectl apply --server-side --dry-run=server -n "$NS" -f route.yaml
kubectl apply --server-side --field-manager=portal-team -n "$NS" -f route.yaml
kubectl get httproute main -n "$NS" -o yaml
```

The Portal API/GUI uses authorized Namespace metadata `get`, namespaced lists
for Backends, Issuers, Certificates, ListenerSets, Gateways, HTTPRoutes and
Cilium egress policies, `ResourceQuota` reads, and server-side apply with field
manager `edge-portal`/force=false. It shows protected Namespace metadata/quota,
host/listener/Gateway address, certificate status and failure reasons. Surface
conflicts/upstream admission errors instead of force-applying another manager's
fields. The Next.js web GUI (Tailwind CSS + shadcn/ui) provides forms for common
objects plus raw JSON apply/edit/delete, and the API also supports bearer-token
access for CLI/automation; neither has a shared admin credential or Secret
read/write endpoint in the generic API. `/k8s` remains available for clients
that need list/watch streaming directly.

### Migration from earlier Domain-based drafts

Inventory live objects/tracking metadata/managed fields; back up manifests and
test on a disposable Namespace. Freeze old writers, disable automated pruning/
self-healing for affected Applications, remove transferred objects from desired
sets without deleting live resources, and verify sync neither prunes nor
recreates them. Migrate from the earlier Domain CRD/origin catalog/platform DNS
model by letting teams create Issuer/Certificate/ListenerSet/Gateway manifests
and DNS records, creating ReplicaSets/DNS pointing at Gateway addresses, removing
Domain/catalog objects and platform certificate/DNS ownership, and deleting the
Domain CRD/controller only after all migrated manifests are verified. Never run
platform and team DNS/certificate writers for the same hostname concurrently.

### Migration from Service backends

Inventory every backendRef including weighted targets. Obtain an external origin
approved by administrator egress policy/firewall, probe through a test binding,
replace complete route backend lists and confirm responses. Block rollout where
no external replacement exists. Rollback uses a previously validated external
origin or disables the binding.

## 10. Regional operations

- **Capacity.** Start with two shared pools and dedicated GatewayClasses.
  Dedicated Gateway egress is empty by default until teams add Cilium policies;
  shared pools use administrator Cilium policies. Tenant
  namespace quota defaults to 20 via `namespaceOptions.quota`; Namespace
  baseline quota is 2 Gateways (0 without dedicated entitlement), 50 HTTPRoutes,
  10 ListenerSets (0 without shared entitlement), 20 Backends, 10 Certificates
  and 10 Issuers. Set proxy compute budgets in actual proxy namespace. Limit
  shared traffic per Tenant Namespace with tested administrator policy.
- **Availability.** Spread proxy replicas across zones with PDB/graceful
  draining/provider health checks. Size surviving zones from measured peak; test
  1,300 req/s with one zone unavailable at 1,000 req/s peak. Test controller
  restarts independently of proxy survival. Teams own DNS failover/TTLs.
- **Observability.** Track per-Namespace request rates, latency, HTTP errors,
  active connections, saturation, config rejects, endpoint health, DNS/upstream
  TLS failures and certificate expiry (warn 21 days, page 7 days). Keep request
  IDs in traces/logs; redact credentials/cookies; enforce Tenant Namespace
  filtering in telemetry.
- **Control outages.** If Namespace initializer stops, new Namespaces remain
  unready (`metadata-ready` absent) and edge admission fails closed; existing
  traffic continues. If Kyverno unavailable, protected writes fail closed. Portal
  outage must not interrupt CLI sessions. Full region outage requires local
  recovery; platform has no cross-region DNS steering.
- **Recovery.** Back up Kubernetes state including team-created Namespaces/
  Issuer/Certificate/Secrets/Backends/ListenerSets/Gateways/HTTPRoutes/Tenant
  annotations and controller config. Platform Git alone cannot restore direct
  user changes. Protect backups containing Secrets. Reconcile restored ownership
  (Tenant/Namespace UID) against live DNS/Gateway addresses before enabling
  writes.

### Planned retirement

Teams remove/redirect DNS, drain traffic, delete HTTPRoutes, ListenerSet or
dedicated Gateway listener, Backend, and team Certificate/Issuer/Secrets.
Platform administrators delete the Tenant Namespace only after all routing, TLS,
DNS and egress approval references are accounted for; preserve shared Gateways.
Tenant owners do not receive `capsule-namespace-deleter`, so Namespace deletion
is platform/admin-controlled. Verify Namespace UID and never delete a Tenant with
active Namespaces; Capsule may cascade Namespaces on Tenant deletion by default,
so block Tenant deletion until retirement/reassociation review. Document a
break-glass path for unreachable owners/stuck finalizers. The Namespace
initializer's baseline resources, CA copies and metadata-get bindings are
Namespace-scoped/controller-owned and clean up or reconcile with the Namespace
or Tenant metadata changes. Direct listener/route deletion may cause immediate
downtime; planned retirement starts with DNS/traffic drain.

## 11. Installation and qualification

Require gateway.networking.k8s.io/v1 ListenerSet, Gateway.spec.allowedListeners,
Envoy Gateway with Backend CRD/ListenerSet parent routing/cross-namespace TLS
delegation, Kyverno policies.kyverno.io/v1 ValidatingPolicy with resource.Get/
resource.List, cert-manager namespaced Issuer/Certificate, and Capsule Tenant
owner custom clusterRoles/additionalRoleBindings/owner-promotion controls.
Configure Capsule user/group scope for intended Tenant owners and strict-RBAC
bindable ClusterRoles. Require Cilium CRDs/CNI (or translate the reference
Cilium policies to the installed enforcing CNI) for the empty default-deny
egress baseline and team allow rules. Pin releases; do not assume latest docs
describe installed release. Block onboarding if any feature is missing.

```bash
kubectl explain backend.spec.tls --api-version=gateway.envoyproxy.io/v1alpha1
kubectl explain backend.spec.endpoints --api-version=gateway.envoyproxy.io/v1alpha1
kubectl explain listenerset.spec.parentRef --api-version=gateway.networking.k8s.io/v1
kubectl explain gateway.spec.allowedListeners --api-version=gateway.networking.k8s.io/v1
kubectl explain validatingpolicy.spec --api-version=policies.kyverno.io/v1
kubectl apply --dry-run=server --validate=strict -f examples/team/retail-prod/shared/listenerset.yaml
```

Run Kyverno CLI compile/live smoke tests, test Namespace creation through
Capsule/the initializer, verify shared Gateway attachedListenerSets/status and
direct TLS using team-created Issuer/Certificate and user-managed DNS. Pin and
record tested versions/image digests for Kubernetes, Kyverno, Gateway API, Envoy
Gateway, Capsule, Argo CD, cert-manager, CNI and provider LB. Choose single
installer for shared CRDs. Qualify environment-specific issuer, OIDC, egress,
DNS and cloud settings.

| Workstream | Deliverable |
|---|---|
| Foundation | OIDC, enforcing CNI (Cilium reference) with empty-default egress baseline and forbidden-destination deny, Argo CD, Capsule (owner custom roles/user scopes), Gateway API, Envoy Gateway, public/internal profiles, platform base issuers |
| Custom platform components | Namespace initializer controller (derived metadata, baseline quota/NetworkPolicy/CA copies/metadata get), optional browser session service |
| Tenant/Namespace self-service | Tenant rights annotations templates, tenant-scoped ClusterRoles, Capsule owner/additional bindings, team Issuer/Certificate and Gateway API examples, egress approval workflow, CLI docs, optional Portal JSON API and Next.js web GUI |
| Production qualification | Negative authorization tests, outage drills, capacity measurements, restore rehearsal, team DNS/TLS qualification |

## 12. Acceptance tests

| ID | Exercise | Required result |
|---|---|---|
| A01 | Apply Backend/Issuer/Certificate/ListenerSet/Gateway/route with kubectl while portal unavailable | Independent credentials work; Gateway API/Envoy serves route; TLS Secret from team Certificate or own Secret |
| A02 | Attempt to read platform resources, modify Tenant/regional policy or write another Tenant Namespace; verify team RBAC | All denied, audit shows original identity; team custom ClusterRoles permit only own Namespace edge/TLS/Secret objects, never workloads/RBAC/ClusterIssuers/internal cert-manager resources/status |
| A03 | Two Tenant Namespaces configure the same hostname | Gateway/Envoy listener conflict reported; not both served; no platform claim/DNS state |
| A04 | Omit sectionName, mismatch listener hostname or attach route to direct shared Gateway parent | Kyverno/Gateway denies before persistence/serving |
| A05 | Configure two Tenant Namespaces on one shared endpoint | Both serve correct TLS/backend; neither can attach to other listener; initializer metadata/quotas correct |
| A06 | Dedicated Gateway with wrong class, overrides, cross-namespace/foreign Secret or hostname outside zones | Rejected; approved Gateway programs with team-issued Secret; DNS points at its status addresses |
| A07 | Test private Gateway externally and internally | Public access fails; authorized internal HTTPS succeeds |
| A08 | Withdraw origin from governing egress policy/firewall (team policy for dedicated, admin shared-pool policy for shared) | New forwarding stops, reattachment disallowed, unrelated routes healthy; shared pool isolation note respected |
| A09 | Apply 90/10 route to healthy allowed external origins | Secondary receives 9–11% of 10,000 independent requests |
| A10 | Sync platform Argo CD after direct team route/ListenerSet change | No team resource overwritten/pruned/adopted; initializer baseline remains controller-owned |
| A11 | Restart Namespace initializer mid-reconcile and create concurrent Namespaces | Idempotent recovery; metadata/quota/CA/metadata-get correct, healthy reconcile stable, no duplicate resources |
| A12 | Revoke live hostname listener/egress and probe directly | Endpoint stops serving revoked binding; other hostnames healthy; no platform DNS/probe involved |
| A13 | Drain Tenant Namespace and remove as admin | Shared endpoint, other Namespaces and unrelated origins survive; DNS removed by team; baselines cleaned |
| A14 | Restore cluster backup and reconcile team DNS to Gateway addresses | Team objects/Secrets return; initializer reconcilers baselines; ownership/metadata consistent |
| A15 | Lose one zone at pilot load | Surviving targets available within error budget |
| A16 | Reference in-cluster Service, ServiceImport, cross-namespace Backend/Secret | Rejected before persistence |
| A17 | Tenant owner creates Namespace with only Capsule label; unauthorized Namespace/self-granted labels attempt ListenerSet | Initializer derives protected metadata; minimal Namespace allowed; protected label self-grant denied; unauthorized ListenerSet denied/Gateway rejects; no hostname served |
| A18 | Change Secret namespace, add second listener, listener name mismatch, add TLS options or bypass via direct shared Gateway parent | Kyverno denies each write |
| A19 | Disable Tenant/Namespace lookup or take Kyverno offline | Protected writes fail closed; initializer marks error/no metadata-ready; existing traffic/probes independent remain healthy |
| A20 | Delete one Tenant ListenerSet and sync platform Argo CD | Other hostnames available; no tenant listener recreated on shared Gateway |
| A21 | Change team DNS answer to forbidden internal address | Cluster-wide egressDeny overrides team/admin Cilium allow policies and prevents connection to target |
| A22 | Present untrusted/expired/wrong-name origin certificate | Upstream connection fails without plaintext fallback |
| A23 | Probe public/private origins/Gateway | Verify approved address, outbound source IP, SNI, HTTP authority, port; team DNS points at Gateway addresses |
| A24 | Submit dynamic resolver, socket, raw IP, SNI mismatch, ClusterIssuer Certificate, unlabelled CA ConfigMap or delete baseline egress policy | Kyverno denies each attempt including updates; team Cilium allow policies are permitted while `edge-default-deny-egress` stays empty/protected |
| A25 | Rotate team-managed DNS between approved addresses | New connections converge within measured DNS/connection-drain budget |
| A26 | Change Tenant entitlements/zones/CA source and reconcile | Initializer updates protected Namespace metadata/quota/CA copies/metadata-get binding; unauthorized labels removed; team routing objects untouched |

## 13. Upstream implementation references

- [Capsule namespace assignment and owner references](https://projectcapsule.dev/docs/tenants/namespaces/)
- [Capsule tenant permissions](https://projectcapsule.dev/docs/tenants/permissions/), [resource replication](https://projectcapsule.dev/docs/replications/global/) and [configuration](https://projectcapsule.dev/docs/operating/setup/configuration/)
- [Gateway API resource specification](https://gateway-api.sigs.k8s.io/reference/api-spec/1.5/spec/), [cross-namespace routing](https://gateway-api.sigs.k8s.io/guides/user-guides/multiple-ns/) and [ListenerSet guide](https://gateway-api.sigs.k8s.io/guides/user-guides/listener-set/)
- [Envoy Gateway quickstart](https://gateway.envoyproxy.io/latest/tasks/quickstart/), [GatewayClass](https://gateway.envoyproxy.io/latest/api/gateway_api/gatewayclass/), [ListenerSets](https://gateway.envoyproxy.io/latest/tasks/traffic/listener-sets/), [Backend routing](https://gateway.envoyproxy.io/docs/tasks/traffic/backend/) and [Backend TLS settings](https://gateway.envoyproxy.io/latest/api/extension_types/)
- [cert-manager Certificate](https://cert-manager.io/docs/usage/certificate/) and [Issuer](https://cert-manager.io/docs/configuration/)
- [Argo CD ApplicationSet Git generator](https://argo-cd.readthedocs.io/en/latest/operator-manual/applicationset/Generators-Git/), [projects](https://argo-cd.readthedocs.io/en/stable/user-guide/projects/) and [sync options](https://argo-cd.readthedocs.io/en/stable/user-guide/sync-options/)
- [Kubernetes authentication](https://kubernetes.io/docs/reference/access-authn-authz/authentication/) and [RBAC](https://kubernetes.io/docs/reference/access-authn-authz/rbac/)
- [Kyverno ValidatingPolicy](https://kyverno.io/docs/policy-types/validating-policy/) and [CEL resource lookups](https://kyverno.io/docs/policy-types/cel-libraries/)
