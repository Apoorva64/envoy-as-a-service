# Tenant editor flows

**Who this is for:** team members in a group bound to the `edge-editor` ClusterRole
inside a Tenant Namespace (for example `oidc:retail-portal-editors`). Tenant editors
operate existing Namespaces; creating a Namespace through Capsule is a Tenant owner
action covered in the [Tenant owner flows](/guide/tenant-owner).

## What you can do

Inside Tenant Namespaces you own:

| Resource | Portal tab | Notes |
|---|---|---|
| `Backend` | Backends | External HTTPS origins only (no raw IPs/sockets/in-cluster services). |
| `Issuer` / `Certificate` | Issuers / Certificates | Local namespaced cert-manager Issuer required for Certificates. |
| `ListenerSet` | ListenerSets | Shared Gateway listeners; listener name auto `<namespace>-<name>`. |
| `HTTPRoute` | Routes | Weighted 1–4 Backends; request timeout 1–60s; local parent/section. |
| `CiliumNetworkPolicy` | Egress | Team allow rules for a dedicated Gateway proxy; baseline is protected. |
| Namespace Secrets | `kubectl`/YAML | Not exposed by the Portal generic API; team-managed with `kubectl`. |

You cannot create dedicated Gateways unless you are also in the dedicated Gateway
editor group, cannot edit Tenant annotations or protected Namespace metadata, cannot
edit shared Gateways/shared egress, and cannot create workloads, Services, RBAC or
ClusterIssuers.

## Tutorial: sign in, load, and read the overview

1. Open the Portal (for example `http://localhost:3000`) and choose **Sign in with
   OIDC**, or use a short-lived Kubernetes bearer token.
2. In the header **Tenant Namespace** field enter the Namespace name, for example
   `retail-prod`, and choose **Load**.
3. Check the summary cards and **Namespace quota** usage. The **Protected metadata
   and rights** card shows the Tenant entitlements, zones, region and
   `metadata-ready` state. A missing Namespace or 403 means your identity is not a
   member of that Namespace.
4. Review the **resource graph & netflow**: client hostname → listener/Gateway →
   HTTPRoute → Backend → origin, plus TLS, Issuer and egress policy references.
   Click any node to inspect status and connected resources; drag to pan and scroll
   to zoom.
5. If there are Warning Kubernetes Events, the overview shows a warning banner.
   Open the **Events** tab for the full list.

## Tutorial: manage Backends

1. Open the **Backends** tab and choose **New**.
2. Enter a lowercase name (for example `checkout-origin`), the external origin
   **FQDN** (for example `checkout.origin.example.net`) and **port** (`443`).
3. Choose TLS trust: **System roots** or **Custom CA ConfigMap** with the replicated
   CA ConfigMap name.
4. Choose **Create**. The Backend requires SNI equal to the FQDN and verification
   enabled; destination/TLS are immutable after creation.
5. Verify `Accepted` status. For a changed destination or trust source, create a new
   Backend name, update the HTTPRoute references, then delete the old Backend.
6. To inspect or edit fields not in the form, use **Edit YAML** on the row (name is
   fixed). For example:
   ```yaml
   apiVersion: gateway.envoyproxy.io/v1alpha1
   kind: Backend
   metadata:
     name: checkout-origin
     namespace: retail-prod
   spec:
     endpoints:
       - fqdn:
           hostname: checkout.origin.example.net
           port: 443
     tls:
       sni: checkout.origin.example.net
       wellKnownCACertificates: System
   ```

## Tutorial: manage Issuers and Certificates

1. **Issuers** → **New**: enter a name (for example `portal-issuer`), choose
   `Self-signed`, `ACME` or `CA (Secret)` and fill the corresponding fields. Choose
   **Create**.
2. For advanced ACME solvers (DNS-01/webhook) or credentials, use **Edit YAML** or
   `kubectl` and create the referenced Secret with `kubectl`.
3. **Certificates** → **New**:
   - Certificate name: `portal-tls`;
   - local Issuer name: `portal-issuer`;
   - TLS Secret name: `retail-prod-portal-tls`;
   - DNS names: `portal.example.com` (one per line).
4. Choose **Create** and wait for status `Ready`. cert-manager writes the TLS Secret
   in the Namespace.
5. If issuance fails, open **Events** and filter **Warnings** (for example
   `Issuing`, `Failed`, HTTP-01 challenge or DNS name errors), and check the
   Certificate/Issuer status.

## Tutorial: manage a shared ListenerSet

1. **ListenerSets** → **New**.
2. Enter:
   - ListenerSet name: `portal` (or `staff`);
   - hostname: exact hostname inside the Tenant zones, not platform-reserved;
   - TLS Secret name: the Certificate Secret;
   - shared Gateway parent: `shared-public` or `shared-private` (matching your
     entitlement).
3. Choose **Create**. The listener name is automatically `<namespace>-<listenerset>`
   (for example `retail-prod-portal`), HTTPS/443, TLS Terminate, with a local Secret
   and same-Namespace HTTPRoutes.
4. Confirm the row shows `Accepted ✓` and `Programmed ✓`. If not, use **Edit YAML**
   to inspect the spec and **Events** for `InvalidListener` or admission messages.
5. A TLS Secret referenced by the listener must exist in the same Namespace and
   match the Certificate `secretName`.

## Tutorial: manage HTTPRoutes with weights and timeouts

1. **Routes** → **New**.
2. Enter:
   - route name (for example `shared-main`);
   - parent kind: `ListenerSet` (shared) or `Gateway` (dedicated);
   - parent name: the local ListenerSet/Gateway name;
   - section name: the listener name (`retail-prod-portal` for shared `portal`);
   - hostname: must equal the listener hostname (`portal.example.com`);
   - one to four Backends with positive weights, for example `portal-origin` 90 and
     `portal-canary` 10;
   - optional request timeout 1–60s.
3. Choose **Create**. Kyverno requires explicit local `gateway.envoyproxy.io` Backend
   references, matching parent/section/hostname and at least one existing Backend.
4. Confirm `Accepted ✓` and `ResolvedRefs ✓`. A missing Backend, wrong sectionName
   or cross-namespace parent is rejected; read the dialog error or Events.
5. Edit a route via **Edit YAML** (name fixed) to change weights or advanced allowed
   fields.

## Tutorial: author egress policy for a dedicated Gateway

The dedicated Gateway proxy is subject to the controller-owned baseline
`CiliumNetworkPolicy/edge-default-deny-egress` (`egress: [{}]`, valid Cilium
default-deny). Multiple allow policies are additive; explicit deny rules in the
cluster-wide policy still win.

1. Open **Egress** and choose **New**.
2. Enter:
   - policy name (for example `checkout-egress`);
   - dedicated Gateway name (selects proxy pods by
     `gateway.envoyproxy.io/owning-gateway-name`);
   - allowed origin FQDNs and port (`443` by default);
   - keep **Allow cluster DNS (kube-dns :53)** enabled.
3. Choose **Create**. The generated CiliumNetworkPolicy allows DNS and the Envoy
   Gateway xDS control-plane service plus your listed FQDNs. It does **not** allow
   any other destination.
4. Confirm `Valid: ✓`. If a policy has no rule in any direction, Cilium marks it
   `Valid: False` and does not enforce it; never edit the protected baseline to
   `egress: []`.
5. Verify the origin is reachable through the Gateway and check **Events** for
   blocked/failed connections.

The protected `edge-default-deny-egress` row has no edit/delete actions and Kyverno
denies team modification/deletion. Shared Gateways use administrator-managed egress
policy; use a dedicated Gateway when your team must own the allowlist.

## Tutorial: Apply YAML, Edit YAML and create warnings

1. Choose **Apply YAML** to open a YAML editor for the active tab with a template.
2. As you edit `metadata.name`, the dialog checks the Namespace's existing names:
   - **“This will update an existing …”** — applying will replace/update that object;
   - **“This will create a new …”** — applying will create a new object.
3. Choose **Apply YAML** to submit. Server-side apply uses field manager
   `edge-portal` and `force=false`; conflicts return 409 and admission errors are
   shown verbatim.
4. On a row choose **Edit YAML**. `metadata.name`/`metadata.namespace` are fixed:
   changing the name shows a destructive warning and disables **Apply changes**.
   This prevents accidentally creating a new resource while leaving the original in
   place. Use **New** or **Apply YAML** to create a separate object.
5. In **New** forms, entering an existing name warns and disables **Create**.
6. YAML and JSON syntax both parse (YAML 1.2); the UI displays and creates YAML.

## Tutorial: inspect Events and troubleshoot

1. Open **Events**. Use **All** to see Normal and Warning events, or **Warnings** to
   isolate problems. Columns: Type, Reason, Object, Message, Count, Last seen,
   Source.
2. Examples you may see:
   - Envoy Gateway `InvalidListener`: hostname/Secret/parent/listener naming issue;
   - cert-manager `Issuing`/`Failed`: Issuer configuration, credential Secret or DNS
     challenge issue;
   - `Accepted`/`ResolvedRefs` False on a route: parent section listener mismatch or
     missing Backend;
   - Kyverno denial messages: hostname outside zones, reserved hostname, missing
     entitlement, listener name mismatch, immutable Backend, or forbidden team
     resource.
3. From the CLI:
   ```bash
   kubectl get events -n retail-prod --sort-by=.lastTimestamp
   kubectl describe listenerset portal -n retail-prod
   kubectl describe certificate portal-tls -n retail-prod
   ```
4. See [Troubleshooting with Events](/guide/troubleshooting) for the common
   symptoms and fixes, and [Tenant viewer flows](/guide/tenant-viewer) for read-only
   inspection.

## Boundaries and escalation

- **Secrets:** create TLS/issuer credentials with `kubectl`; Portal never returns
  Secrets.
- **Dedicated Gateways:** require the `dedicated-gateway-editor` role and matching
  Tenant entitlement; see [Dedicated Gateway editor flows](/guide/dedicated-gateway-editor).
- **Namespace creation / Tenant changes:** request from a Tenant owner or platform
  administrator; editors cannot self-grant entitlements or zones.
- **Shared-pool changes:** request a platform administrator/GitOps change.
