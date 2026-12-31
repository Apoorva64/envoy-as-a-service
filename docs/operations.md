# Regional operations and incident runbook — Paris

## 1. Capacity and quotas

- Foundation: two shared pools/Gateways (`shared-public`, `shared-private`) and
  dedicated GatewayClasses `edge-public`/`edge-private`.
- Capsule `Tenant.spec.namespaceOptions.quota` limits self-service Namespace
  creation (20 in the example Tenant).
- Tenant annotations control entitlements (`edge.example.com/entitlements`) and
  allowed listener DNS zones (`edge.example.com/zones`).
- The Namespace initializer sets baseline quota from Tenant entitlements:
  - Gateways: `2` when dedicated exposure is enabled, otherwise `0`
  - ListenerSets: `10` when shared exposure is enabled, otherwise `0`
  - HTTPRoutes `50`, Backends `20`, Certificates `10`, Issuers `10`
- Capsule `additionalRoleBindings` and owner custom ClusterRoles grant teams
  edge routing, team cert-manager Issuer/Certificate and Namespace Secret
  management; workloads/Services/RBAC/ClusterIssuers/status remain denied.

Inspect:

```bash
kubectl get tenant retail -o yaml
kubectl get namespaces -l capsule.clastix.io/tenant=retail -o yaml
kubectl get resourcequota,networkpolicy,configmap -n retail-prod
kubectl get gateway,listenerset,httproute,backend,certificate,issuer -n retail-prod
kubectl logs -n edge-system deploy/edge-platform-controller --tail=100
```

## 2. Availability and observability

- EnvoyProxy profiles request three proxy replicas, zone-spreading topology and
  PDB `minAvailable: 2`. Controller runs two replicas with leader election/PDB.
- Size surviving zones for measured peak load (pilot: test 1,300 req/s with one
  zone unavailable at a 1,000 req/s peak).
- Monitor per-Namespace request rate, latency, 5xx/4xx, active connections,
  saturation, Envoy config rejects, backend health, DNS/upstream TLS failures
  and certificate expiry (warn 21 days, page 7 days). The optional
  `observability/paris/prometheus-rules.yaml` covers certificate expiry and
  controller availability; adapt Envoy metric names to the installed pipeline.
- Redact credentials/cookies; enforce Tenant Namespace filtering in telemetry.
- Controller outage: existing traffic continues; new Namespaces remain without
  `metadata-ready=true` and Kyverno blocks edge resources until initialization
  completes. Kyverno/admission outage: protected writes fail closed. Portal
  outage: CLI sessions continue because there is no platform routing API.

## 3. Origin approval withdrawal and emergency revocation

Admission does not terminate existing connections.

1. **Withdraw reachability.** Remove the origin from the governing `CiliumNetworkPolicy`
   (team-owned allow rule in the Tenant Namespace for dedicated Gateways, or
   administrator shared-pool policy in `foundation/paris/network/cilium-egress.yaml`
   for shared Gateways) and the regional firewall. New connections are blocked;
   existing connections drain according to Envoy/network behavior. The empty
   `edge-default-deny-egress` baseline remains in each Tenant Namespace. For a
   shared pool allowlist change, remember other Tenants on that pool are
   affected; use a dedicated Gateway when Tenant isolation is required.
2. **Freeze/remove bindings.** Kyverno prevents new malformed Backend/route
   writes; operator/team or audited admin removes the affected ListenerSet
   listener or dedicated Gateway listener/route and Backend. Never patch an
   administrator shared Gateway to add/remove tenant listeners.
3. **Confirm.** Probe origin/endpoint directly with the revoked hostname/SNI;
   verify other hostnames remain healthy. Check Gateway/ListenerSet/HTTPRoute
   status and Backend removal. Track revocation latency and page if proxy keeps
   serving.
4. **Recover.** Re-approval requires a reviewed egress policy/firewall change;
   if a Backend name was retired, use a new name. Withdrawing DNS alone is not
   sufficient because clients can reach the endpoint IP directly. DNS is
   team-managed and points at Gateway status addresses.

## 4. Planned retirement

1. Team removes DNS record (or redirects it) and drains traffic.
2. Team deletes HTTPRoutes, ListenerSet or dedicated Gateway listener; deletes
   Backend and team Certificate/Issuer/Secrets as appropriate.
3. Platform administrator deletes the Tenant Namespace only after all routing,
   certificate, DNS and external origin approval references are accounted for.
   Tenant owners do not receive `capsule-namespace-deleter`; only admins/
   automation delete Namespaces. Preserve shared Gateways and foundation.
4. If a Tenant is deleted, Capsule may cascade its Namespaces by default; block
   Tenant deletion until Namespaces are intentionally retired or reassociated.
   A restored/recreated Tenant with a new UID requires explicit reassociation and
   initializer reconciliation.
5. The Namespace initializer owns metadata-ready markers, baseline quota/
   NetworkPolicy, replicated origin CA copies and metadata-get ClusterRole/
   Binding. These are Namespace-scoped and are cleaned up with the Namespace or
   reconciled when Tenant annotations/CA sources change.

## 5. Backup, restore and migration

- Back up Kubernetes state including team-created Namespaces, Issuers,
  Certificates, Secrets, Backends, ListenerSets, Gateways, HTTPRoutes, Tenant
  annotations and controller configuration. Platform Git alone cannot restore
  direct team changes. Protect backups containing Secrets.
- Restore order: foundation/CRDs/controllers (including shared Gateways and
  GatewayClasses with their entitlement labels), Tenants + CA sources, team
  Namespaces, then let the Namespace initializer reconcile baselines. Reconcile Gateway/DNS ownership against live endpoints before
  enabling writes.
- Verify Namespace UID/Tenant UID consistency; restored/recreated Tenant UID
  requires explicit ownerReference review and metadata reconciliation.
- Migration from earlier draft: inventory objects/managed fields, freeze old
  writers, disable automated pruning/self-healing for affected Applications,
  remove transferred objects from desired sets without deleting live resources.
  Teams migrate from Domain-based manifests to direct ListenerSet/Gateway,
  Issuer/Certificate and DNS records; remove `edge-catalog`/Domain dependencies
  and ensure router/TLS Secret references are updated before cutover.
- Migration from Service backends: inventory every backendRef and weighted
  target; obtain network-policy/firewall-approved external origins, approve via
  egress policy, probe through test binding, replace complete route backend
  lists and confirm responses. Roll back only to a validated external origin or
  disable the binding.
