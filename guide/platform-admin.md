# Platform administrator flows

**Who this is for:** users in the IdP group bound to `edge-platform-admin`
(the sandbox reference group is `oidc:edge-platform-admins`). Platform operators
who also change shared Gateways, GatewayClasses or Kyverno reserved hostnames need
`edge-platform-operators` / platform GitOps access.

## What you can do

- Sign in with OIDC or a short-lived Kubernetes bearer token.
- See all Capsule Tenants and Tenant Namespaces across the platform.
- Create, edit and delete Capsule Tenants through server-side apply.
- Create, edit and delete administrator origin CA source ConfigMaps in
  `edge-platform-system`; replicated copies appear in Tenant Namespaces.
- Inspect shared Gateways, platform GatewayClasses and shared-pool egress policies.
- Open any Tenant Namespace in the Tenant Portal to inspect resources, topology and
  Kubernetes Events as your own identity.
- Apply YAML for a Tenant or origin CA source, with create/replace warnings and
  field-ownership conflict reporting.

You **cannot** use the Admin UI to write shared Gateways, GatewayClasses, reserved
hostnames or shared-pool egress policies; those are reviewed GitOps/admin changes.
Secrets, RBAC, workloads and Namespace deletion are not exposed by the Admin API.

## Tutorial: sign in and read the platform overview

1. Open `http://<portal-host>/admin` (in the sandbox usually
   `http://localhost:3000/admin`; if port 3000 is busy use the configured alternate
   Portal URL).
2. Choose **Sign in with OIDC** and authenticate with your organization account.
   Alternatively paste a short-lived Kubernetes bearer token and choose **Use token**.
3. Verify the **Platform administration** page loads. The summary cards show Tenants,
   Tenant Namespaces, Shared Gateways, Shared egress policies, Origin CA sources and
   GatewayClasses.
4. Inspect **Platform resource graph & netflow**: shared Gateways and GatewayClasses
   link to entitled Tenants → Namespaces → origin CA sources and egress flows.
5. Open the tabs:
   - **Tenants** — Capsule Tenant objects, owners, entitlements, zones and quota.
   - **Namespaces** — initialized Tenant Namespaces; use **Open in Portal** to jump to
     the Namespace view.
   - **Origin CAs** — administrator CA bundles replicated to Tenant Namespaces.
   - **Gateways & egress** — read-only shared Gateways, platform GatewayClasses and
     shared-pool Cilium egress policies.

If you see **Administrator access required**, Kubernetes denied the cluster-scoped
admin reads for your identity. Check that your IdP group is bound to the
`edge-platform-admin` ClusterRole. No admin data is returned before that gate passes.

## Tutorial: create a Tenant

Tenant annotations are the authority for entitlements and DNS zones. Entitlements
are validated against the labels on live shared Gateways/GatewayClasses.

1. On `/admin`, open **Tenants** and choose **New Tenant**.
2. Fill in:
   - **Tenant name** — lowercase DNS label, for example `retail` or `finance`.
   - **Namespace quota** — maximum Namespaces this Tenant may create (Capsule).
   - **Region** — copied to Tenant/Namespace region metadata (for example `paris`).
   - **Owner groups** — one or more IdP groups, each with a role:
     `edge-editor` for Tenant editors or `dedicated-gateway-editor` for dedicated
     Gateway access. Add more rows with **Add owner group**.
   - **Viewer groups** — optional one-per-line groups bound to `edge-viewer`.
   - **Allowed DNS zones** — one per line, for example `example.com`; listener
     hostnames must be inside these zones.
   - **Entitlements** — switches for the shared/dedicated offerings the Tenant may
     use. Options are derived from the live shared Gateways and GatewayClasses.
3. Choose **Create Tenant**. The object is applied server-side as your identity with
   field manager `edge-portal` and `force=false`.
4. Confirm the row appears in the **Tenants** table and the success toast names the
   Tenant.
5. If the name already exists, the dialog warns **“Tenant already exists”** and
   disables **Create Tenant**. Edit the existing Tenant instead of creating a
   duplicate.

You can also apply a Tenant from **Apply YAML**. The dialog warns whether the YAML
will create a new Tenant or update an existing one before you submit.

After onboarding, a Tenant owner signs in and creates Namespaces through Capsule.
The Namespace initializer then derives protected labels/quotas/baseline policy.

## Tutorial: edit a Tenant safely

1. In **Tenants**, click **Edit YAML** on a Tenant row.
2. The YAML editor shows the cleaned Tenant object (`status` and server-managed
   metadata are removed). `metadata.name` is fixed while editing.
3. Change the desired fields, for example:
   - annotations such as `edge.example.com/entitlements`,
     `edge.example.com/zones`, discovery metadata;
   - `spec.namespaceOptions.quota`, owners or `additionalRoleBindings`;
   - labels such as `edge.example.com/region`.
4. Try changing `metadata.name` to see the protection: a destructive warning appears
   and **Apply changes** is disabled. Applying a changed name would create a separate
   Tenant object and leave the original in place, so it is blocked.
5. Restore the original name and click **Apply changes**.
6. Confirm the success toast and the updated Tenant row.
7. If another manager owns a field, the API returns HTTP 409 with the conflicting
   field details instead of force-applying. Reconcile in your reviewed GitOps change
   or use the same field manager.

Changing Tenant entitlements or zones triggers the Namespace initializer to update
protected Namespace labels, baseline quota, egress defaults and CA copies.

## Tutorial: delete a Tenant

1. In **Tenants**, click **Delete** on the Tenant row.
2. Read the confirmation dialog. Deleting the Capsule Tenant does **not** delete its
   Namespaces. The Namespace initializer will report the missing Tenant until it is
   recreated (or the Namespaces are retired separately).
3. Choose **Delete** and wait for the success toast. The Portal polls until the
   Tenant disappears from the table (finalizers can delay removal).
4. Retire Namespaces only after routes/listeners/DNS have been drained and the team
   has confirmed retirement.

## Tutorial: manage origin CA trust

Origin CA source ConfigMaps live in `edge-platform-system` and are replicated by the
Namespace initializer into every Namespace of the selected Tenant.

1. Open **Origin CAs** and choose **New Origin CA**.
2. Fill in:
   - **ConfigMap name** — lowercase DNS subdomain, for example `partner-origin-ca`.
   - **Tenant** — the Tenant that should receive copies.
   - **CA certificate bundle (PEM)** — one or more public
     `-----BEGIN CERTIFICATE-----` blocks; private keys are rejected.
3. Choose **Create Origin CA**. The API fixes the namespace to
   `edge-platform-system`, sets `edge.example.com/origin-ca=true` and requires only
   the `ca.crt` data key.
4. Verify the row appears with certificate count and size. The initializer copies it
   into Tenant Namespaces; a Namespace Team's Backend can then reference the CA
   ConfigMap by name.
5. To change a bundle, click **Edit YAML** (name remains fixed) and apply. To remove
   trust, click **Delete**; replicated copies are removed on the next reconcile.
6. If the name already exists, the New form warns and disables creation. Use
   **Apply YAML** if you intentionally want to replace an existing source, and read
   its replacement warning first.

## Tutorial: inspect Tenant Namespaces and Events

1. Open **Namespaces**. Only Namespaces carrying the Capsule Tenant label are listed.
2. Click **Open in Portal** for a Namespace (for example `retail-prod`). You can also
   use the header **Namespace** tab and load the Namespace name.
3. Review the Namespace overview, quota usage, protected metadata, topology graph and
   resource tabs as your admin identity.
4. Open the **Events** tab. Use **All** or **Warnings** to filter controller events.
   For example, `InvalidListener` from Envoy Gateway or `Failed` from cert-manager
   shows the involved object and message. Warning events are also summarised above
   the tabs.
5. Resource status badges show `Accepted`, `Programmed`, `Ready` or the failing
   condition reason. Open a topology node to inspect connected resources and status.

## Tutorial: inspect shared Gateways, GatewayClasses and shared egress

1. Open **Gateways & egress** in `/admin`.
2. **Shared Gateways** lists `shared-public`/`shared-private` with class, listeners,
   assigned addresses and status. These Gateways and their egress policies are
   managed in the reviewed platform repository, not editable here.
3. **Platform GatewayClasses** lists `edge-public`/`edge-private` and their
   exposure/entitlement labels. The Admin console derives entitlement choices in the
   New Tenant dialog from these live labels.
4. **Shared-pool egress policies** lists `CiliumNetworkPolicy` allowlists in shared
   Gateway namespaces. Teams that need to own egress allow rules use a dedicated
   Gateway.
5. To change any of these objects, make a reviewed GitOps change:
   - platform objects need `app.kubernetes.io/part-of=edge-platform`;
   - shared Gateways also need `edge.example.com/role=shared-gateway`,
     `edge.example.com/exposure=public|private` and optionally
     `edge.example.com/entitlement=<key>` (default `shared-<exposure>`);
   - GatewayClasses need `edge.example.com/exposure=public|private` and optionally
     `edge.example.com/entitlement=<key>` (default `dedicated-<exposure>`).
   Reserved hostnames are a static list in the three Kyverno hostname policies
   (`11-listenerset.yaml`, `12-dedicated-gateway.yaml`,
   `13-httproute-parent.yaml`); update all three in the same reviewed change.

## Tutorial: apply YAML in the Admin console

1. In **Tenants** or **Origin CAs**, choose **Apply YAML**.
2. The dialog parses the YAML and shows a warning:
   - **“This will update an existing Tenant/Origin CA source”** if the name already
     exists;
   - **“This will create a new Tenant/Origin CA source”** if it does not.
3. Edit the YAML and watch the warning update as you change `metadata.name`.
4. Submit with **Apply Tenant** / **Apply Origin CA**. Server-side apply runs as your
   identity with `force=false`; admission or conflict errors remain visible in the
   dialog.
5. When editing an existing object, **Edit YAML** blocks changing `metadata.name` so
   you cannot accidentally create a second object. Use **New** (or Apply YAML with a
   new name) for a separate object.

## Troubleshooting checklist

| Symptom | Check |
|---|---|
| 403 on `/admin` | Your identity is not bound to `edge-platform-admin`. Ask an administrator to bind the IdP group. |
| Tenant create/update rejected | Invalid DNS name, missing quota/owners, unsupported entitlement, or `allowOwnerPromotion: true`; read the error text. |
| Tenant still listed after delete | Capsule finalizers can delay removal; the Portal polls automatically. Check `kubectl get tenant <name> -o yaml`. |
| Origin CA create rejected | ConfigMap name must be lowercase DNS subdomain; data may only contain a valid PEM `ca.crt` with `CERTIFICATE` blocks (no private keys). |
| Tenant lookup warning in admin overview | `gatewayClasses`/`sharedGateways` list failed or RBAC is missing; inspect the warning banner. |
| Namespace shows initializer error | Read the Namespace `edge.example.com/metadata-error` annotation on the Namespace row or via `kubectl`. |

Continue with the [Tenant owner flows](/guide/tenant-owner) to understand what teams
do after onboarding, or the [Sandbox end-to-end tutorial](/guide/sandbox-tutorial) to
try every flow locally.
