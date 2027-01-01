# Dedicated Gateway editor flows

**Who this is for:** team members in a group bound to the
`dedicated-gateway-editor` ClusterRole, for example
`oidc:retail-dedicated-editors`, whose Tenant has `dedicated-public` or
`dedicated-private` entitlement.

## What you can do

- Create and manage a dedicated `Gateway` in your Tenant Namespace.
- Create its TLS Issuer/Certificate and HTTPRoutes targeting the local Gateway.
- Own the team's origin egress allowlist for the dedicated Envoy proxy via
  `CiliumNetworkPolicy` in the Namespace.
- Read the Gateway address to point team DNS; inspect status and Events.

A dedicated Gateway still requires Kyverno admission: one exact hostname inside
Tenant zones, HTTPS/443, TLS Terminate, one local Secret, same-Namespace HTTPRoutes,
and an entitled GatewayClass. Envoy Gateway runs in `GatewayNamespace` deployment
mode, so its proxy Deployment/Service/ServiceAccount are created in your Namespace;
those infrastructure objects are controller-owned and not team-editable.

## Tutorial: confirm entitlement and role

1. Open the Namespace Portal and load your Namespace (for example `retail-prod`).
2. Check **Protected metadata and rights** for labels such as
   `edge.example.com/dedicated-public: "true"` or
   `edge.example.com/dedicated-private: "true"` and the GatewayClasses annotation.
3. Confirm you can create a Gateway in the UI. If the class is not entitled or your
   identity is not a dedicated Gateway editor, creation is rejected by Kyverno or
   RBAC; ask an administrator to update the Tenant/role binding.
4. Check available dedicated classes: `edge-public` (`dedicated-public`) and
   `edge-private` (`dedicated-private`).

## Tutorial: prepare TLS for the dedicated Gateway

1. Create a local `Issuer` (for example `web-issuer`) via **Issuers** → **New**.
2. Create a `Certificate` for the dedicated hostname (for example
   `dedicated.example.com`) with Secret `web-tls` via **Certificates** → **New**, or
   create a TLS Secret with `kubectl`.
3. Wait for Certificate status Ready and confirm the Secret exists in the Namespace.

## Tutorial: create a dedicated Gateway

1. Open **Gateways** and choose **New**.
2. Fill in:
   - **Gateway name** — lowercase DNS label, for example `web`;
   - **GatewayClass** — `edge-public` or `edge-private` for an entitled Tenant;
   - **Listener name** — for example `web` (the HTTPRoute `sectionName` must match);
   - **Hostname** — exact hostname inside Tenant zones, not reserved (for example
     `dedicated.example.com`);
   - **TLS Secret name** — local Secret, for example `web-tls`.
3. Choose **Create**. Kyverno rejects address/infrastructure/allowedListeners/TLS
   overrides, cross-namespace Secrets, invalid hostnames and extra listeners.
4. Confirm the Gateway row shows `Accepted ✓` and `Programmed ✓` and an address (for
   example `172.30.0.202` in the sandbox). If `Programmed` is False, open **Events**
   and inspect the Gateway/Deployment events.
5. Equivalent YAML:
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

## Tutorial: route traffic to the dedicated Gateway

1. Create a Backend for the dedicated origin (for example `dedicated-origin` with
   FQDN `dedicated.origin.example.net:443` and System or custom CA trust).
2. Open **Routes** → **New**:
   - parent kind: `Gateway`;
   - parent name: `web`;
   - section name: `web`;
   - hostname: `dedicated.example.com`;
   - Backend target: `dedicated-origin` weight 100 (or weighted mix).
3. Choose **Create** and verify the route shows `Accepted ✓` and
   `ResolvedRefs ✓`.
4. Point DNS for `dedicated.example.com` at the Gateway status address:
   ```bash
   kubectl get gateway web -n retail-prod -o jsonpath='{.status.addresses}'
   ```

## Tutorial: start from default-deny and allow origins

The Namespace initializer creates `CiliumNetworkPolicy/edge-default-deny-egress`
selecting Envoy proxy pods with `egress: [{}]` — one empty rule is valid Cilium
syntax that puts the proxy into egress default-deny and allows nothing (including
DNS). The row is **Protected** in the UI; Kyverno blocks team edits/deletes.

To let the dedicated proxy reach approved origins:

1. Open **Egress** and choose **New**.
2. Enter:
   - **Policy name** — for example `web-egress`;
   - **Dedicated Gateway name** — `web` (selects
     `gateway.envoyproxy.io/owning-gateway-name: web`);
   - **Allowed origin FQDNs** — one per line, for example
     `dedicated.origin.example.net`;
   - **Port** — default `443`;
   - leave **Allow cluster DNS (kube-dns :53)** enabled.
3. Choose **Create**. The generated policy allows kube-dns, the Envoy Gateway xDS
   control service (`envoy-gateway-system/envoy-gateway:18000`) and your listed
   origins on the chosen port.
4. Confirm the policy shows `Valid: ✓`. If a policy has no rule section in any
   direction (for example `egress: []`), Cilium reports `Valid: False` and does not
   enforce it; the controller-owned baseline uses the valid `egress: [{}]` form.
5. Verify the allowed origin works through the dedicated Gateway and check **Events**
   / the Graph. The graph marks origins not allowed by any policy as blocked
   (`blocked · default-deny egress`).
6. To add origins, edit your own allow policy (not the baseline); multiple allow
   policies are additive. Delete your allow policy to withdraw access. The
   cluster-wide `CiliumClusterwideNetworkPolicy/edge-proxy-forbidden-destinations`
   still denies forbidden internal CIDRs, and the regional firewall is a second
   layer.
7. Full YAML example:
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

## Tutorial: inspect, edit and retire

1. **Topology:** open the resource graph and click the `web` Gateway, `web-route`,
   Backend, egress policy and origin nodes to inspect status/details/connections.
2. **Events:** open **Events**; filter **Warnings** for listener/certificate/Gateway
   issues. Common messages include `InvalidListener`, certificate `Issuing`/`Failed`,
   `Accepted=False` and `Programmed=False`; the message names the involved object.
3. **Edit YAML:** editing the Gateway keeps `metadata.name` fixed; changing the name
   is blocked with a warning because applying would create a second Gateway. To
   replace a Gateway, create a new name, move the route/DNS, then delete the old one.
4. **Delete:** remove routes, delete the Gateway, remove your egress allow policy and
   TLS resources if no longer needed. The controller-owned proxy infrastructure is
   cleaned up with the Gateway; the protected baseline stays.
5. **Troubleshooting:** see [Troubleshooting with Events](/guide/troubleshooting) and
   the [Tenant editor flows](/guide/tenant-editor).
