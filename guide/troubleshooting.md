# Troubleshooting with Kubernetes Events and status

Start with the Namespace overview warning banner and the **Events** tab. The Portal
shows Kubernetes Events in the Namespace, including Type (`Warning`/`Normal`),
Reason, involved object, message, count, last seen and source. Warning rows are
highlighted; use **Warnings** to isolate them.

Command-line equivalents:

```bash
kubectl get events -n <namespace> --sort-by=.lastTimestamp
kubectl describe listenerset <name> -n <namespace>
kubectl describe gateway <name> -n <namespace>
kubectl describe httproute <name> -n <namespace>
kubectl describe certificate <name> -n <namespace>
kubectl describe backend <name> -n <namespace>
kubectl get namespace <namespace> -o jsonpath='{.metadata.annotations.edge\.example\.com/metadata-error}'
```

## Common Event and status patterns

| Symptom / Event | Likely cause | Fix |
|---|---|---|
| `InvalidListener` on a ListenerSet or message “listener … not valid” | Hostname outside Tenant zones or reserved; TLS Secret missing/wrong namespace; parent Gateway not authorized by entitlement; listener name not `<namespace>-<listenerset>`; multiple listeners or non-443/HTTPS; route allowedRoutes not Same. | Check Tenant `edge.example.com/zones` and Namespace entitlement labels; confirm the TLS Secret exists locally with the exact name: `kubectl get secret -n <ns>`; use the Portal ListenerSets form or inspect Events/details; ask an admin to fix Tenant entitlements/zones. |
| Certificate `Issuing` then `Failed`/`BadConfig`; challenge errors | Wrong Issuer name/kind, missing Issuer credentials/Secret, ACME solver unsupported, DNS not pointing at solver; self-signed placeholder produces `BadConfig` empty Issuer DN warnings which are harmless for sandbox demo certs. | Use a local `Issuer` (not `ClusterIssuer`) in the Certificate; check `kubectl describe issuer,certificate -n <ns>` and CertificateRequest Events; for ACME DNS-01 configure solver via Edit YAML/kubectl and ensure DNS records; wait for Certificate `Ready` and Secret creation. |
| Listener status `Programmed=False` or Gateway `AddressNotAssigned` | TLS Secret not ready yet, Envoy proxy not ready, LB address not assigned yet, or Gateway/Envoy issue. | Wait for cert-manager; check Gateway status and Events; `kubectl get pods -n <gateway-namespace>`; for shared Gateways check platform controllers; for dedicated Gateways check events in the Tenant Namespace. |
| HTTPRoute `Accepted=False` or `ResolvedRefs=False` | Parent kind/name/sectionName mismatch, hostname differs from listener, Backend missing, cross-namespace reference or direct shared Gateway parent. | Compare `spec.parentRefs[0].sectionName` with the listener name and hostname with listener hostname; ensure Backend exists in same Namespace; check Events/status title. |
| Kyverno admission message on create/update | Hostname outside allowed zones, platform-reserved hostname, missing entitlement, listener naming, Backend TLS/SNI/FQDN/insecure/Secret ref, immutable Backend, forbidden workload/Service/RBAC, certificates using ClusterIssuer, protected baseline ConfigMap change. | Read the webhook message in the dialog; correct the YAML/form. See `docs/kyverno-policies.md` for each policy. |
| HTTP 409 on apply/edit | Server-side apply field-ownership conflict with another manager. | The API does not force apply. Reconcile in GitOps or with the same manager; do not force from the UI. |
| 403 in Portal or Admin console | Identity not bound to the needed group/role, or trying a read-only operation as viewer. | Check `/api/v1/me` groups; ask admin to bind Tenant owner/editor/dedicated/viewer or `edge-platform-admin` appropriately. Viewer writes are always denied. |
| Egress blocked / origin timeout through a dedicated Gateway | `edge-default-deny-egress` is default-deny (`egress: [{}]`). No allow rule for DNS, Envoy Gateway xDS or origin; or Cilium policy `Valid: False` because it has no rules in any direction. | Create a valid CiliumNetworkPolicy allowing kube-dns :53, `envoy-gateway-system/envoy-gateway:18000` and approved FQDN:443. Verify `kubectl get cnp -n <ns>` shows `VALID=True`; check graph blocked links and Events. |
| `CiliumNetworkPolicy` shows `Valid: False` “rule must have at least one of Ingress, IngressDeny, Egress, EgressDeny” | An egress policy has an empty `egress: []` list. Cilium rejects the whole policy. The default-deny baseline must use one empty rule `egress: [{}]`. | Restore the baseline via controller reconcile or use a valid allow policy with rules; never edit the protected baseline. |
| Events tab empty or warning says events forbidden | Your role cannot list Events in the Namespace (missing `events` get/list/watch) or Events expired from Kubernetes retention. | Request correct `edge-editor`/`edge-viewer` role binding; check `kubectl auth can-i list events -n <ns>`; use **Refresh**. |
| Tenant Namespace shows initializer error | Tenant missing/invalid entitlements/zones, missing region label, controller not running, or CRD missing. | Read `metadata-error` annotation; fix Tenant via admin; wait for reconcile. |
| Admin cannot change shared Gateway/GatewayClass/reserved hostnames | These are GitOps-owned; Admin UI is read-only for shared pools/classes and policy. | Make reviewed repository change: labeled shared Gateways/GatewayClasses; update all three hostname Kyverno policies for reserved hostnames; sync through Argo CD. |
| YAML edit does not change the resource name | The UI fixes `metadata.name`/`metadata.namespace` while editing; changing the name would create a separate resource. | Create new name via **New**/Apply YAML, switch routes/DNS/references, then delete old resource. |
| “create” replaced an existing resource | A New form with an existing name is blocked in UI; API POST applies by name. Use distinct name or Edit YAML/PUT. | Read the create/replace warning in Apply YAML. Use **Edit YAML** for existing object and **Apply YAML** intentionally for create/replace. |

## Step-by-step diagnosis flow

1. **Check authentication/identity:** open `/api/v1/me` or the identity pill; confirm groups.
2. **Check Namespace initialization:** overview **Protected metadata and rights**;
   `metadata-ready=true` and no `metadata-error`.
3. **Check events:** open **Events**, choose **Warnings**, identify involved object
   kind/name, then inspect the relevant tab (ListenerSets, Gateways, Routes,
   Certificates/Issuers, Backends, Egress).
4. **Check resource status:** status badge tooltip / `kubectl describe`.
5. **Check Kyverno/RBAC error:** the dialog text contains the reason; correct spec or
   ask for an admin/owner role change.
6. **Check DNS and connectivity:** unresolved/failed hosts may be DNS not pointing at
   Gateway `status.addresses`; test with `curl -vk --resolve`.
7. **For egress:** confirm dedicated Gateway and policy selector matches
   `gateway.envoyproxy.io/owning-gateway-name`, DNS/xDS/origin allow rules exist,
   policy `Valid=True`, and regional firewall permits origin.

## Quick access

- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Dedicated Gateway editor flows](/guide/dedicated-gateway-editor)
- [Tenant viewer flows](/guide/tenant-viewer)
- [CLI and API automation](/guide/api-automation)
- [Sandbox end-to-end tutorial](/guide/sandbox-tutorial)
