# Kyverno ValidatingPolicy coverage

All policies are under `foundation/paris/kyverno/`. They use
`policies.kyverno.io/v1`, `validationActions: [Deny]`, `failurePolicy: Fail`,
disabled background evaluation and live lookups (`resource.Get`/`resource.List`)
for the Tenant-derived Namespace metadata, GatewayClasses, ListenerSets,
Gateways, Backends and ConfigMaps. Capsule `additionalRoleBindings` bind
`kyverno-edge-reader` into every Tenant Namespace for namespaced lookups, and
`foundation/paris/kyverno-rbac.yaml` binds `kyverno-edge-cluster-reader` to the
admission controller ServiceAccount for cluster-scoped GatewayClass reads;
neither role has Secret access.

Tenant annotations are the rights source (`edge.example.com/entitlements`,
`edge.example.com/zones`) and the Tenant label `edge.example.com/region` is
copied to Namespaces. Entitlement keys come from labels on live platform shared
Gateways and GatewayClasses; reserved hostnames are static in the hostname
policies. The Namespace initializer copies and protects the derived labels/annotations. There is no Domain CRD, no `edge-catalog`/
`origins.json`, and no platform DNS or certificate lifecycle.

| File / policy | Requirement covered |
|---|---|
| `00-namespace-labels.yaml` `edge-protect-namespace-labels` | Team Tenant owners may create a Namespace with only `capsule.clastix.io/tenant` (no `edge.example.com/*` or other protected labels/annotations). Only the platform controller/administrators may set/change protected metadata and delete Tenant/platform Namespaces. |
| `01-protected-admin-config.yaml` `edge-protect-admin-config` | Origin CA ConfigMaps labelled `edge.example.com/origin-ca=true` in `edge-platform-system` are administrator-owned; only the platform controller may write replicated CA copies. |
| `11-listenerset.yaml` `edge-listenerset` | Initialized Tenant Namespace (`metadata-ready=true`, derived organization/region); shared Gateway parent authorized by derived entitlement; one listener named `<namespace>-<listenerset>`, exact canonical hostname inside Namespace zones and not reserved; HTTPS/443 TLS Terminate with one local Secret reference (team's cert-manager Certificate Secret or own TLS Secret) and same-namespace HTTPRoutes only. |
| `12-dedicated-gateway.yaml` `edge-dedicated-gateway` | Live lookup of the referenced GatewayClass: must exist with a public/private `edge.example.com/exposure` label and an entitlement label (`edge.example.com/entitlement` or default `dedicated-<exposure>`) the Namespace is entitled to; no addresses/infrastructure/allowedListeners/TLS/scope overrides; one exact-host HTTPS/443 listener authorized by zones/not reserved, one local Secret reference, same-namespace HTTPRoutes only. Teams point DNS at Gateway status addresses. |
| `13-httproute-parent.yaml` `edge-httproute-parent` | One exact canonical hostname inside Tenant zones and statically reserved-hostname-free; one explicit local parent and sectionName matching a listener hostname in the local ListenerSet (shared) or local dedicated Gateway (dedicated), verified with live lookup; direct references to shared Gateways are denied. |
| `14-httproute-rules.yaml` `edge-httproute-rules` | Exact/PathPrefix matches only; request timeout 1–60s; no filters, mirroring, redirects, retries, session persistence, identity header changes or alternative matches; 1–4 positive-weight targets; explicit `gateway.envoyproxy.io/Backend`, same namespace, no port override; referenced Backend must exist. Origin reachability/exposure is enforced by egress NetworkPolicy/firewall. |
| `15-backend.yaml` `edge-backend-origin` | One static FQDN endpoint with valid DNS hostname/port; deny raw IP/socket/KubernetesService/DynamicResolver/fallback/zones/unapproved fields; TLS required with fixed SNI equal to endpoint FQDN, verification enabled and exactly one trust source: System or one local CA ConfigMap labelled `edge.example.com/origin-ca=true`; no Secret refs/insecureSkipVerify/auto-SNI/extra TLS fields; destination/TLS immutable; name reuse blocked while referenced. |
| `16-namespace-metadata.yaml` `edge-namespace-metadata` | No team-supplied ownerReferences on edge resources; finalizers controller-managed; tooling annotation allowlist; protected label namespaces cannot be changed by teams. |
| `17-extensions.yaml` `edge-disable-unreviewed-extensions` | Deny alternative route kinds, ReferenceGrants, Envoy policies/patch objects/EnvoyProxy in Tenant Namespaces until qualified. |
| `18-forbidden-team-resources.yaml` `edge-forbid-team-workloads` | Deny team Pods, exec/attach/portforward, Services, ServiceAccounts, workloads, jobs, EndpointSlices, RBAC writes and namespaced Kyverno policy objects in Tenant Namespaces; allow Capsule/platform Role/RoleBindings, cert-manager controller operations, Envoy Gateway controller creating the dedicated Gateway's proxy ServiceAccount/Service/Deployment, Kubernetes system controllers creating owned ReplicaSets/Pods/EndpointSlices, and kubelet TokenRequests for projected proxy service-account tokens. |
| `19-cilium-egress-policy.yaml` `edge-cilium-egress-policy` | Protects the controller-owned `edge-default-deny-egress` (`egress: [{}]`, one empty default-deny rule) in each Tenant Namespace from team modification/deletion; teams may create/update/delete their own additional `CiliumNetworkPolicy` allow rules. |
| `20-certificate-policy.yaml` `edge-certificate-policy` | Team Certificates must reference a local namespaced cert-manager `Issuer` kind and non-empty `secretName`. Teams create their own Issuer/Certificate; ClusterIssuer kind is denied for Certificates even if a team has access to one. |
| `21-cert-manager-internal-writes.yaml` `edge-cert-manager-internal-writes` | CertificateRequests, Orders and Challenges are cert-manager internal resources; teams may not write them. |
| `22-status-writes.yaml` `edge-status-writes` | Teams cannot write Gateway API, Backend, Certificate or Issuer status subresources; only trusted administrators/controllers may. |

## Tests

- `make policies-compile` / `scripts/check-policies.sh` compiles every policy
  with Kyverno CLI v1.20.0.
- `scripts/run-kyverno-smoke.sh` runs live admission allow/deny checks on a
  disposable cluster:
  - minimal Tenant Namespace allowed; team-supplied protected label denied;
  - platform GatewayClasses are applied so live dedicated-Gateway class/entitlement checks run;
  - approved public and custom-CA Backends allowed; raw-IP Backend denied;
  - team Issuer/Certificate with local Issuer allowed; Certificate with
    ClusterIssuer denied;
  - valid shared ListenerSet and dedicated Gateway allowed; wildcard/reserved
    hostname, out-of-zone hostname and cross-namespace Secret denied;
  - valid HTTPRoute allowed after local ListenerSet exists; missing sectionName
    and direct shared Gateway parent denied;
  - team CiliumNetworkPolicy allow rule allowed; team deletion of the baseline
    default-deny Cilium policy denied;
  - team Service, direct CA ConfigMap write and protected Namespace label
    change denied.

Qualification notes (Kubernetes 1.31, Kyverno v1.20.0):

- Webhook `operations` must not include `PATCH`; PATCH requests are evaluated
  as `UPDATE`, so status policies use `operations: [UPDATE]`.
- Cluster-scoped policy objects must not be matched by wildcard rules under a
  Namespace selector.
