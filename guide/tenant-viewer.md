# Tenant viewer flows

**Who this is for:** team members in a group bound to `edge-viewer` via Capsule
`additionalRoleBindings` (for example `oidc:retail-portal-viewers`).

## What you can do

- Read every supported resource in your Tenant Namespace: Backends, Issuers,
  Certificates, ListenerSets, Gateways, HTTPRoutes, egress CiliumNetworkPolicies.
- Read Namespace overview, quota usage, protected metadata and Kubernetes Events.
- Explore the topology graph and inspect resource status and connections.
- Audit what the team configured without changing it.

You cannot create, update or delete resources, edit YAML, read Secrets, or open the
Admin console. Kubernetes RBAC and Kyverno reject writes and redact nothing by
trusting the UI: the UI is not a security boundary.

## Tutorial: sign in and inspect your Namespace

1. Open the Portal and choose **Sign in with OIDC** with your viewer account (or
   paste a short-lived bearer token for a viewer identity).
2. In the header **Tenant Namespace** field enter the Namespace name (for example
   `retail-prod`) and choose **Load**.
3. Confirm the Namespace opens. Review:
   - **summary cards** — Backends, Listeners, Routes, Certificates and Egress
     policies counts;
   - **Namespace quota** — used/hard bars from `ResourceQuota/edge-objects`;
   - **Protected metadata and rights** — Tenant labels, entitlements, zones, region
     and `metadata-ready` state;
   - **warnings or initializer errors** shown at the top.
4. Use the tabs to inspect resources. Each row shows status badges such as
   `Accepted ✓`, `Programmed ✓`, `Ready ✓`, or a failure reason with a tooltip.
5. Open the **resource graph & netflow**. Drag to pan, scroll to zoom, and click a
   node to inspect its status, configuration and connected resources/flows. Use the
   **Traffic flow** and **Resource links** switches to simplify the graph; select
   **Warnings** or **All** when reviewing events.

## Tutorial: review Kubernetes Events

1. Open the **Events** tab in the Namespace workspace. The count badge shows total
   Events; a red count shows Warning events.
2. Use **All** to see Normal and Warning events, or **Warnings** to isolate problems.
   For each Event the table shows Type, Reason, involved object, message, count, last
   seen and source.
3. Warning rows are highlighted and the overview also shows a warning summary with
   the latest warning's object, reason and message.
4. Examples of useful viewer checks:
   - `InvalidListener` on a ListenerSet or Gateway;
   - cert-manager `Issuing`/`Failed`/`BadConfig` events on Certificate/CertificateRequest;
   - Gateway/HTTPRoute `Accepted`/`Programmed`/`ResolvedRefs` issues;
   - Envoy proxy pod startup events for a dedicated Gateway.
5. From the CLI (also read-only as a viewer):
   ```bash
   kubectl get events -n retail-prod --sort-by=.lastTimestamp
   kubectl describe listenerset portal -n retail-prod
   kubectl describe certificate portal-tls -n retail-prod
   ```

## Tutorial: confirm your read-only boundary

1. The Portal may show action buttons such as **New**, **Apply YAML**, **Edit YAML**
   or **Delete** because the UI does not pre-compute every Kubernetes permission.
   If you try a write, it is executed with your viewer token and rejected by RBAC.
2. For example, creating a Backend as a viewer returns:
   `backends.gateway.envoyproxy.io "viewer-should-fail" is forbidden: User "oidc:viewer" cannot patch resource "backends"...`.
   The error is shown in the dialog; nothing is written.
3. Opening `/admin` as a viewer shows **Administrator access required**; Kubernetes
   denies the cluster-scoped admin list before any admin data is returned.
4. To request write access, ask a platform administrator to add your IdP group to
   the Tenant `owners` with `edge-editor` or `dedicated-gateway-editor`, or to the
   Tenant's `additionalRoleBindings` with `edge-viewer` for read-only access. Team
   members cannot change their own Tenant roles.
5. Useful commands to check your own access:
   ```bash
   kubectl auth can-i get backends -n retail-prod
   kubectl auth can-i create backends -n retail-prod   # no for viewer
   kubectl auth can-i list events -n retail-prod
   ```

For team changes see [Tenant editor flows](/guide/tenant-editor) or
[Dedicated Gateway editor flows](/guide/dedicated-gateway-editor); for diagnosis
see [Troubleshooting with Events](/guide/troubleshooting).
