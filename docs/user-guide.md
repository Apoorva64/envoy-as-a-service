# Edge platform user guide (Tenant owners and team members)

This guide is for teams using the regional edge platform. It covers how to
create a Namespace, manage your own TLS and DNS, route to external origins and
control egress. For operator/admin procedures see
[`operations.md`](operations.md); cloud-provider comparisons are in
[`cloud-provider-parallels.md`](cloud-provider-parallels.md).

## 1. What the platform gives you

The platform runs shared Envoy Gateway proxies and Kubernetes admission controls
in one regional cluster. Your team gets:

- a Capsule **Tenant** and the right to create **Namespaces** inside it;
- **shared public/private Gateways** (one regional endpoint used by many
  Tenants) or **dedicated Gateways** (your own Envoy proxy endpoint);
- admission controls (Kyverno) that enforce safe routing, hostnames, TLS and
  egress structure;
- default namespaces baselines (quota, default-deny NetworkPolicy, empty
  default-deny Cilium egress policy, admin-provided origin CA bundles).

What the platform does **not** do:

- no custom hostname/domain CRD or API;
- no DNS record creation/update/withdrawal;
- no platform certificate issuance or renewal for your hostnames;
- no platform endpoint probe.

You own your Namespace resources, **your cert-manager Issuer/Certificate (or
TLS Secret), your DNS records and, on dedicated Gateways, your Cilium egress
allow rules**.

```mermaid
flowchart LR
  U[Users / clients] -->|DNS record you manage| GW[Shared or dedicated Gateway address]
  GW --> E[Envoy Gateway proxy]
  E -->|HTTPS Backend + Cilium egress policy| O[External HTTPS origin]
  CM[cert-manager] -->|TLS Secret| GW
```

## 2. Your Tenant rights

The platform administrator configures these admin-owned annotations on the
Capsule Tenant:

```yaml
metadata:
  annotations:
    edge.example.com/entitlements: "shared-public,shared-private,dedicated-public,dedicated-private"
    edge.example.com/zones: "example.com,corp.example.com"
```

- `entitlements` controls which shared Gateways / dedicated GatewayClasses you
  may use. The Namespace initializer copies these to protected Namespace labels
  (`edge.example.com/shared-public`, `edge.example.com/dedicated-public`, ...).
- `zones` controls which DNS zones your ListenerSet/Gateway listener hostnames
  may use. It is copied to the protected Namespace annotation
  `edge.example.com/zones`.
- Platform-reserved hostnames (for example `health.edge.example.com` and
  `*.edge.example.com`) cannot be requested.

You cannot edit Tenant annotations or protected Namespace metadata. Ask a
platform administrator to change your rights; the initializer will reconcile
your Namespace automatically.

## 3. Create a Namespace

As a Capsule Tenant owner, create a Namespace with only the Tenant label. The
Namespace name is your project identity; there is no `project` or `environment`
label.

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: retail-prod
  labels:
    capsule.clastix.io/tenant: retail
```

```bash
kubectl apply -f namespace.yaml
kubectl wait --for=jsonpath='{.metadata.annotations.edge\.example\.com/metadata-ready}'=true namespace/retail-prod --timeout=2m
```

Capsule validates the Tenant namespace quota, sets the Tenant ownerReference and
binds your custom ClusterRoles. The platform Namespace initializer then sets
protected metadata and creates baselines:

```yaml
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

Baseline quota created from Tenant entitlements:

| Resource | Limit |
|---|---|
| Gateways | 2 if dedicated entitlement enabled, else 0 |
| HTTPRoutes | 50 |
| ListenerSets | 10 if shared entitlement enabled, else 0 |
| Backends | 20 |
| Certificates | 10 |
| Issuers | 10 |

Also created:

- `NetworkPolicy/default-deny-all` (selects pods without Envoy Gateway's
  `gateway.envoyproxy.io/owning-gateway-name` label, so team application
  workloads stay denied while a dedicated Gateway's Envoy proxy pods created in
  this Namespace are governed by Cilium egress policy);
- `CiliumNetworkPolicy/edge-default-deny-egress` with `egress: [{}]` (one empty
  default-deny for Envoy proxy pods; see section 7);
- replicated admin origin CA ConfigMaps (for example `staff-origin-ca`);
- a resourceNames-limited ClusterRole/Binding letting Tenant members `get` only
  this Namespace's metadata.

If initialization fails, check:
`kubectl get namespace <ns> -o jsonpath='{.metadata.annotations.edge\.example\.com/metadata-error}'`.
Missing Tenant `entitlements`/`zones`, an unknown entitlement, a stopped
controller or a missing Cilium CRD prevents `metadata-ready=true`.

## 4. What your team can and cannot do

Your Tenant owner roles are custom ClusterRoles, not Capsule's default `admin`:

| Role | Typical grants |
|---|---|
| `edge-editor` | ListenerSets, HTTPRoutes, Backends, cert-manager `Issuer`/`Certificate`, Namespace `Secret`s, `CiliumNetworkPolicy`, read-only `Event`s |
| `dedicated-gateway-editor` | Dedicated `Gateway` resources |
| `edge-viewer` (via `additionalRoleBindings`) | Read-only Backends, ListenerSets, HTTPRoutes, Gateways, Certificates/Issuers, Events |
| `kyverno-edge-reader` | Used by Kyverno admission to read policy inputs; bound by Capsule |

Not granted to team identities: workloads/Pods, Services, RBAC writes,
ClusterIssuers, cert-manager internal resources
(CertificateRequests/Orders/Challenges), status writes, access to other
Namespaces, or namespace deletion. Envoy Gateway runs in `GatewayNamespace`
deployment mode, so for a dedicated Gateway it creates the controller-owned
Envoy proxy Deployment, Service and ServiceAccount in your Namespace; teams do
not manage those infrastructure objects. Admins/platform automation delete
Namespaces after retirement.

## 5. TLS: create your own Issuer and Certificate

Create a namespaced cert-manager `Issuer` and a `Certificate` that references
it. Kyverno requires `issuerRef.kind: Issuer` (a local namespaced Issuer), not
`ClusterIssuer`, and a non-empty `secretName`.

```yaml
apiVersion: cert-manager.io/v1
kind: Issuer
metadata:
  name: portal-issuer
  namespace: retail-prod
spec:
  selfSigned: {} # replace with your team's ACME/CA Issuer
---
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: portal-tls
  namespace: retail-prod
spec:
  secretName: retail-prod-portal-tls
  dnsNames:
    - portal.example.com
  issuerRef:
    group: cert-manager.io
    kind: Issuer
    name: portal-issuer
  privateKey:
    algorithm: ECDSA
    size: 256
    rotationPolicy: Always
  usages:
    - server auth
    - digital signature
    - key encipherment
```

```bash
kubectl apply -n retail-prod -f issuer-certificate.yaml
kubectl wait -n retail-prod --for=condition=Ready certificate/portal-tls --timeout=10m
kubectl get secret retail-prod-portal-tls -n retail-prod
```

Notes:

- The example `selfSigned` issuer is a structural placeholder; browsers will
  not trust it. Replace it with your team's approved ACME or CA issuer.
- You may create credentials `Secret`s in your Namespace for your Issuer (for
  example DNS-01/CA credentials). Teams own their Namespace Secrets; no platform
  TLS keys are stored there.
- You may also create your own TLS `Secret` directly and reference it in the
  listener; cert-manager is not mandatory then.
- You can reuse one Issuer for several Certificates/listeners.
- Teams cannot create `ClusterIssuer` (cluster-scoped) or modify
  `CertificateRequest`/`Order`/`Challenge` objects.

## 6. Choose shared or dedicated exposure

| | Shared Gateway | Dedicated Gateway |
|---|---|---|
| Endpoint | Regional shared public/private Gateway endpoint | Independent Envoy proxy endpoint per Gateway |
| Created by | Platform admin | You, in your Namespace |
| Listener object | `ListenerSet` | `Gateway` |
| Parent reference on route | `kind: ListenerSet` + local ListenerSet name | Local Gateway name |
| Listener name | Must be `<namespace>-<ListenerSet name>` | Your chosen name for the single listener |
| TLS Secret | Local team-owned Secret | Local team-owned Secret |
| Egress policy | Administrator-managed shared-pool Cilium policy | Controller default-empty + your `CiliumNetworkPolicy` allow rules |
| SNAT/egress IP | Shared proxy egress IPs (admin-managed) | Can be isolated per Gateway/proxy pool (admin network config) |
| Best for | Standard public/private hostnames sharing regional capacity | Team-owned egress policy, isolated endpoint/SNAT, dedicated capacity |

Both modes use one HTTPS/443 listener per ListenerSet/Gateway in this profile.

### 6.1 Shared exposure example

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: ListenerSet
metadata:
  name: portal
  namespace: retail-prod
spec:
  parentRef:
    name: shared-public
    namespace: edge-public-system
  listeners:
    - name: retail-prod-portal
      hostname: portal.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: retail-prod-portal-tls
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute
```

Rules enforced by Kyverno:

- Namespace must be initialized (`metadata-ready=true`) and have the relevant
  shared entitlement label.
- Parent must be exactly `shared-public` in `edge-public-system` or
  `shared-private` in `edge-private-system` for the matching entitlement.
- Listener name must equal `<namespace>-<ListenerSet name>` (for example
  `retail-prod-portal`).
- Exactly one listener, HTTPS/443, TLS Terminate, no custom TLS options,
  exactly one local Secret reference, allowedRoutes Same-namespace HTTPRoutes.
- Hostname must be exact lowercase ASCII, inside Tenant `zones`, not wildcard,
  not IP, and not reserved.

Private example: ListenerSet `staff`, listener/Secret
`retail-prod-staff`/`retail-prod-staff-tls`, parent `shared-private` in
`edge-private-system`, hostname `staff.corp.example.com`.

### 6.2 Dedicated exposure example

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: web
  namespace: retail-prod
spec:
  gatewayClassName: edge-public
  listeners:
    - name: web
      hostname: dedicated.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: web-tls
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute
```

Kyverno requires an entitled class (`edge-public` or `edge-private` depending on
Tenant entitlement), one exact-host HTTPS/443 listener inside Tenant zones and
not reserved, one local Secret reference, and no addresses, infrastructure,
allowedListeners, TLS options or scope overrides.

Envoy Gateway creates the dedicated Gateway's Envoy proxy Deployment, Service
and ServiceAccount in `retail-prod` (Gateway Namespace deployment mode) and
exposes it through a LoadBalancer Service whose external address is reported on
the Gateway. Those objects are controller-owned; team RBAC and Kyverno deny
team writes to workloads, Services and ServiceAccounts. The proxy's outbound
traffic is governed by the Cilium policies in section 8.

## 7. DNS: you point it at the Gateway address

The platform does not create or update DNS records.

```bash
# Dedicated Gateway address (readable by Tenant members in their own Namespace)
kubectl get gateway web -n retail-prod -o jsonpath='{.status.addresses}'

# Shared Gateway addresses (platform-admin read; Tenant users use Admin console
# -> Gateways & egress -> Shared Gateways or ask a platform administrator)
kubectl get gateway shared-public -n edge-public-system -o jsonpath='{.status.addresses}'
kubectl get gateway shared-private -n edge-private-system -o jsonpath='{.status.addresses}'
```

Create an A/AAAA/CNAME/alias record for your hostname pointing at the reported
Gateway address(es) using your team's DNS provider. Tenant members cannot list
Gateways in the platform namespaces; use the Admin console or ask a platform
administrator for shared Gateway addresses. You own TTLs, rotation,
health/failover and cleanup. Do not point DNS at a Gateway before Envoy Gateway
reports addresses/Programmed status.

## 8. Egress: default empty for dedicated Gateways

The Namespace initializer creates:

```yaml
apiVersion: cilium.io/v2
kind: CiliumNetworkPolicy
metadata:
  name: edge-default-deny-egress
  namespace: retail-prod
spec:
  endpointSelector:
    matchExpressions:
      - key: gateway.envoyproxy.io/owning-gateway-name
        operator: Exists
  egress:
    - {}       # single empty rule: default-deny, nothing allowed (including DNS)
```

For a **dedicated Gateway**, add your own `CiliumNetworkPolicy` allow rules in
your Namespace. Multiple policies are additive. Always include cluster DNS,
the Envoy Gateway xDS control-plane service (`envoy-gateway-system/envoy-gateway`
port 18000), and each approved origin FQDN/port:

```yaml
apiVersion: cilium.io/v2
kind: CiliumNetworkPolicy
metadata:
  name: web-egress
  namespace: retail-prod
spec:
  endpointSelector:
    matchLabels:
      gateway.envoyproxy.io/owning-gateway-name: web
  egress:
    - toEndpoints:
        - matchLabels:
            k8s:io.kubernetes.pod.namespace: kube-system
            k8s-app: kube-dns
      toPorts:
        - ports:
            - {port: "53", protocol: UDP}
            - {port: "53", protocol: TCP}
    - toServices:
        - k8sService:
            namespace: envoy-gateway-system
            serviceName: envoy-gateway
      toPorts:
        - ports:
            - {port: "18000", protocol: TCP}
    - toFQDNs:
        - matchName: dedicated.origin.example.net
      toPorts:
        - ports:
            - {port: "443", protocol: TCP}
```

`edge-default-deny-egress` selects the Envoy proxy pods that Envoy Gateway
creates in this Namespace for a dedicated Gateway, and `default-deny-all`
excludes those same pods. Do not modify or delete `edge-default-deny-egress`;
Kyverno denies that. A
cluster-wide deny policy still blocks metadata, loopback, link-local and cluster
service/pod/node/API CIDRs even if you allow a destination. The regional
firewall is a second administrator-owned layer; coordinate with the platform
team before relying on a new origin.

For **shared Gateways**, the proxy and egress allowlist are shared and
administrator-managed (in `edge-public-system`/`edge-private-system`). Ask the
platform team to approve a new origin for the shared pool, or use a dedicated
Gateway when you need to own egress policy/SNAT isolation.

## 9. Backend and HTTPRoute

```yaml
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata:
  name: portal-origin
  namespace: retail-prod
spec:
  endpoints:
    - fqdn: {hostname: portal.origin.example.net, port: 443}
  tls:
    sni: portal.origin.example.net
    wellKnownCACertificates: System
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: main
  namespace: retail-prod
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: ListenerSet
      name: portal
      sectionName: retail-prod-portal
  hostnames: [portal.example.com]
  rules:
    - matches:
        - path: {type: PathPrefix, value: /}
      timeouts: {request: 15s}
      backendRefs:
        - {group: gateway.envoyproxy.io, kind: Backend, name: portal-origin, weight: 100}
```

For a dedicated Gateway, replace the parent with the local Gateway, for example:

```yaml
  parentRefs:
    - name: web
      sectionName: web
```

Backend rules:

- One static FQDN endpoint with a valid DNS hostname and port; SNI must equal
  that FQDN; verification must be enabled.
- Trust is either `System` or one local CA `ConfigMap` labelled
  `edge.example.com/origin-ca=true` (for example `staff-origin-ca`, replicated
  by the initializer from the administrator source).
- Raw IPs, sockets, `KubernetesService`, `DynamicResolver`, fallback, extra TLS
  options, `insecureSkipVerify` and Secret references are denied.
- Destination and TLS settings are immutable. To change an origin, create a new
  Backend name and update the route; a Backend name cannot be reused while a
  route references it.
- Multiple Backends with relative positive weights (up to four) implement
  canaries; each destination must be allowed by your egress policy/firewall.

Route rules:

- One exact canonical hostname inside Tenant zones and not reserved.
- One explicit local parent and `sectionName` matching a listener hostname in
  the local ListenerSet or dedicated Gateway. Direct shared Gateway parent
  references are denied.
- Only `Exact`/`PathPrefix` path matches; no header/query/method/filter/
  redirect/mirror/retry/session-persistence rules.
- Request timeout 1–60 seconds when specified; up to four positive-weight
  explicit `gateway.envoyproxy.io/Backend` refs in the same Namespace, no port
  override.

## 10. End-to-end checklist

```bash
export NS=retail-prod

# 1. Namespace initialized
kubectl get namespace "$NS" -o yaml
kubectl get resourcequota,networkpolicy,configmap -n "$NS"
kubectl get ciliumnetworkpolicy -n "$NS"

# 2. Permissions
kubectl auth can-i create listenersets.gateway.networking.k8s.io -n "$NS"
kubectl auth can-i create issuers.cert-manager.io -n "$NS"
kubectl auth can-i create ciliumnetworkpolicies.cilium.io -n "$NS"
kubectl auth can-i create clusterissuers.cert-manager.io   # expected no
kubectl auth can-i create pods -n "$NS"                    # expected no

# 3. Objects
kubectl apply --server-side --field-manager=portal-team -n "$NS" -f examples/team/retail-prod/shared/backend.yaml
kubectl apply --server-side --field-manager=portal-team -n "$NS" -f examples/team/retail-prod/shared/issuer-certificate.yaml
kubectl wait -n "$NS" --for=condition=Ready certificate/portal-tls --timeout=10m
kubectl apply --server-side --field-manager=portal-team -n "$NS" -f examples/team/retail-prod/shared/listenerset.yaml
# dedicated only:
kubectl apply --server-side --field-manager=portal-team -n "$NS" -f examples/team/retail-prod/dedicated/egress-policy.yaml
kubectl apply --server-side --field-manager=portal-team -n "$NS" -f examples/team/retail-prod/shared/route.yaml

# 4. Status and DNS
kubectl get listenerset portal -n "$NS" -o yaml
kubectl get gateway web -n "$NS" -o yaml   # dedicated Gateway, if created
kubectl get httproute main -n "$NS" -o yaml
kubectl get certificate -n "$NS" -o yaml
# Shared Gateway address is platform-admin read: ask an administrator or use /admin.
```

Expected status: ListenerSet listener `Accepted=True`, `ResolvedRefs=True`,
Programmed; TLS Secret exists from cert-manager (or your own Secret); Gateway
has `status.addresses`; HTTPRoute parent `Accepted=True`,
`ResolvedRefs=True`; DNS points at the Gateway address; direct TLS check for
your hostname succeeds.

## 11. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Namespace missing `metadata-ready` | Check `edge.example.com/metadata-error`; verify Tenant `entitlements`/`zones` annotations, controller pods, Cilium CRDs. |
| `ListenerSet`/`Gateway` denied by Kyverno | Check initialized Namespace, parent/class entitlement, hostname inside Tenant zones/not reserved, listener name `<namespace>-<listenerset>`, one listener, HTTPS/443, TLS Terminate, one local Secret, allowedRoutes Same HTTPRoute, no TLS options/overrides. |
| HTTPRoute denied | Parent must be local with `sectionName` matching an existing ListenerSet/Gateway listener hostname; hostname must equal listener hostname and be inside Tenant zones/not reserved; Backend must exist locally; only exact/prefix paths, positive weights ≤4, timeout 1–60s, no filters. |
| Certificate not ready | `issuerRef.kind` must be `Issuer` with an existing local Issuer in the Namespace; check Issuer events (ACME/CA credentials, DNS-01/HTTP-01 configuration) and Certificate status. |
| Listener TLS not resolved | Secret name in `certificateRefs` must match a local Secret created by cert-manager Certificate or yourself; check ListenerSet/Gateway `ResolvedRefs` condition. |
| DNS not working | Create/update DNS yourself at Gateway `status.addresses`; check address type/TTL; platform does not manage DNS. |
| Dedicated Gateway can't reach origin/DNS | `edge-default-deny-egress` is default-deny (`egress: [{}]`) by default; add team `CiliumNetworkPolicy` allowing kube-dns and origin FQDN/port; ensure regional firewall allows origin. |
| Shared Gateway can't reach origin | Ask platform admin to approve the origin in shared pool Cilium policy/firewall, or use a dedicated Gateway. |
| Team cannot create pod/Service/ClusterIssuer/status | Intended RBAC/Kyverno boundary; use supported edge, cert-manager and Cilium resources. |

## 12. Cloud-provider parallels

See [`cloud-provider-parallels.md`](cloud-provider-parallels.md) for a detailed
mapping to AWS, Google Cloud and Azure load balancing, DNS, certificates,
network policy/NAT and multi-tenancy concepts.
