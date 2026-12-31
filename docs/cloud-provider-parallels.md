# Cloud-provider parallels

The edge platform delivers load balancing, TLS, routing and multi-tenant
network controls using Kubernetes-native components (Capsule, Envoy Gateway,
Gateway API, cert-manager, Cilium, Kyverno, Argo CD) instead of a cloud
provider's managed load balancer/DNS/certificate APIs. This page maps each
concept to AWS, Google Cloud and Azure equivalents and highlights where the
ownership boundary differs.

## 1. Concept mapping

| Edge platform concept | AWS analogue | Google Cloud analogue | Azure analogue | Important difference |
|---|---|---|---|---|
| Capsule Tenant + Namespace | AWS account / OU + VPC/subnet segmentation | Google Cloud project/folder + VPC/subnet | Azure subscription/resource group + VNet | Capsule is logical Kubernetes multi-tenancy in one shared cluster; cloud accounts/projects provide stronger infrastructure/API isolation. Capsule isolates namespaces/RBAC/policies, not nodes or cluster APIs. |
| Tenant annotations (`entitlements`, `zones`) | IAM permission sets/service quotas + Route 53 hosted-zone delegation | IAM roles/quotas + Cloud DNS managed-zone permissions | Azure RBAC/policy + Azure DNS zone permissions | Rights are Kubernetes annotations enforced by admission and the Namespace initializer, not cloud IAM. |
| Namespace initializer | AWS Control Tower Account Factory / landing-zone baseline automation | Google Cloud Project Factory / org policy baseline | Azure Landing Zone subscription vending / Azure Policy baseline | Initializer stamps labels/annotations, quota, network policy and CA copies from Tenant rights; it does not create cloud accounts. |
| Shared Gateway (`shared-public`) | Internet-facing ALB/NLB shared across services | External HTTP(S) load balancer shared across backend services | Public Application Gateway/Load Balancer shared by apps | One Envoy proxy fleet serves all Tenants on that shared pool; egress policy is administrator-managed. |
| Shared private Gateway (`shared-private`) | Internal ALB/NLB | Internal HTTP(S) load balancer | Internal Application Gateway/Load Balancer | Reachable only from approved internal networks. |
| Dedicated Gateway | Per-team ALB/NLB with its own listener/security group | Per-team load balancer/backend service | Per-team Application Gateway/Load Balancer | Independent Envoy proxy endpoint; teams own egress allow rules and can get isolated egress/SNAT via separate proxy pools. |
| GatewayClass + EnvoyProxy profile | LB type/scheme (`internet-facing` vs `internal`), subnets/security groups | LB scheme (external/internal), backend service, proxy-only subnets | Public/private frontend IP, SKU/tier, subnet | Admin chooses approved classes/profiles; teams cannot override infrastructure/addresses. |
| ListenerSet / Gateway listener | ALB listener (HTTPS:443) + host-header rule/ACM cert | HTTPS proxy target proxy/URL map host rule + cert map | HTTPS listener + multi-site listener/host rule + certificate | One listener per ListenerSet/Gateway here; hostname must be inside Tenant zones, not reserved. |
| HTTPRoute | ALB listener rules (host/path/weighted target groups) | URL map path/host rules + backend service weights | Routing rules/path-based routing + backend pools | Admin/Kyverno restrict paths/timeouts/filters/weights; origins are external Backends, not in-cluster Services. |
| Envoy Gateway Backend | Target group pointing to external IP/DNS; external endpoint | Backend service with external backend/network endpoint group | Backend pool with external FQDN/IP | Here only static FQDN + HTTPS with SNI equal FQDN and fixed trust; no in-cluster Service backend. |
| Team cert-manager Issuer + Certificate (or TLS Secret) | ACM certificate (public/private CA) + DNS validation credentials; ACM Private CA | Certificate Manager / classic certificates + CA Service | Key Vault/Application Gateway certificates + CA | Teams own issuer/Certificate/Secret lifecycle, not the platform. Cert-manager `Issuer` must be namespaced `kind: Issuer`; `ClusterIssuer` is blocked. |
| Team-managed DNS pointing at Gateway address | Route 53 record/alias to LB DNS name/IP | Cloud DNS A/AAAA/CNAME to LB IP | Azure DNS record to public/private IP/FQDN | Platform never creates/updates DNS. Team points DNS at Gateway `status.addresses` and owns TTL/rotation. |
| Administrator shared-pool Cilium policy | Security groups/NACLs + NAT gateway/route tables shared by LB | VPC firewall policies/Cloud NAT for shared proxy | NSGs/Azure Firewall/UDR + NAT Gateway for shared proxy | Single shared proxy cannot use a per-Tenant namespaced Cilium policy; admin maintains shared pool allowlists. |
| Team CiliumNetworkPolicy on dedicated Gateway | Per-team security group/NACL/firewall attached to that LB's egress | Per-team VPC firewall policy/Cloud NAT | Per-team NSG/firewall/outbound rule | Namespace initializer creates default-deny `edge-default-deny-egress` (`egress: [{}]`); teams add allow rules for DNS/origins. Cloud security groups are usually network-admin managed; here teams own dedicated proxy allow rules within cluster-wide forbidden CIDRs. |
| CiliumClusterwideNetworkPolicy `egressDeny` | Network ACL/route-table blackhole for metadata/cluster ranges | Hierarchical firewall policy deny | NSG/Azure Policy deny | Overrides team/admin allow policies for loopback/metadata/cluster/node/API/service ranges. |
| Cilium Egress Gateway / separate proxy node pool | NAT Gateway + Elastic IP per subnet/route table | Cloud NAT + static external IP per tier | NAT Gateway + public IP prefix per subnet | Governs source IP/SNAT. Shared proxy can vary SNAT by destination CIDR using Cilium Egress Gateway; per-tenant/backend SNAT normally needs separate proxy fleet/dedicated Gateway. |
| Kyverno ValidatingPolicy | AWS Organizations SCPs + IAM conditions + Config rules; admission via EKS/Kyverno | Org Policy + IAM conditions + Binary Authorization | Azure Policy + Azure RBAC conditions | Platform guardrails are Kubernetes admission policies, not cloud control-plane policies; they cannot replace cloud IAM or network firewall controls. |
| Argo CD platform apps | AWS IaC pipeline (CloudFormation/CDK/Terraform) for shared accounts | Terraform/Config Controller for shared projects | Bicep/Terraform for landing-zone resources | Platform Git owns foundation/policy/tenants; team routing/TLS/DNS is direct Kubernetes/team GitOps, not platform Git. |
| Shared pool allowlist union | Shared ALB target group/security group allows all its backends | Shared backend service/proxy allowlist | Shared App Gateway backend pool allowlist | One shared proxy/pool cannot distinguish Tenants at L3/L4; use dedicated Gateway for tenant-owned allowlists/SNAT. |

## 2. Traffic path comparison

### Cloud load balancer

```text
Client -> DNS alias/record -> Cloud LB frontend (managed multi-AZ)
       -> listener rule/host/path -> target group/backend service
       -> target (VM/private IP/container)
       -> egress from target subnet via NAT gateway/route table/security group
```

### Edge platform shared Gateway

```text
Client -> team-managed DNS -> shared Gateway regional L4 address
       -> Envoy proxy (shared proxy pods)
       -> HTTPRoute/ListenerSet rule -> external HTTPS Backend
       -> administrator Cilium policy + firewall -> external origin
```

### Edge platform dedicated Gateway

```text
Client -> team-managed DNS -> dedicated Gateway address (own Envoy proxy)
       -> Gateway listener/HTTPRoute -> external HTTPS Backend
       -> empty-default + team CiliumNetworkPolicy + firewall -> origin
```

Cloud load balancers usually have a managed control plane and automatically
distribute across zones. Here the platform team runs Envoy Gateway/Envoy
proxies, CNI/firewall, cert-manager, Kyverno and Capsule, and must size proxy
replicas, availability zones, PDBs and capacity itself. Cloud LB features such
as managed DDoS protection, WAF, Access Logs and global anycast are not
automatically provided; layer those on separately if required.

## 3. TLS and DNS parallels in detail

| Lifecycle step | Cloud | Edge platform |
|---|---|---|
| Who owns hostname rights? | Account/zone delegation + IAM | Tenant `edge.example.com/zones` annotation + platform reserved names |
| Who requests certificate? | AWS ACM / GCP Certificate Manager / Azure Key Vault or App Gateway | Team creates cert-manager Issuer + Certificate (or TLS Secret) in its Namespace |
| Who proves domain control? | ACM DNS/HTTP validation; GCP DNS authorization; Azure domain verification | Team's cert-manager Issuer solver (DNS-01/HTTP-01/CA) uses team-managed credentials/DNS; `selfSigned` is only a structural example |
| Where is TLS terminated? | Cloud LB frontend | Envoy Gateway listener using the team-owned Kubernetes TLS Secret |
| Who creates DNS records? | Route 53 / Cloud DNS / Azure DNS by DNS admin or automation | Team creates records at its DNS provider pointing at Gateway `status.addresses` |
| Rotation/failover | ACM renewal + Route 53 health checks/failover | cert-manager renewal + team DNS TTL/rotation/failover |
| Platform visibility | Cloud cert/DNS consoles | Kubernetes Certificate/Issuer status, ListenerSet/Gateway status and team DNS tooling; platform has no DNS/certificate state |

## 4. Egress, SNAT and firewall comparisons

- **Cloud:** egress source IP is usually determined by the target subnet's
  route table/NAT gateway (`AWS NAT Gateway + EIP`, `GCP Cloud NAT + static IP`,
  `Azure NAT Gateway + public IP prefix`). Security groups/firewalls attach to
  ENIs/subnets/VMs. Changing SNAT per backend typically means putting backends
  in different subnets/route tables/NAT gateways, or using separate load
  balancers.
- **Edge platform:** Egress source IP is determined by Envoy proxy pods/nodes
  plus CNI egress gateway/provider networking. CiliumNetworkPolicy controls
  *whether* a proxy may reach a FQDN/port; it does not choose SNAT.
  - Dedicated Gateway: proxy pods live in the team Namespace, and the Namespace
    has a default-deny Cilium policy (`egress: [{}]`); teams add allow rules. To give a
    dedicated Gateway a distinct SNAT IP, the administrator maps its proxy pods
    (`gateway.envoyproxy.io/owning-gateway-namespace`/`owning-gateway-name`) to
    a node pool/NAT/Cilium Egress Gateway policy.
  - Shared Gateway: one proxy fleet serves many Tenants. Team Namespace policies
    cannot select it; administrator shared-pool Cilium policies/firewall apply.
    Cilium Egress Gateway can vary SNAT by destination CIDR for shared proxy
    pods, but not by HTTP Host/route/backend when origins share IP ranges. For
    per-tenant or per-backend SNAT, use a dedicated Gateway/proxy pool.
- **Cloud security groups vs Cilium:** Cloud SGs/NACLs are network/infrastructure
  controls managed by cloud IAM; here CiliumNetworkPolicy is a Kubernetes
  resource. Dedicated Gateway teams can own their allow rules; cluster-wide
  forbidden destination deny and regional firewall remain admin controls.
- **WAF/DDoS:** Cloud LB/WAF services provide managed L7 filtering/DDoS; Envoy
  Gateway can be extended with WAF/rate limiting/telemetry, but that is not
  enabled by this platform contract.

## 5. Multi-tenancy parallels

| Aspect | Cloud account/project model | Capsule shared-cluster model |
|---|---|---|
| Boundary | Separate cloud account/project/subscription, quotas, IAM, VPC | Tenant + Namespaces, RBAC, quotas, Kyverno admission, network policies in one cluster |
| Namespace/project creation | Account vending/landing-zone pipeline | Team Tenant owner creates Namespace through Capsule; initializer derives metadata/baselines |
| Admin/team split | Cloud admins own IAM/guardrails; teams own workload resources | Platform admin owns foundation/Tenant rights; teams own Namespace edge/TLS/Secret/Cilium/DNS resources |
| Custom admission | Cloud policy/SCP/Azure Policy/Org Policy | Kyverno CEL ValidatingPolicy |
| Network isolation | Separate VPC/subnets/security groups/NAT | Shared cluster CNI/Cilium policies; dedicated Gateways/pools for egress isolation |
| Cluster control plane | Cloud-managed Kubernetes per account/cluster often | One trusted regional cluster; full region outage requires local recovery |

Capsule is not a substitute for cloud account isolation when compliance requires
separate control planes, billing, KMS keys, node pools or VPC boundaries. It is
a lighter shared-cluster multi-tenancy layer suitable for teams that accept
shared regional proxy infrastructure and Kubernetes RBAC/admission isolation.

## 6. When to use which model

| Need | Recommended approach |
|---|---|
| Standard public/private hostname on regional shared capacity | Shared Gateway + team ListenerSet/Certificate/DNS + admin-approved shared pool egress |
| Team-owned origin egress allowlist or isolated egress policy | Dedicated Gateway + default-deny Cilium baseline (`egress: [{}]`) + team CiliumNetworkPolicy |
| Distinct per-tenant or per-backend source IP/SNAT | Dedicated Gateway/proxy pool mapped to separate NAT gateway/egress gateway; shared proxy can only vary SNAT by destination CIDR |
| Strong compliance/account isolation, separate KMS/billing/node pools | Separate cloud account/project/subscription or separate cluster (outside Capsule shared-cluster model) |
| Managed DDoS/WAF/global anycast/global load balancing | Cloud provider LB/CDN/WAF in front of or instead of this regional Envoy Gateway deployment |
| Team-managed DNS/TLS lifecycle | Cert-manager Issuer/Certificate or TLS Secret in the Tenant Namespace; DNS at the team's provider pointing to Gateway addresses |
