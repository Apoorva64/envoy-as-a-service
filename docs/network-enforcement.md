# External origins and network enforcement

All application traffic leaves the gateway cluster. Origins are external VMs,
appliances, managed APIs or endpoints of another platform; no application
Deployment, Service, EndpointSlice or ReferenceGrant is required in the edge
cluster (Envoy infrastructure Services remain necessary).

## Origin approval layers

1. **Team-owned egress policy for dedicated Gateways (default empty):**
   Envoy Gateway runs in `GatewayNamespace` deployment mode, so a dedicated
   Gateway's Envoy proxy pods are created in the Tenant Namespace (shared pool
   proxies are created in `edge-public-system`/`edge-private-system`). The
   Namespace initializer creates a controller-owned `CiliumNetworkPolicy`
   named `edge-default-deny-egress` in every Tenant Namespace. It selects Envoy
   proxy pods (`gateway.envoyproxy.io/owning-gateway-name` exists) and has
   `egress: [{}]` (a single empty rule, which Cilium treats as default-deny
   without allowing any peer), so **no egress (including DNS) is allowed by
   default**. The
   baseline `NetworkPolicy/default-deny-all` excludes pods with the
   `gateway.envoyproxy.io/owning-gateway-name` label so it does not override
   these Cilium rules for proxy pods.
   Teams create their own additional `CiliumNetworkPolicy` allow rules in the
   Namespace (for example cluster DNS plus approved origin `toFQDNs`/ports;
   see `examples/team/retail-prod/dedicated/egress-policy.yaml`). Multiple
   Cilium allow policies are additive. Teams may not modify/delete the baseline
   `edge-default-deny-egress` (Kyverno `edge-cilium-egress-policy`).
2. **Administrator-managed shared pool policy:**
   Shared Gateways (`shared-public`, `shared-private`) live in platform
   namespaces and one proxy serves multiple Tenants; a namespaced team
   `CiliumNetworkPolicy` cannot select that proxy. Shared pool allowlists
   therefore remain administrator-managed as namespaced `CiliumNetworkPolicy`
   resources in `edge-public-system`/`edge-private-system`
   (`foundation/paris/network/cilium-egress.yaml`). Teams that need to own their
   egress allowlist use a dedicated Gateway.
3. **Cluster-wide forbidden-destination deny:**
   `edge-proxy-forbidden-destinations` (`CiliumClusterwideNetworkPolicy` with
   `egressDeny`) selects all Envoy proxy pods and blocks loopback,
   link-local/metadata, cluster Service/Pod/node/API and platform ingress
   networks even if a team policy or DNS answer permits them. Add actual
   regional CIDRs during qualification.
4. **Regional egress firewall/security group:** independently restrict proxy
   egress to approved origin networks/ports, resolvers, platform dependencies
   and health checks. Account for IPv4/IPv6, aliases, split DNS, address
   rotation and NAT. Do not allow arbitrary private ranges for internal origins.
5. **Kyverno admission (Backend structure only):** Backends require one static
   FQDN endpoint with valid DNS hostname/port, TLS with fixed SNI equal to the
   endpoint FQDN, verification enabled and exactly one trust source: `System`
   or one local CA ConfigMap labelled `edge.example.com/origin-ca=true`. Raw
   IPs, sockets, `KubernetesService`, `DynamicResolver`, fallback, insecure
   verification, Secret refs, arbitrary TLS fields, route filters, Service/
   ExternalName/ServiceImport backendRefs, port overrides and cross-namespace
   references are denied. Destination/TLS are immutable; replacement needs a
   new name and a name cannot be reused while a route references it. Admission
   does not decide origin reachability/exposure approval — Cilium policy and
   firewall do. Public/private GatewayClass exposure controls who can reach
   Envoy; a public proxy reaches a private origin only when an administrator or
   team policy permits it.

## Required environment replacements

Replace example CIDRs (`10.96.0.0/12`, `10.244.0.0/16`, `10.0.0.0/24`, loopback,
link-local/metadata and IPv6 ranges) with actual regional cluster networks.
Set approved origin FQDNs/ports for shared pools; teams set their own allow
rules for dedicated Gateways (starting from the default-deny baseline (`egress: [{}]`)).
Keep shared administrator egress policy and regional firewall in the same
reviewed change and verify outbound source IPs/origin allowlists before
publishing hostnames.
Private origins may use RFC1918 ranges; deny specific cluster/API/metadata/
platform ingress networks rather than blanket-denying all private space, and
adjust IPv6 unique-local deny if an approved private IPv6 origin uses it.

## TLS and origins

- Initial profile: static FQDN entries, HTTPS and administrator-allowed port
  (normally 443). Raw IPs, plaintext HTTP, arbitrary URL proxies and dynamic
  destinations are excluded.
- Team-owned cert-manager `Issuer`/`Certificate` or TLS Secret supplies the
  client-facing listener Secret. Origin trust uses system roots or an
  admin-replicated CA ConfigMap (`staff-origin-ca` source in
  `edge-platform-system` with `edge.example.com/origin-ca=true` and
  `edge.example.com/origin-ca-tenant=<tenant>`; the Namespace initializer copies
  it to every Tenant Namespace). No private key belongs in a ConfigMap.
- Envoy connects to `fqdn:port`, verifies upstream chain and DNS identity
  against the endpoint FQDN and sends fixed SNI equal to that FQDN. Client-facing
  HTTP Host/`:authority` is preserved; SNI does not rewrite HTTP headers. Origins
  must accept that authority; arbitrary hostname rewrites require a separately
  approved rewrite profile. Confirm wrong-name/untrusted certificates fail
  without plaintext fallback.
- DNS records are user-managed and point at Gateway `status.addresses`; the
  platform does not create, update or verify DNS records. No platform probe
  exists; use direct origin probes and Gateway status/direct TLS checks during
  qualification.
