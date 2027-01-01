# Tenant owner flows

**Who this is for:** members of a Capsule Tenant owner group, for example
`oidc:retail-portal-editors` bound to `edge-editor` and optionally
`oidc:retail-dedicated-editors` bound to `dedicated-gateway-editor`. Tenant owners
can create Namespaces through Capsule; team members then operate inside those
Namespaces.

## What you can do

- Create Tenant Namespaces with only the Capsule Tenant label.
- Open your Namespace in the Portal and review quotas, protected metadata, topology
  and Kubernetes Events.
- Create and manage shared-listener and routed resources: `Issuer`, `Certificate`,
  `ListenerSet`, `Backend`, `HTTPRoute`, and team `CiliumNetworkPolicy` rules.
- If you hold the dedicated Gateway role and Tenant entitlement, create dedicated
  `Gateway` objects and own their egress allow rules.
- Manage TLS Secrets and advanced Issuer settings with `kubectl`.
- Point your team's DNS at the Gateway `status.addresses` reported by the platform.

## Rights and limits

Your Tenant annotations are read-only to you and are the source of your rights:

```yaml
metadata:
  annotations:
    edge.example.com/entitlements: "shared-public,shared-private,dedicated-public,dedicated-private"
    edge.example.com/zones: "example.com,corp.example.com"
```

The Namespace initializer copies these to protected Namespace labels and
annotations. You cannot change protected metadata; ask a platform administrator for
changes. Platform-reserved hostnames (for example `health.edge.example.com` and
`*.edge.example.com`) are rejected by Kyverno.

## Tutorial: create a Tenant Namespace

1. Choose a human-readable, lowercase DNS label inside your Tenant quota, for
   example `retail-prod`. It is your project identity; no `project` or `environment`
   label is required.
2. Create a minimal Namespace with only the Capsule Tenant label:

   ```yaml
   # namespace.yaml
   apiVersion: v1
   kind: Namespace
   metadata:
     name: retail-prod
     labels:
       capsule.clastix.io/tenant: retail
   ```

   ```bash
   kubectl apply -f namespace.yaml
   ```

3. Wait for the Namespace initializer to mark the Namespace ready:

   ```bash
   kubectl wait --for=jsonpath='{.metadata.annotations.edge\.example\.com/metadata-ready}'=true \
     namespace/retail-prod --timeout=2m
   ```

4. Verify the derived metadata and baselines:

   ```bash
   kubectl get namespace retail-prod --show-labels
   kubectl get resourcequota,networkpolicy,ciliumnetworkpolicy,configmap -n retail-prod
   ```

   You should see the derived organization/region/entitlement labels,
   `metadata-ready=true`, a baseline `ResourceQuota` (`edge-objects`),
   `NetworkPolicy/default-deny-all`, the empty default-deny egress baseline
   `CiliumNetworkPolicy/edge-default-deny-egress` (`egress: [{}]`) and replicated
   origin CA ConfigMaps.

5. If initialization fails, inspect:
   `kubectl get namespace retail-prod -o jsonpath='{.metadata.annotations.edge\.example\.com/metadata-error}'`.

Capsule binds your custom roles in the Namespace; the Portal never creates
Namespaces for you.

## Tutorial: sign in and open your Namespace

1. Open the Portal (for example `http://localhost:3000` in the sandbox).
2. Choose **Sign in with OIDC** and authenticate with your Tenant account, or use
   **Use token** with a short-lived Kubernetes bearer token.
3. In the header **Tenant Namespace** field enter your Namespace (for example
   `retail-prod`) and choose **Load**.
4. Review:
   - summary cards for Namespaces, Backends, Listeners, Routes, Certificates and
     Egress policies;
   - **Namespace quota** usage bars;
   - **Protected metadata and rights** labels/annotations and any initializer error;
   - the **resource graph & netflow** canvas (drag to pan, scroll to zoom, click a
     node to inspect connected resources);
   - the resource workspace tabs and the read-only **Events** tab.
5. Warning Kubernetes Events are summarised at the top of the overview. Open
   **Events** for the full list and use **Warnings** to filter.

## Tutorial: create TLS with a local Issuer and Certificate

Kyverno requires a local namespaced cert-manager `Issuer` and a `Certificate` using
that Issuer. ClusterIssuers are not writable by teams.

1. In the Portal open the **Issuers** tab and choose **New**.
2. Enter an Issuer name (for example `portal-issuer`) and choose a type:
   **Self-signed**, **ACME** (HTTP-01 placeholder) or **CA (Secret)**. For DNS-01,
   webhook solvers or credential Secrets, use **Edit YAML**/`kubectl` after creating
   the Issuer.
3. Choose **Create** and confirm the Issuer status is Ready.
4. Open the **Certificates** tab, choose **New**, and fill in:
   - **Certificate name** — for example `portal-tls`;
   - **Issuer name** — the local Issuer you created;
   - **TLS Secret name** — for example `retail-prod-portal-tls`;
   - **DNS names** — the exact listener hostname(s), for example `portal.example.com`.
5. Choose **Create** and wait for the Certificate status to become Ready. cert-manager
   creates the TLS Secret named above in your Namespace.
6. Details and status badges are shown in the table; controller messages appear in
   **Events**.

The equivalent `kubectl` example is in `examples/team/retail-prod/shared/issuer-certificate.yaml`.
You may also create your own TLS Secret directly with `kubectl`; Secrets are not
exposed by the Portal API.

## Tutorial: create a shared ListenerSet

A shared ListenerSet delegates a listener to `shared-public` or `shared-private` in a
platform namespace. One regional proxy serves many Tenants.

1. Open **ListenerSets** and choose **New**.
2. Fill in:
   - **ListenerSet name** — for example `portal`;
   - **Hostname** — exact lowercase hostname inside your Tenant zones, for example
     `portal.example.com` (not reserved);
   - **TLS Secret name** — the Secret created by your Certificate (for example
     `retail-prod-portal-tls`);
   - **Shared Gateway parent** — `shared-public` or `shared-private`, matching your
     Tenant entitlement.
3. Choose **Create**. The listener name is automatically
   `<namespace>-<listenerset>` (for example `retail-prod-portal`), matching the
   Kyverno policy.
4. Confirm `Accepted=True` and `Programmed=True` in the table. If not, open
   **Events** (for example `InvalidListener` from Envoy Gateway) or check the status
   badge reason.
5. Add a route to the ListenerSet in the next tutorial.

A shared private example uses hostname `staff.corp.example.com` under
`shared-private` with its own local TLS Secret. Shared Gateways themselves are
platform-owned; the parent fields above are the only shared Gateway configuration you
need.

## Tutorial: create a Backend for an external origin

A `Backend` describes one static external HTTPS origin. Kyverno rejects raw IPs,
sockets, in-cluster services, dynamic resolvers, plaintext, insecure TLS and
fallback endpoints.

1. Open **Backends** and choose **New**.
2. Fill in:
   - **Backend name** — for example `portal-origin`;
   - **Origin FQDN** — for example `portal.origin.example.net`;
   - **Origin port** — normally `443`;
   - **TLS trust** — **System roots** for a public CA, or **Custom CA ConfigMap**
     with the name of an admin-replicated origin CA ConfigMap (for example
     `staff-origin-ca`).
3. Choose **Create**. The generated Backend sets SNI equal to the origin FQDN and
   verification enabled.
4. Confirm the Backend shows `Accepted`. Destination and TLS settings are immutable;
   to change them, create a new Backend name, update routes, then delete the old one.
5. HTTPRoutes reference the Backend by name; a Backend name cannot be reused while a
   route still references it.

## Tutorial: create an HTTPRoute

1. Open **Routes** (HTTPRoutes tab) and choose **New**.
2. Fill in:
   - **Route name** — for example `shared-main`;
   - **Parent kind** — `ListenerSet` for shared exposure or `Gateway` for a local
     dedicated Gateway;
   - **Parent name** — for example `portal` (the ListenerSet name) or `web` (the
     dedicated Gateway name);
   - **Section name** — the listener name; for shared mode this is
     `<namespace>-<listenerset>`, for example `retail-prod-portal`;
   - **Hostname** — must match the listener hostname, for example
     `portal.example.com`;
   - **Backends** — one to four existing local Backends with positive weights; add
     rows for a weighted split such as 90/10;
   - **Request timeout** — optional 1–60 seconds.
3. Choose **Create** and verify the route shows `Accepted ✓` and `ResolvedRefs ✓`.
   If either is False, open **Events** or inspect the status title.
4. For a canary, create a second Backend and change the route weights; the Portal
   supports 1–4 Backends and request timeouts between 1s and 60s.

Routes must not reference a shared Gateway directly; shared routes target the local
ListenerSet.

## Tutorial: point DNS at the Gateway address

The platform does not create or update DNS records.

1. Find the Gateway address:
   - **Shared Gateway:** the address is visible to platform administrators in the
     Admin console (**Gateways & egress → Shared Gateways**) and via
     `kubectl get gateway shared-public -n edge-public-system -o jsonpath='{.status.addresses}'`
     or the same command for `shared-private` in `edge-private-system`. Tenant users
     cannot read Gateways in platform Namespaces, so ask a platform administrator for
     the shared address.
   - **Dedicated Gateway:** the address is shown in your Portal **Gateways** tab; or
     `kubectl get gateway web -n retail-prod -o jsonpath='{.status.addresses}'`.
2. Create an A/AAAA/CNAME/alias record for your hostname at your DNS provider,
   pointing at the reported address(es). You own TTLs, rotation and cleanup.
3. Verify with:
   ```bash
   # For a dedicated Gateway, read its address directly as a Tenant member:
   ADDR=$(kubectl get gateway web -n retail-prod -o jsonpath='{.status.addresses[0].value}')
   curl -vk --resolve "dedicated.example.com:443:${ADDR}" https://dedicated.example.com/

   # For the shared public Gateway, use the address provided by a platform administrator
   # (or from Admin console -> Gateways & egress -> Shared Gateways):
   SHARED_ADDR=172.30.0.200  # replace with your cluster's shared-public address
   curl -vk --resolve "portal.example.com:443:${SHARED_ADDR}" https://portal.example.com/
   ```
4. Do not point production DNS at a Gateway until its status shows the expected
   address and `Programmed`/`Accepted` conditions.

## Tutorial: edit resources safely and avoid accidental creates

The Portal uses server-side apply as your identity (`fieldManager=edge-portal`,
`force=false`). A field-ownership conflict returns HTTP 409 and is shown in the
dialog; it is never force-overwritten.

1. On a resource row choose **Edit YAML**.
2. The YAML dialog fixes `metadata.name` and `metadata.namespace`. If you change the
   name, a warning explains that applying would create a new resource and leave the
   original in place, and **Apply changes** is disabled.
3. Restore the original name, make your changes to `spec` (or allowed metadata), and
   apply.
4. To create a separate object, use **New** or **Apply YAML**:
   - if the name is new, the dialog warns **“This will create a new …”**;
   - if the name already exists, it warns **“This will update an existing …”**.
5. In a **New** form, entering an existing name warns and disables **Create**.
6. To rename a resource, create the new object under the new name, update references
   (for example HTTPRoute `backendRefs`), then delete the old object.

## Tutorial: use dedicated Gateways and egress (if entitled)

If your Tenant has a dedicated entitlement and you are in the dedicated Gateway
editor group, follow the [Dedicated Gateway editor flows](/guide/dedicated-gateway-editor).
Key points:

- Dedicated Gateways use `edge-public` or `edge-private` and require the matching
  Tenant entitlement.
- Envoy proxy pods are created in your Namespace; plain egress starts empty.
- `edge-default-deny-egress` is the controller-owned baseline with `egress: [{}]`
  (valid Cilium default-deny). Add your own `CiliumNetworkPolicy` allowing cluster
  DNS, the Envoy Gateway xDS service and approved origins.
- Shared-pool egress is administrator-managed; use a dedicated Gateway when your
  team needs to own its allowlist.

## Tutorial: investigate with topology and Events

1. Open the resource graph. Nodes show status and connected references; dashed links
   are resource/policy references and solid teal links are configured flows. A red
   blocked link marks an origin not allowed by the dedicated Gateway egress policy.
2. Open **Events**. The table lists `Warning`/`Normal` events with reason, involved
   object, message, count, last seen and source. Warning rows are highlighted and
   can be isolated with **Warnings**.
3. Common examples:
   - `InvalidListener` — listener hostname, Secret, parent or listener name issue;
   - certificate `Issuing`/`Failed` — Issuer/Secret/DNS challenge issue;
   - HTTPRoute `Accepted`/`ResolvedRefs` — missing parent, listener section mismatch
     or missing Backend;
   - Kyverno admission denial — read the message (zones, reserved hostname,
     entitlement, listener naming, immutable Backend).
4. From the command line:
   ```bash
   kubectl get events -n retail-prod --sort-by=.lastTimestamp
   kubectl describe listenerset portal -n retail-prod
   kubectl describe certificate portal-tls -n retail-prod
   ```

## Tutorial: delete resources

1. Remove references first: delete or edit routes before deleting Backends,
   ListenerSets/Gateways, Certificates or Issuers that they reference.
2. On a resource row choose **Delete**, confirm the resource name and choose **Delete
   resource**. The Portal polls until the object disappears (finalizers can delay it).
3. `CiliumNetworkPolicy/edge-default-deny-egress` is **Protected** and cannot be
   edited or deleted from the UI; Kyverno also denies team changes to it.
4. To retire the Namespace itself, coordinate with a platform administrator after
   draining DNS and traffic. Teams cannot delete Tenant Namespaces.

For scripted flows see [CLI and API automation](/guide/api-automation), and for
diagnosis see [Troubleshooting with Events](/guide/troubleshooting).
