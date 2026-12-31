# Installation and qualification — Paris region

The platform repository owns foundation and Capsule Tenants.
Teams own Namespaces, Backends, `Issuer`/`Certificate`/Secrets, ListenerSets,
dedicated Gateways, HTTPRoutes and DNS records. There is no Domain CRD,
platform DNS management, platform certificate issuance or platform probe.

Reference pins are in `foundation/paris/components/versions.yaml`; record the
tested versions and image digests for the target provider before production.

## 1. Prerequisites

| Component | Reference pin | Required capability |
|---|---|---|
| Kubernetes | v1.36.1 | CRDs with CEL transition rules, Gateway API v1.5 CRDs |
| Gateway API | v1.5.1 | stable `gateway.networking.k8s.io/v1` `ListenerSet`, `Gateway.spec.allowedListeners` |
| Envoy Gateway | v1.10.1 | `Backend` CRD, ListenerSet parent routing, cross-namespace TLS delegation, `GatewayNamespace` deployment mode (`provider.kubernetes.deploy.type: GatewayNamespace`), no Gateway merging for dedicated endpoints |
| Kyverno | v1.20.0 | `policies.kyverno.io/v1 ValidatingPolicy`, CEL `resource.Get`/`resource.List`, webhook `failurePolicy: Fail` |
| cert-manager | v1.22.0 | team namespaced `Issuer` and `Certificate` support |
| Capsule | v0.16.1 | `Tenant` v1beta2, owner custom `clusterRoles`, `additionalRoleBindings`, owner-promotion controls |
| Argo CD | v3.6.7 | ApplicationSets with Git generator, sync waves |
| CNI / firewall | provider-specific | enforcing egress/FQDN policy (Cilium v2 `CiliumNetworkPolicy`/`CiliumClusterwideNetworkPolicy` reference) plus regional egress firewall |

Install pinned components with your approved method. Example community manifests:

```bash
kubectl apply -f https://github.com/kubernetes-sigs/gateway-api/releases/download/v1.5.1/standard-install.yaml
kubectl apply --server-side -f https://github.com/envoyproxy/gateway/releases/download/v1.10.1/install.yaml
kubectl apply --server-side -f https://github.com/kyverno/kyverno/releases/download/v1.20.0/install.yaml
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.22.0/cert-manager.crds.yaml
# Install cert-manager/Capsule/Argo CD controllers with pinned charts.
```

Envoy Gateway must run in `GatewayNamespace` deployment mode so each Gateway's
Envoy proxy Deployment, Service, ServiceAccount and ConfigMap are created in
that Gateway's Namespace (`edge-public-system`, `edge-private-system`, or the
Tenant Namespace for a dedicated Gateway). Foundation owns the EnvoyGateway
configuration (`foundation/paris/envoy-gateway-config.yaml`) and the
cluster-wide `eg-gateway-helm-cluster-infra-manager` RBAC
(`foundation/paris/envoy-gateway-rbac.yaml`); apply them with Argo CD and
restart the `envoy-gateway` Deployment after the ConfigMap changes. If you
install Envoy Gateway with its Helm chart instead, set
`config.envoyGateway.provider.kubernetes.deploy.type=GatewayNamespace` (the
chart creates the equivalent cluster RBAC automatically).

Capsule configuration:

- Add team Tenant owner groups (`oidc:retail-portal-editors`,
  `oidc:retail-dedicated-editors`) to Capsule's user/group scope.
- Keep default `admin`/`capsule-namespace-deleter` out of team owner roles by
  using the Tenant's custom `clusterRoles`; viewer groups use
  `additionalRoleBindings`.
- Enable strict-RBAC bindable roles for `edge-editor`, `edge-viewer`,
  `dedicated-gateway-editor`, `kyverno-edge-reader` if enabled, or aggregate
  their rules into the Capsule controller ClusterRole.
- Disable ServiceAccount owner promotion in `CapsuleConfiguration` and
  `Tenant.spec.permissions.allowOwnerPromotion: false`.
- Apply `foundation/paris/kyverno-rbac.yaml`: it binds
  `kyverno-edge-cluster-reader` to `kyverno/kyverno-admission-controller` so
  live GatewayClass lookups work cluster-wide. `kyverno-edge-reader` remains the
  namespaced read ClusterRole bound into every Tenant Namespace; neither grants
  Secret access.

## 2. Replace placeholders

- `config/manager/deployment.yaml`: build/push the controller image and pin by
  digest. The controller only runs the Namespace initializer (no Domain/DNS
  controller).
- `argocd/project.yaml`, `argocd/applicationsets.yaml`: replace the example Git
  repository URL.
- `foundation/paris/envoyproxies.yaml`: replace illustrative AWS annotations
  with public (internet-facing) and private (internal) load balancer settings.
- `foundation/paris/clusterissuers.yaml` and platform certificates: these are
  only for the platform base health listeners; replace with environment
  issuers/secrets. Teams create their own namespaced Issuer/Certificate.
- `foundation/paris/shared-gateways.yaml` and
  `foundation/paris/gatewayclasses.yaml`: these live objects are the entitlement
  authority. Shared Gateways must carry `app.kubernetes.io/part-of=edge-platform`,
  `edge.example.com/role=shared-gateway`, `edge.example.com/exposure=public|private`
  and (optionally) `edge.example.com/entitlement=<key>` (default
  `shared-<exposure>`). Platform GatewayClasses must carry
  `app.kubernetes.io/part-of=edge-platform`, `edge.example.com/exposure=public|private`
  and optionally `edge.example.com/entitlement=<key>` (default
  `dedicated-<exposure>`). Tenant `edge.example.com/entitlements` values must
  match these keys. Reserved hostnames are a static list in the three Kyverno
  hostname policies (`11-listenerset.yaml`, `12-dedicated-gateway.yaml`,
  `13-httproute-parent.yaml`); update all three in the same reviewed change.
  Per-Tenant rights live on Tenant annotations; every Tenant needs the
  `edge.example.com/region` label copied to its Namespaces.
- `tenants/paris/retail/tenant.yaml`: review `edge.example.com/entitlements`
  and `edge.example.com/zones`, owner groups/custom ClusterRoles,
  `additionalRoleBindings` and namespace quota.
- `tenants/paris/retail/origin-ca-staff.yaml`: replace the illustrative public
  placeholder CA with the production origin CA bundle. Labels
  `edge.example.com/origin-ca: "true"` and
  `edge.example.com/origin-ca-tenant: retail` make the Namespace initializer
  replicate it into every retail Namespace.
- `foundation/paris/network/cilium-egress.yaml`: replace example CIDRs and FQDNs
  with actual cluster/origin networks and ports. Shared Gateways use
  administrator-managed namespaced Cilium policies in their platform namespaces;
  the cluster-wide deny policy blocks forbidden internal CIDRs. Dedicated Gateway
  egress is team-managed: the Namespace initializer creates a default-deny
  `CiliumNetworkPolicy` (`edge-default-deny-egress`, `egress: [{}]`) and teams add
  their own `CiliumNetworkPolicy` allow rules (see
  `examples/team/retail-prod/dedicated/egress-policy.yaml`). The regional
  firewall remains a second layer; use dedicated Gateways when a team must own
  its egress allowlist. Install the Cilium CRDs (or translate the policies for
  the installed enforcing CNI).
- Team examples `examples/team/retail-prod/*/issuer-certificate.yaml` use
  `selfSigned` Issuers structurally; teams replace them with their own
  ACME/CA namespaced Issuers and manage DNS pointing at Gateway addresses.

Secrets (issuer credentials, team TLS keys) are never committed to Git. Platform
Argo owns only foundation and Tenants.

## 3. Install and qualify

```bash
make validate
KYVERNO=/path/to/kyverno make policies-compile
# or: KYVERNO=/path/to/kyverno make validate-with-policies
scripts/run-kyverno-smoke.sh   # disposable cluster only
```

Qualification checks:

```bash
kubectl explain backend.spec.tls --api-version=gateway.envoyproxy.io/v1alpha1
kubectl explain backend.spec.endpoints --api-version=gateway.envoyproxy.io/v1alpha1
kubectl explain listenerset.spec.parentRef --api-version=gateway.networking.k8s.io/v1
kubectl explain gateway.spec.allowedListeners --api-version=gateway.networking.k8s.io/v1
kubectl explain validatingpolicy.spec --api-version=policies.kyverno.io/v1
```

Confirm Kyverno protected webhooks use `failurePolicy: Fail`.

## 4. Bootstrap and team onboarding

1. Apply administrator GitOps:

   ```bash
   kubectl apply -k argocd
   ```

   Argo CD syncs foundation and Tenants only.

2. A team Tenant owner creates a Namespace through Capsule with only the Tenant
   label (Namespace name is the project identity):

   ```bash
   kubectl apply -f - <<'YAML'
   apiVersion: v1
   kind: Namespace
   metadata:
     name: retail-prod
     labels:
       capsule.clastix.io/tenant: retail
   YAML
   kubectl wait --for=jsonpath='{.metadata.annotations.edge\.example\.com/metadata-ready}'=true namespace/retail-prod --timeout=2m
   ```

   Capsule validates Tenant quota/assigns the ownerReference/binds custom roles.
   The Namespace initializer derives protected organization/region/entitlement
   labels (validating entitlements against live platform shared Gateways and
   GatewayClasses) and zones/discovery annotations, creates baseline
   ResourceQuota and default-deny NetworkPolicy, replicates approved CA
   ConfigMaps and grants resourceNames-limited Namespace `get` for Tenant
   members.

   Admin/break-glass alternative (sets the live Tenant UID ownerReference):

   ```bash
   ./scripts/provision-project.sh retail retail-prod
   ```

3. Verify team permissions and metadata:

   ```bash
   kubectl get namespace retail-prod -o yaml
   kubectl auth can-i get secrets -n retail-prod --as=alice --as-group=oidc:retail-portal-editors
   # expected yes: teams own certificate/TLS/issuer Secrets in their Namespace
   kubectl auth can-i create pods -n retail-prod --as=alice --as-group=oidc:retail-portal-editors
   # expected no
   ```

4. Team flow:
   - Confirm origin is allowed by administrator egress policy/firewall.
   - Apply external `Backend` from section 8.
   - Create a namespaced cert-manager `Issuer` (team-owned ACME/CA/etc.) and a
     `Certificate` whose `issuerRef.kind` is `Issuer` and whose `secretName` is
     the TLS Secret you will reference.
   - Apply shared `ListenerSet` (listener name `<namespace>-<listenerset>`,
     local Secret reference, hostname inside Tenant zones) or dedicated
     `Gateway` (entitled class, local Secret, no infrastructure overrides).
     Dedicated Gateways start with default-deny egress policy `edge-default-deny-egress` (`egress: [{}]`);
     add your own `CiliumNetworkPolicy` allowing cluster DNS and approved origins.
   - Point DNS for the hostname at the Gateway `status.addresses` yourself.
   - Apply `HTTPRoute` with explicit local parent + sectionName matching the
     listener and exact hostname; verify Gateway API/Envoy Gateway status.
