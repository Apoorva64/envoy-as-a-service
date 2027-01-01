# Feature catalogue documentation

This section documents every feature in `alb-featires.md` by category, with its
AWS/ALB equivalent, platform implementation, current status and configuration
example or target design. Each feature has its own page at
`/guide/features/<category>/<feature>`.

## Status legend

| Status | Meaning |
|---|---|
| **Available** | This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below. |
| **Limited / constrained** | This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it. |
| **Envoy Gateway / admin-managed** | Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants. |
| **Not implemented (roadmap)** | This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work. |

## 1. Load balancer lifecycle (14 features)

A load balancer is represented by a Gateway API `Gateway`. Shared Gateways (`shared-public`, `shared-private`) live in platform namespaces and use ListenerSets delegated to Tenant Namespaces; dedicated Gateways live in the Tenant Namespace and get their own Envoy proxy Deployment/Service through Envoy Gateway `GatewayNamespace` mode.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Create/delete load balancer](/guide/features/load-balancer-lifecycle/create-delete-load-balancer) | Available | ALB  Load Balancer | [Open](/guide/features/load-balancer-lifecycle/create-delete-load-balancer) |
| [Public load balancer](/guide/features/load-balancer-lifecycle/public-load-balancer) | Available | ALB  Internet-facing | [Open](/guide/features/load-balancer-lifecycle/public-load-balancer) |
| [Private load balancer](/guide/features/load-balancer-lifecycle/private-load-balancer) | Available | ALB  Internal | [Open](/guide/features/load-balancer-lifecycle/private-load-balancer) |
| [Dedicated load balancer](/guide/features/load-balancer-lifecycle/dedicated-load-balancer) | Available | ALB  Individual ALB | [Open](/guide/features/load-balancer-lifecycle/dedicated-load-balancer) |
| [Shared load balancer](/guide/features/load-balancer-lifecycle/shared-load-balancer) | Available | ALB  Shared listeners | [Open](/guide/features/load-balancer-lifecycle/shared-load-balancer) |
| [Multiple availability zones](/guide/features/load-balancer-lifecycle/multiple-availability-zones) | Limited / constrained | ALB  Network mapping | [Open](/guide/features/load-balancer-lifecycle/multiple-availability-zones) |
| [Automatic scaling](/guide/features/load-balancer-lifecycle/automatic-scaling) | Not implemented (roadmap) | ALB  Managed scaling | [Open](/guide/features/load-balancer-lifecycle/automatic-scaling) |
| [Capacity reservation](/guide/features/load-balancer-lifecycle/capacity-reservation) | Limited / constrained | ALB  LCU reservation | [Open](/guide/features/load-balancer-lifecycle/capacity-reservation) |
| [IPv4](/guide/features/load-balancer-lifecycle/ipv4) | Available | ALB  IPv4 | [Open](/guide/features/load-balancer-lifecycle/ipv4) |
| [IPv6 / dual-stack](/guide/features/load-balancer-lifecycle/ipv6-dual-stack) | Envoy Gateway / admin-managed | ALB  Dual-stack | [Open](/guide/features/load-balancer-lifecycle/ipv6-dual-stack) |
| [Static public IP](/guide/features/load-balancer-lifecycle/static-public-ip) | Not implemented (roadmap) | AWS  NLB / Global Accelerator | [Open](/guide/features/load-balancer-lifecycle/static-public-ip) |
| [Deletion protection](/guide/features/load-balancer-lifecycle/deletion-protection) | Not implemented (roadmap) | ALB  Deletion protection | [Open](/guide/features/load-balancer-lifecycle/deletion-protection) |
| [Resource tagging](/guide/features/load-balancer-lifecycle/resource-tagging) | Available | ALB  AWS tags | [Open](/guide/features/load-balancer-lifecycle/resource-tagging) |
| [Deployment status](/guide/features/load-balancer-lifecycle/deployment-status) | Available | ALB  Provisioning status | [Open](/guide/features/load-balancer-lifecycle/deployment-status) |

## 2. Listener and protocol management (15 features)

Listeners are declared on Gateway API `Gateway` (dedicated or shared) or `ListenerSet` (`shared-public`/`shared-private`). Tenant policy currently enforces one exact-host HTTPS/443 listener per team ListenerSet/Gateway; protocol and listener tuning beyond Gateway API requires Envoy Gateway traffic policies, which are platform-admin managed.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [HTTP listener](/guide/features/listener-and-protocol-management/http-listener) | Limited / constrained | ALB  HTTP | [Open](/guide/features/listener-and-protocol-management/http-listener) |
| [HTTPS listener](/guide/features/listener-and-protocol-management/https-listener) | Available | ALB  HTTPS | [Open](/guide/features/listener-and-protocol-management/https-listener) |
| [Multiple listener ports](/guide/features/listener-and-protocol-management/multiple-listener-ports) | Limited / constrained | ALB  Listeners | [Open](/guide/features/listener-and-protocol-management/multiple-listener-ports) |
| [Shared HTTPS port](/guide/features/listener-and-protocol-management/shared-https-port) | Available | ALB  SNI | [Open](/guide/features/listener-and-protocol-management/shared-https-port) |
| [HTTP/1.1](/guide/features/listener-and-protocol-management/http-1-1) | Available | ALB  HTTP/1.1 | [Open](/guide/features/listener-and-protocol-management/http-1-1) |
| [HTTP/2](/guide/features/listener-and-protocol-management/http-2) | Limited / constrained | ALB  HTTP/2 | [Open](/guide/features/listener-and-protocol-management/http-2) |
| [HTTP/3 / QUIC](/guide/features/listener-and-protocol-management/http-3-quic) | Envoy Gateway / admin-managed | AWS  CloudFront | [Open](/guide/features/listener-and-protocol-management/http-3-quic) |
| [gRPC](/guide/features/listener-and-protocol-management/grpc) | Envoy Gateway / admin-managed | ALB  gRPC | [Open](/guide/features/listener-and-protocol-management/grpc) |
| [gRPC-Web](/guide/features/listener-and-protocol-management/grpc-web) | Not implemented (roadmap) | Extended | [Open](/guide/features/listener-and-protocol-management/grpc-web) |
| [WebSockets](/guide/features/listener-and-protocol-management/websockets) | Available | ALB  WebSocket | [Open](/guide/features/listener-and-protocol-management/websockets) |
| [Server-Sent Events](/guide/features/listener-and-protocol-management/server-sent-events) | Limited / constrained | ALB  HTTP streaming | [Open](/guide/features/listener-and-protocol-management/server-sent-events) |
| [Raw TCP](/guide/features/listener-and-protocol-management/raw-tcp) | Envoy Gateway / admin-managed | AWS  NLB | [Open](/guide/features/listener-and-protocol-management/raw-tcp) |
| [UDP](/guide/features/listener-and-protocol-management/udp) | Envoy Gateway / admin-managed | AWS  NLB | [Open](/guide/features/listener-and-protocol-management/udp) |
| [TLS passthrough](/guide/features/listener-and-protocol-management/tls-passthrough) | Envoy Gateway / admin-managed | AWS  NLB | [Open](/guide/features/listener-and-protocol-management/tls-passthrough) |
| [gRPC-JSON transcoding](/guide/features/listener-and-protocol-management/grpc-json-transcoding) | Not implemented (roadmap) | Extended | [Open](/guide/features/listener-and-protocol-management/grpc-json-transcoding) |

## 3. Domain and DNS management (12 features)

The platform does not own or write DNS records. Tenant members supply listener hostnames inside the Tenant's allowed zones (validated by Kyverno) and point their own DNS records at the Gateway `status.addresses` reported by the Portal or kubectl. There is no Domain CRD or platform DNS controller.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Generated load balancer DNS name](/guide/features/domain-and-dns-management/generated-load-balancer-dns-name) | Not implemented (roadmap) | ALB  DNS name | [Open](/guide/features/domain-and-dns-management/generated-load-balancer-dns-name) |
| [Custom domain](/guide/features/domain-and-dns-management/custom-domain) | Available | AWS  Route 53 | [Open](/guide/features/domain-and-dns-management/custom-domain) |
| [Multiple domains](/guide/features/domain-and-dns-management/multiple-domains) | Limited / constrained | ALB  Host routing | [Open](/guide/features/domain-and-dns-management/multiple-domains) |
| [Wildcard domains](/guide/features/domain-and-dns-management/wildcard-domains) | Limited / constrained | ALB  Host conditions | [Open](/guide/features/domain-and-dns-management/wildcard-domains) |
| [Public DNS zones](/guide/features/domain-and-dns-management/public-dns-zones) | Not implemented (roadmap) | AWS  Route 53 | [Open](/guide/features/domain-and-dns-management/public-dns-zones) |
| [Private DNS zones](/guide/features/domain-and-dns-management/private-dns-zones) | Not implemented (roadmap) | AWS  Route 53 | [Open](/guide/features/domain-and-dns-management/private-dns-zones) |
| [Automatic DNS registration](/guide/features/domain-and-dns-management/automatic-dns-registration) | Not implemented (roadmap) | AWS  Route 53 | [Open](/guide/features/domain-and-dns-management/automatic-dns-registration) |
| [Domain ownership validation](/guide/features/domain-and-dns-management/domain-ownership-validation) | Limited / constrained | AWS  ACM validation | [Open](/guide/features/domain-and-dns-management/domain-ownership-validation) |
| [DNS delegation per project](/guide/features/domain-and-dns-management/dns-delegation-per-project) | Available | AWS  Hosted zones | [Open](/guide/features/domain-and-dns-management/dns-delegation-per-project) |
| [Multiple DNS providers](/guide/features/domain-and-dns-management/multiple-dns-providers) | Limited / constrained | Extended | [Open](/guide/features/domain-and-dns-management/multiple-dns-providers) |
| [TSIG / RFC2136 support](/guide/features/domain-and-dns-management/tsig-rfc2136-support) | Not implemented (roadmap) | Extended | [Open](/guide/features/domain-and-dns-management/tsig-rfc2136-support) |
| [Domain conflict prevention](/guide/features/domain-and-dns-management/domain-conflict-prevention) | Limited / constrained | Extended | [Open](/guide/features/domain-and-dns-management/domain-conflict-prevention) |

## 4. TLS and certificate management (17 features)

TLS termination uses Gateway API listeners with a local Kubernetes Secret. Teams own a namespaced cert-manager `Issuer` and `Certificate` (or a manually created TLS Secret); `ClusterIssuer` references are forbidden for team Certificates. Envoy Gateway connects to external Backends with TLS validation using the Backend CRD trust settings.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [TLS termination](/guide/features/tls-and-certificate-management/tls-termination) | Available | ALB  HTTPS listener | [Open](/guide/features/tls-and-certificate-management/tls-termination) |
| [Certificate import](/guide/features/tls-and-certificate-management/certificate-import) | Available | AWS  ACM import | [Open](/guide/features/tls-and-certificate-management/certificate-import) |
| [Automatic certificate issuance](/guide/features/tls-and-certificate-management/automatic-certificate-issuance) | Available | AWS  ACM | [Open](/guide/features/tls-and-certificate-management/automatic-certificate-issuance) |
| [Automatic renewal](/guide/features/tls-and-certificate-management/automatic-renewal) | Available | AWS  ACM | [Open](/guide/features/tls-and-certificate-management/automatic-renewal) |
| [Multiple certificates per listener](/guide/features/tls-and-certificate-management/multiple-certificates-per-listener) | Limited / constrained | ALB  SNI certificates | [Open](/guide/features/tls-and-certificate-management/multiple-certificates-per-listener) |
| [Wildcard certificates](/guide/features/tls-and-certificate-management/wildcard-certificates) | Limited / constrained | AWS  ACM | [Open](/guide/features/tls-and-certificate-management/wildcard-certificates) |
| [Private CA certificates](/guide/features/tls-and-certificate-management/private-ca-certificates) | Available | AWS  Private CA | [Open](/guide/features/tls-and-certificate-management/private-ca-certificates) |
| [TLS version restrictions](/guide/features/tls-and-certificate-management/tls-version-restrictions) | Envoy Gateway / admin-managed | ALB  Security policy | [Open](/guide/features/tls-and-certificate-management/tls-version-restrictions) |
| [Cipher suite configuration](/guide/features/tls-and-certificate-management/cipher-suite-configuration) | Envoy Gateway / admin-managed | ALB  Security policy | [Open](/guide/features/tls-and-certificate-management/cipher-suite-configuration) |
| [Client mTLS](/guide/features/tls-and-certificate-management/client-mtls) | Envoy Gateway / admin-managed | ALB  Mutual authentication | [Open](/guide/features/tls-and-certificate-management/client-mtls) |
| [Client CA trust management](/guide/features/tls-and-certificate-management/client-ca-trust-management) | Envoy Gateway / admin-managed | ALB  Trust stores | [Open](/guide/features/tls-and-certificate-management/client-ca-trust-management) |
| [Client certificate forwarding](/guide/features/tls-and-certificate-management/client-certificate-forwarding) | Envoy Gateway / admin-managed | ALB  mTLS headers | [Open](/guide/features/tls-and-certificate-management/client-certificate-forwarding) |
| [Certificate revocation checks](/guide/features/tls-and-certificate-management/certificate-revocation-checks) | Envoy Gateway / admin-managed | ALB  CRL support | [Open](/guide/features/tls-and-certificate-management/certificate-revocation-checks) |
| [Backend HTTPS](/guide/features/tls-and-certificate-management/backend-https) | Available | ALB  HTTPS target group | [Open](/guide/features/tls-and-certificate-management/backend-https) |
| [Backend certificate validation](/guide/features/tls-and-certificate-management/backend-certificate-validation) | Available | Extended | [Open](/guide/features/tls-and-certificate-management/backend-certificate-validation) |
| [Backend mTLS](/guide/features/tls-and-certificate-management/backend-mtls) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/tls-and-certificate-management/backend-mtls) |
| [Custom certificate issuers](/guide/features/tls-and-certificate-management/custom-certificate-issuers) | Limited / constrained | Extended | [Open](/guide/features/tls-and-certificate-management/custom-certificate-issuers) |

## 5. Routing and traffic matching (20 features)

HTTP routing is expressed with Gateway API `HTTPRoute`. Current Tenant admission (Kyverno `edge-httproute-rules`) allows one exact hostname and PathPrefix/Exact matches on paths, request timeouts of 1-60s and 1-4 weighted local Backend references. Filters, header/query/method matchers and other route kinds are denied until separately enabled by the platform.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Host-based routing](/guide/features/routing-and-traffic-matching/host-based-routing) | Available | ALB  Host-header | [Open](/guide/features/routing-and-traffic-matching/host-based-routing) |
| [Path-based routing](/guide/features/routing-and-traffic-matching/path-based-routing) | Available | ALB  Path-pattern | [Open](/guide/features/routing-and-traffic-matching/path-based-routing) |
| [Exact path matching](/guide/features/routing-and-traffic-matching/exact-path-matching) | Available | ALB  Path conditions | [Open](/guide/features/routing-and-traffic-matching/exact-path-matching) |
| [Prefix matching](/guide/features/routing-and-traffic-matching/prefix-matching) | Available | ALB  Path conditions | [Open](/guide/features/routing-and-traffic-matching/prefix-matching) |
| [Regex path matching](/guide/features/routing-and-traffic-matching/regex-path-matching) | Envoy Gateway / admin-managed | ALB  Regex conditions | [Open](/guide/features/routing-and-traffic-matching/regex-path-matching) |
| [HTTP method matching](/guide/features/routing-and-traffic-matching/http-method-matching) | Envoy Gateway / admin-managed | ALB  Method condition | [Open](/guide/features/routing-and-traffic-matching/http-method-matching) |
| [Header matching](/guide/features/routing-and-traffic-matching/header-matching) | Envoy Gateway / admin-managed | ALB  HTTP-header | [Open](/guide/features/routing-and-traffic-matching/header-matching) |
| [Query parameter matching](/guide/features/routing-and-traffic-matching/query-parameter-matching) | Envoy Gateway / admin-managed | ALB  Query-string | [Open](/guide/features/routing-and-traffic-matching/query-parameter-matching) |
| [Source IP matching](/guide/features/routing-and-traffic-matching/source-ip-matching) | Envoy Gateway / admin-managed | ALB  Source-IP condition | [Open](/guide/features/routing-and-traffic-matching/source-ip-matching) |
| [Cookie-based routing](/guide/features/routing-and-traffic-matching/cookie-based-routing) | Envoy Gateway / admin-managed | ALB  Header condition | [Open](/guide/features/routing-and-traffic-matching/cookie-based-routing) |
| [gRPC service matching](/guide/features/routing-and-traffic-matching/grpc-service-matching) | Envoy Gateway / admin-managed | ALB  gRPC path routing | [Open](/guide/features/routing-and-traffic-matching/grpc-service-matching) |
| [gRPC method matching](/guide/features/routing-and-traffic-matching/grpc-method-matching) | Envoy Gateway / admin-managed | ALB  gRPC path routing | [Open](/guide/features/routing-and-traffic-matching/grpc-method-matching) |
| [Combined matching conditions](/guide/features/routing-and-traffic-matching/combined-matching-conditions) | Limited / constrained | ALB  Listener rules | [Open](/guide/features/routing-and-traffic-matching/combined-matching-conditions) |
| [Default backend](/guide/features/routing-and-traffic-matching/default-backend) | Available | ALB  Default action | [Open](/guide/features/routing-and-traffic-matching/default-backend) |
| [Weighted routing](/guide/features/routing-and-traffic-matching/weighted-routing) | Available | ALB  Weighted target groups | [Open](/guide/features/routing-and-traffic-matching/weighted-routing) |
| [Canary routing](/guide/features/routing-and-traffic-matching/canary-routing) | Available | ALB  Weighted target groups | [Open](/guide/features/routing-and-traffic-matching/canary-routing) |
| [Blue/green routing](/guide/features/routing-and-traffic-matching/blue-green-routing) | Available | ALB  Weighted target groups | [Open](/guide/features/routing-and-traffic-matching/blue-green-routing) |
| [Traffic mirroring](/guide/features/routing-and-traffic-matching/traffic-mirroring) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/routing-and-traffic-matching/traffic-mirroring) |
| [Metadata-driven routing](/guide/features/routing-and-traffic-matching/metadata-driven-routing) | Not implemented (roadmap) | Extended | [Open](/guide/features/routing-and-traffic-matching/metadata-driven-routing) |
| [Dynamic endpoint selection](/guide/features/routing-and-traffic-matching/dynamic-endpoint-selection) | Not implemented (roadmap) | Extended | [Open](/guide/features/routing-and-traffic-matching/dynamic-endpoint-selection) |

## 6. Request and response manipulation (19 features)

HTTPRoute filters (`RequestRedirect`, `URLRewrite`, `RequestHeaderModifier`, `ResponseHeaderModifier`, `RequestMirror`) and Envoy Gateway policies can perform these transforms. Current Tenant admission explicitly denies HTTPRoute filters/retries/mirroring and unreviewed Envoy policies, and team RBAC does not grant those resources; a platform administrator must enable and qualify them before tenants can use them.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [HTTP-to-HTTPS redirect](/guide/features/request-and-response-manipulation/http-to-https-redirect) | Envoy Gateway / admin-managed | ALB  Redirect | [Open](/guide/features/request-and-response-manipulation/http-to-https-redirect) |
| [Host redirect](/guide/features/request-and-response-manipulation/host-redirect) | Envoy Gateway / admin-managed | ALB  Redirect | [Open](/guide/features/request-and-response-manipulation/host-redirect) |
| [Path redirect](/guide/features/request-and-response-manipulation/path-redirect) | Envoy Gateway / admin-managed | ALB  Redirect | [Open](/guide/features/request-and-response-manipulation/path-redirect) |
| [URL rewrite](/guide/features/request-and-response-manipulation/url-rewrite) | Envoy Gateway / admin-managed | ALB  URL transform | [Open](/guide/features/request-and-response-manipulation/url-rewrite) |
| [Host rewrite](/guide/features/request-and-response-manipulation/host-rewrite) | Envoy Gateway / admin-managed | ALB  Host transform | [Open](/guide/features/request-and-response-manipulation/host-rewrite) |
| [Regex URL rewrite](/guide/features/request-and-response-manipulation/regex-url-rewrite) | Envoy Gateway / admin-managed | ALB  Regex transform | [Open](/guide/features/request-and-response-manipulation/regex-url-rewrite) |
| [Fixed response](/guide/features/request-and-response-manipulation/fixed-response) | Envoy Gateway / admin-managed | ALB  Fixed-response | [Open](/guide/features/request-and-response-manipulation/fixed-response) |
| [Custom maintenance page](/guide/features/request-and-response-manipulation/custom-maintenance-page) | Envoy Gateway / admin-managed | ALB  Fixed-response | [Open](/guide/features/request-and-response-manipulation/custom-maintenance-page) |
| [Arbitrary request header injection](/guide/features/request-and-response-manipulation/arbitrary-request-header-injection) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/request-and-response-manipulation/arbitrary-request-header-injection) |
| [Remove request headers](/guide/features/request-and-response-manipulation/remove-request-headers) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/request-and-response-manipulation/remove-request-headers) |
| [Dynamic header values](/guide/features/request-and-response-manipulation/dynamic-header-values) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/request-and-response-manipulation/dynamic-header-values) |
| [Response header injection](/guide/features/request-and-response-manipulation/response-header-injection) | Envoy Gateway / admin-managed | ALB  Limited header modification | [Open](/guide/features/request-and-response-manipulation/response-header-injection) |
| [Arbitrary response header removal](/guide/features/request-and-response-manipulation/arbitrary-response-header-removal) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/request-and-response-manipulation/arbitrary-response-header-removal) |
| [Custom backend error pages](/guide/features/request-and-response-manipulation/custom-backend-error-pages) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/request-and-response-manipulation/custom-backend-error-pages) |
| [Replace backend response code/body](/guide/features/request-and-response-manipulation/replace-backend-response-code-body) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/request-and-response-manipulation/replace-backend-response-code-body) |
| [Response compression](/guide/features/request-and-response-manipulation/response-compression) | Envoy Gateway / admin-managed | AWS  CloudFront | [Open](/guide/features/request-and-response-manipulation/response-compression) |
| [Request body transformation](/guide/features/request-and-response-manipulation/request-body-transformation) | Not implemented (roadmap) | AWS  API Gateway | [Open](/guide/features/request-and-response-manipulation/request-body-transformation) |
| [Response body transformation](/guide/features/request-and-response-manipulation/response-body-transformation) | Not implemented (roadmap) | AWS  API Gateway | [Open](/guide/features/request-and-response-manipulation/response-body-transformation) |
| [JSON/XML conversion](/guide/features/request-and-response-manipulation/json-xml-conversion) | Not implemented (roadmap) | Extended | [Open](/guide/features/request-and-response-manipulation/json-xml-conversion) |

## 7. Target group and backend management (16 features)

A target group is an Envoy Gateway `Backend` resource. Current Kyverno `edge-backend-origin` requires exactly one static external FQDN endpoint with port, TLS SNI equal to that FQDN, verification enabled and System or one approved local CA ConfigMap trust. Raw IP/socket targets, in-cluster Service references, dynamic resolvers and extra endpoints are denied.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Create backend group](/guide/features/target-group-and-backend-management/create-backend-group) | Available | ALB  Target group | [Open](/guide/features/target-group-and-backend-management/create-backend-group) |
| [Register IP targets](/guide/features/target-group-and-backend-management/register-ip-targets) | Limited / constrained | ALB  IP target | [Open](/guide/features/target-group-and-backend-management/register-ip-targets) |
| [Remove IP targets](/guide/features/target-group-and-backend-management/remove-ip-targets) | Limited / constrained | ALB  DeregisterTargets | [Open](/guide/features/target-group-and-backend-management/remove-ip-targets) |
| [FQDN targets](/guide/features/target-group-and-backend-management/fqdn-targets) | Available | Extended | [Open](/guide/features/target-group-and-backend-management/fqdn-targets) |
| [DNS-based discovery](/guide/features/target-group-and-backend-management/dns-based-discovery) | Available | Extended | [Open](/guide/features/target-group-and-backend-management/dns-based-discovery) |
| [Multiple backend ports](/guide/features/target-group-and-backend-management/multiple-backend-ports) | Limited / constrained | ALB  Target registration | [Open](/guide/features/target-group-and-backend-management/multiple-backend-ports) |
| [External VM targets](/guide/features/target-group-and-backend-management/external-vm-targets) | Available | ALB  IP targets | [Open](/guide/features/target-group-and-backend-management/external-vm-targets) |
| [On-premise targets](/guide/features/target-group-and-backend-management/on-premise-targets) | Available | ALB  Private IP connectivity | [Open](/guide/features/target-group-and-backend-management/on-premise-targets) |
| [Multi-cloud targets](/guide/features/target-group-and-backend-management/multi-cloud-targets) | Available | Extended | [Open](/guide/features/target-group-and-backend-management/multi-cloud-targets) |
| [External Kubernetes services](/guide/features/target-group-and-backend-management/external-kubernetes-services) | Available | Extended | [Open](/guide/features/target-group-and-backend-management/external-kubernetes-services) |
| [Backend protocol selection](/guide/features/target-group-and-backend-management/backend-protocol-selection) | Limited / constrained | ALB  Target protocol | [Open](/guide/features/target-group-and-backend-management/backend-protocol-selection) |
| [Backend host override](/guide/features/target-group-and-backend-management/backend-host-override) | Envoy Gateway / admin-managed | ALB  Host rewrite | [Open](/guide/features/target-group-and-backend-management/backend-host-override) |
| [Backend SNI configuration](/guide/features/target-group-and-backend-management/backend-sni-configuration) | Limited / constrained | Extended | [Open](/guide/features/target-group-and-backend-management/backend-sni-configuration) |
| [Target health visibility](/guide/features/target-group-and-backend-management/target-health-visibility) | Limited / constrained | ALB  DescribeTargetHealth | [Open](/guide/features/target-group-and-backend-management/target-health-visibility) |
| [Backend sharing between routes](/guide/features/target-group-and-backend-management/backend-sharing-between-routes) | Available | ALB  Shared target groups | [Open](/guide/features/target-group-and-backend-management/backend-sharing-between-routes) |
| [Lambda targets](/guide/features/target-group-and-backend-management/lambda-targets) | Not implemented (roadmap) | ALB  Lambda target group | [Open](/guide/features/target-group-and-backend-management/lambda-targets) |

## 8. Load balancing algorithms (14 features)

Envoy Gateway uses an Envoy cluster per Backend/route target. Weighted routing is available today through HTTPRoute `backendRefs[].weight`; other algorithms and hash policies require a `BackendTrafficPolicy` (platform-admin managed; currently denied in Tenant Namespaces by Kyverno `edge-disable-unreviewed-extensions`).

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Round robin](/guide/features/load-balancing-algorithms/round-robin) | Available | ALB  Round robin | [Open](/guide/features/load-balancing-algorithms/round-robin) |
| [Least requests](/guide/features/load-balancing-algorithms/least-requests) | Envoy Gateway / admin-managed | ALB  Least outstanding requests | [Open](/guide/features/load-balancing-algorithms/least-requests) |
| [Random balancing](/guide/features/load-balancing-algorithms/random-balancing) | Envoy Gateway / admin-managed | ALB  Weighted random, broadly comparable | [Open](/guide/features/load-balancing-algorithms/random-balancing) |
| [Weighted backend groups](/guide/features/load-balancing-algorithms/weighted-backend-groups) | Available | ALB  Weighted forwarding | [Open](/guide/features/load-balancing-algorithms/weighted-backend-groups) |
| [Weighted individual endpoints](/guide/features/load-balancing-algorithms/weighted-individual-endpoints) | Limited / constrained | ALB  Automatic Target Weights, partial equivalent | [Open](/guide/features/load-balancing-algorithms/weighted-individual-endpoints) |
| [Consistent hashing](/guide/features/load-balancing-algorithms/consistent-hashing) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/load-balancing-algorithms/consistent-hashing) |
| [Source IP hashing](/guide/features/load-balancing-algorithms/source-ip-hashing) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/load-balancing-algorithms/source-ip-hashing) |
| [Header-based hashing](/guide/features/load-balancing-algorithms/header-based-hashing) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/load-balancing-algorithms/header-based-hashing) |
| [Cookie-based session affinity](/guide/features/load-balancing-algorithms/cookie-based-session-affinity) | Envoy Gateway / admin-managed | ALB  Stickiness | [Open](/guide/features/load-balancing-algorithms/cookie-based-session-affinity) |
| [Slow start](/guide/features/load-balancing-algorithms/slow-start) | Envoy Gateway / admin-managed | ALB  Slow start | [Open](/guide/features/load-balancing-algorithms/slow-start) |
| [Cross-zone balancing](/guide/features/load-balancing-algorithms/cross-zone-balancing) | Envoy Gateway / admin-managed | ALB  Cross-zone | [Open](/guide/features/load-balancing-algorithms/cross-zone-balancing) |
| [Zone-aware routing](/guide/features/load-balancing-algorithms/zone-aware-routing) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/load-balancing-algorithms/zone-aware-routing) |
| [Priority-based failover](/guide/features/load-balancing-algorithms/priority-based-failover) | Not implemented (roadmap) | Extended | [Open](/guide/features/load-balancing-algorithms/priority-based-failover) |
| [Load-aware balancing](/guide/features/load-balancing-algorithms/load-aware-balancing) | Not implemented (roadmap) | Extended | [Open](/guide/features/load-balancing-algorithms/load-aware-balancing) |

## 9. Health checking and resilience (25 features)

Envoy Gateway exposes active/passive health checks, retries, circuit breakers and timeout controls through `BackendTrafficPolicy`. That policy is currently not allowed in Tenant Namespaces (Kyverno `edge-disable-unreviewed-extensions`); a platform administrator must qualify and apply it. Per-route request timeout 1-60s is available today through HTTPRoute `timeouts.request`.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [HTTP health checks](/guide/features/health-checking-and-resilience/http-health-checks) | Envoy Gateway / admin-managed | ALB  Health checks | [Open](/guide/features/health-checking-and-resilience/http-health-checks) |
| [HTTPS health checks](/guide/features/health-checking-and-resilience/https-health-checks) | Envoy Gateway / admin-managed | ALB  Health checks | [Open](/guide/features/health-checking-and-resilience/https-health-checks) |
| [gRPC health checks](/guide/features/health-checking-and-resilience/grpc-health-checks) | Envoy Gateway / admin-managed | ALB  gRPC health checks | [Open](/guide/features/health-checking-and-resilience/grpc-health-checks) |
| [TCP health checks](/guide/features/health-checking-and-resilience/tcp-health-checks) | Envoy Gateway / admin-managed | AWS  NLB | [Open](/guide/features/health-checking-and-resilience/tcp-health-checks) |
| [Custom health check path](/guide/features/health-checking-and-resilience/custom-health-check-path) | Envoy Gateway / admin-managed | ALB  Health check path | [Open](/guide/features/health-checking-and-resilience/custom-health-check-path) |
| [Custom health check port](/guide/features/health-checking-and-resilience/custom-health-check-port) | Envoy Gateway / admin-managed | ALB  Health check port | [Open](/guide/features/health-checking-and-resilience/custom-health-check-port) |
| [Health check interval](/guide/features/health-checking-and-resilience/health-check-interval) | Envoy Gateway / admin-managed | ALB  Interval | [Open](/guide/features/health-checking-and-resilience/health-check-interval) |
| [Healthy/unhealthy thresholds](/guide/features/health-checking-and-resilience/healthy-unhealthy-thresholds) | Envoy Gateway / admin-managed | ALB  Thresholds | [Open](/guide/features/health-checking-and-resilience/healthy-unhealthy-thresholds) |
| [Expected response status](/guide/features/health-checking-and-resilience/expected-response-status) | Envoy Gateway / admin-managed | ALB  Health matcher | [Open](/guide/features/health-checking-and-resilience/expected-response-status) |
| [Custom health check headers](/guide/features/health-checking-and-resilience/custom-health-check-headers) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/health-checking-and-resilience/custom-health-check-headers) |
| [Passive health checks](/guide/features/health-checking-and-resilience/passive-health-checks) | Envoy Gateway / admin-managed | ALB  ATW, partial equivalent | [Open](/guide/features/health-checking-and-resilience/passive-health-checks) |
| [Automatic endpoint ejection](/guide/features/health-checking-and-resilience/automatic-endpoint-ejection) | Envoy Gateway / admin-managed | ALB  Anomaly mitigation, partial equivalent | [Open](/guide/features/health-checking-and-resilience/automatic-endpoint-ejection) |
| [Failure threshold policies](/guide/features/health-checking-and-resilience/failure-threshold-policies) | Envoy Gateway / admin-managed | ALB  Target group health settings | [Open](/guide/features/health-checking-and-resilience/failure-threshold-policies) |
| [Target draining](/guide/features/health-checking-and-resilience/target-draining) | Limited / constrained | ALB  Deregistration delay | [Open](/guide/features/health-checking-and-resilience/target-draining) |
| [Configurable fail-open/fail-closed](/guide/features/health-checking-and-resilience/configurable-fail-open-fail-closed) | Envoy Gateway / admin-managed | ALB  Fail-open / routing failover | [Open](/guide/features/health-checking-and-resilience/configurable-fail-open-fail-closed) |
| [Automatic retries](/guide/features/health-checking-and-resilience/automatic-retries) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/health-checking-and-resilience/automatic-retries) |
| [Retry conditions](/guide/features/health-checking-and-resilience/retry-conditions) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/health-checking-and-resilience/retry-conditions) |
| [Per-attempt timeout](/guide/features/health-checking-and-resilience/per-attempt-timeout) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/health-checking-and-resilience/per-attempt-timeout) |
| [Retry backoff](/guide/features/health-checking-and-resilience/retry-backoff) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/health-checking-and-resilience/retry-backoff) |
| [Circuit breaking](/guide/features/health-checking-and-resilience/circuit-breaking) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/health-checking-and-resilience/circuit-breaking) |
| [Pending request limits](/guide/features/health-checking-and-resilience/pending-request-limits) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/health-checking-and-resilience/pending-request-limits) |
| [Concurrent request protection](/guide/features/health-checking-and-resilience/concurrent-request-protection) | Envoy Gateway / admin-managed | ALB  Target Optimizer, partial equivalent | [Open](/guide/features/health-checking-and-resilience/concurrent-request-protection) |
| [Graceful proxy shutdown](/guide/features/health-checking-and-resilience/graceful-proxy-shutdown) | Available | ALB  Managed lifecycle | [Open](/guide/features/health-checking-and-resilience/graceful-proxy-shutdown) |
| [Availability zone evacuation](/guide/features/health-checking-and-resilience/availability-zone-evacuation) | Not implemented (roadmap) | AWS  ARC Zonal Shift | [Open](/guide/features/health-checking-and-resilience/availability-zone-evacuation) |
| [Fault injection](/guide/features/health-checking-and-resilience/fault-injection) | Envoy Gateway / admin-managed | AWS  Fault Injection Service | [Open](/guide/features/health-checking-and-resilience/fault-injection) |

## 10. Authentication and authorization (19 features)

There are two distinct authentication layers: (1) the **Portal's own OIDC session** using Keycloak (authorization code + PKCE, server-side refresh, bearer-token mode), documented in `docs/session-service.md`; and (2) **data-plane authentication at the Gateway**, configured with Envoy Gateway `SecurityPolicy` (OIDC, JWT, API key, Basic Auth, external authorization, CORS/CSRF). In this repository, Tenant self-service is not granted `SecurityPolicy`; Kyverno `edge-disable-unreviewed-extensions` denies `securitypolicies` in Tenant Namespaces. Platform administrators own/qualify Gateway authentication policies.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [OIDC authentication](/guide/features/authentication-and-authorization/oidc-authentication) | Envoy Gateway / admin-managed | ALB  authenticate-oidc | [Open](/guide/features/authentication-and-authorization/oidc-authentication) |
| [Cognito authentication](/guide/features/authentication-and-authorization/cognito-authentication) | Envoy Gateway / admin-managed | ALB  authenticate-cognito | [Open](/guide/features/authentication-and-authorization/cognito-authentication) |
| [JWT validation](/guide/features/authentication-and-authorization/jwt-validation) | Envoy Gateway / admin-managed | ALB  JWT verification | [Open](/guide/features/authentication-and-authorization/jwt-validation) |
| [Issuer validation](/guide/features/authentication-and-authorization/issuer-validation) | Envoy Gateway / admin-managed | ALB  JWT verification | [Open](/guide/features/authentication-and-authorization/issuer-validation) |
| [Audience validation](/guide/features/authentication-and-authorization/audience-validation) | Envoy Gateway / admin-managed | ALB  JWT claims | [Open](/guide/features/authentication-and-authorization/audience-validation) |
| [JWKS retrieval](/guide/features/authentication-and-authorization/jwks-retrieval) | Envoy Gateway / admin-managed | ALB  JWT verification | [Open](/guide/features/authentication-and-authorization/jwks-retrieval) |
| [JWT claim restrictions](/guide/features/authentication-and-authorization/jwt-claim-restrictions) | Envoy Gateway / admin-managed | ALB  JWT verification | [Open](/guide/features/authentication-and-authorization/jwt-claim-restrictions) |
| [JWT claims to headers](/guide/features/authentication-and-authorization/jwt-claims-to-headers) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/authentication-and-authorization/jwt-claims-to-headers) |
| [API key authentication](/guide/features/authentication-and-authorization/api-key-authentication) | Envoy Gateway / admin-managed | AWS  API Gateway | [Open](/guide/features/authentication-and-authorization/api-key-authentication) |
| [Basic authentication](/guide/features/authentication-and-authorization/basic-authentication) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/authentication-and-authorization/basic-authentication) |
| [Header-based authorization](/guide/features/authentication-and-authorization/header-based-authorization) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/authentication-and-authorization/header-based-authorization) |
| [JWT role-based authorization](/guide/features/authentication-and-authorization/jwt-role-based-authorization) | Envoy Gateway / admin-managed | AWS  Verified Permissions / API Gateway | [Open](/guide/features/authentication-and-authorization/jwt-role-based-authorization) |
| [External HTTP authorization](/guide/features/authentication-and-authorization/external-http-authorization) | Envoy Gateway / admin-managed | AWS  Lambda authorizer | [Open](/guide/features/authentication-and-authorization/external-http-authorization) |
| [External gRPC authorization](/guide/features/authentication-and-authorization/external-grpc-authorization) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/authentication-and-authorization/external-grpc-authorization) |
| [Custom session validation](/guide/features/authentication-and-authorization/custom-session-validation) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/authentication-and-authorization/custom-session-validation) |
| [OAuth token introspection](/guide/features/authentication-and-authorization/oauth-token-introspection) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/authentication-and-authorization/oauth-token-introspection) |
| [Optional authentication](/guide/features/authentication-and-authorization/optional-authentication) | Envoy Gateway / admin-managed | ALB  Allow unauthenticated | [Open](/guide/features/authentication-and-authorization/optional-authentication) |
| [Machine-to-machine authentication](/guide/features/authentication-and-authorization/machine-to-machine-authentication) | Envoy Gateway / admin-managed | ALB  JWT/mTLS | [Open](/guide/features/authentication-and-authorization/machine-to-machine-authentication) |
| [Identity-based routing](/guide/features/authentication-and-authorization/identity-based-routing) | Not implemented (roadmap) | Extended | [Open](/guide/features/authentication-and-authorization/identity-based-routing) |

## 11. WAF and application security (26 features)

The target WAF is Coraza/OWASP CRS integrated at the Envoy data plane through platform-owned extensions. The current repository does not deploy Coraza, CrowdSec, GeoIP or an external bot/DDoS provider, and Tenant Namespaces cannot create EnvoyExtensionPolicy/EnvoyPatchPolicy or executable modules. Some built-in Envoy protections are active by default; platform administrators can enable supported SecurityPolicy/ClientTrafficPolicy controls.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Web Application Firewall](/guide/features/waf-and-application-security/web-application-firewall) | Not implemented (roadmap) | AWS  AWS WAF | [Open](/guide/features/waf-and-application-security/web-application-firewall) |
| [Managed security rules](/guide/features/waf-and-application-security/managed-security-rules) | Not implemented (roadmap) | AWS  Managed rule groups | [Open](/guide/features/waf-and-application-security/managed-security-rules) |
| [Custom WAF rules](/guide/features/waf-and-application-security/custom-waf-rules) | Not implemented (roadmap) | AWS  Custom rules | [Open](/guide/features/waf-and-application-security/custom-waf-rules) |
| [SQL injection protection](/guide/features/waf-and-application-security/sql-injection-protection) | Not implemented (roadmap) | AWS  AWS WAF | [Open](/guide/features/waf-and-application-security/sql-injection-protection) |
| [XSS protection](/guide/features/waf-and-application-security/xss-protection) | Not implemented (roadmap) | AWS  AWS WAF | [Open](/guide/features/waf-and-application-security/xss-protection) |
| [Path traversal protection](/guide/features/waf-and-application-security/path-traversal-protection) | Not implemented (roadmap) | AWS  AWS WAF | [Open](/guide/features/waf-and-application-security/path-traversal-protection) |
| [Request body inspection](/guide/features/waf-and-application-security/request-body-inspection) | Not implemented (roadmap) | AWS  AWS WAF | [Open](/guide/features/waf-and-application-security/request-body-inspection) |
| [Response body inspection](/guide/features/waf-and-application-security/response-body-inspection) | Not implemented (roadmap) | Extended | [Open](/guide/features/waf-and-application-security/response-body-inspection) |
| [Detection-only mode](/guide/features/waf-and-application-security/detection-only-mode) | Not implemented (roadmap) | AWS  Count action | [Open](/guide/features/waf-and-application-security/detection-only-mode) |
| [Per-route rule exceptions](/guide/features/waf-and-application-security/per-route-rule-exceptions) | Not implemented (roadmap) | AWS  Rule scope-down | [Open](/guide/features/waf-and-application-security/per-route-rule-exceptions) |
| [IP reputation](/guide/features/waf-and-application-security/ip-reputation) | Not implemented (roadmap) | AWS  Reputation rule groups | [Open](/guide/features/waf-and-application-security/ip-reputation) |
| [IP allowlist/denylist](/guide/features/waf-and-application-security/ip-allowlist-denylist) | Envoy Gateway / admin-managed | ALB  Security groups / rules | [Open](/guide/features/waf-and-application-security/ip-allowlist-denylist) |
| [Country filtering](/guide/features/waf-and-application-security/country-filtering) | Not implemented (roadmap) | AWS  Geographic match | [Open](/guide/features/waf-and-application-security/country-filtering) |
| [Bot management](/guide/features/waf-and-application-security/bot-management) | Not implemented (roadmap) | AWS  Bot Control | [Open](/guide/features/waf-and-application-security/bot-management) |
| [CAPTCHA/challenge](/guide/features/waf-and-application-security/captcha-challenge) | Not implemented (roadmap) | AWS  AWS WAF challenge | [Open](/guide/features/waf-and-application-security/captcha-challenge) |
| [DDoS mitigation](/guide/features/waf-and-application-security/ddos-mitigation) | Not implemented (roadmap) | AWS  Shield | [Open](/guide/features/waf-and-application-security/ddos-mitigation) |
| [HTTP desync protection](/guide/features/waf-and-application-security/http-desync-protection) | Available | ALB  Desync mitigation | [Open](/guide/features/waf-and-application-security/http-desync-protection) |
| [Request header validation](/guide/features/waf-and-application-security/request-header-validation) | Limited / constrained | ALB  Invalid header filtering | [Open](/guide/features/waf-and-application-security/request-header-validation) |
| [HTTP path normalization](/guide/features/waf-and-application-security/http-path-normalization) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/waf-and-application-security/http-path-normalization) |
| [CORS](/guide/features/waf-and-application-security/cors) | Envoy Gateway / admin-managed | ALB  Static CORS headers | [Open](/guide/features/waf-and-application-security/cors) |
| [CSRF protection](/guide/features/waf-and-application-security/csrf-protection) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/waf-and-application-security/csrf-protection) |
| [Security response headers](/guide/features/waf-and-application-security/security-response-headers) | Envoy Gateway / admin-managed | ALB  Header modification | [Open](/guide/features/waf-and-application-security/security-response-headers) |
| [Content Security Policy](/guide/features/waf-and-application-security/content-security-policy) | Envoy Gateway / admin-managed | ALB  CSP header | [Open](/guide/features/waf-and-application-security/content-security-policy) |
| [HSTS](/guide/features/waf-and-application-security/hsts) | Envoy Gateway / admin-managed | ALB  HSTS header | [Open](/guide/features/waf-and-application-security/hsts) |
| [Sensitive data redaction](/guide/features/waf-and-application-security/sensitive-data-redaction) | Not implemented (roadmap) | Extended | [Open](/guide/features/waf-and-application-security/sensitive-data-redaction) |
| [API schema validation](/guide/features/waf-and-application-security/api-schema-validation) | Not implemented (roadmap) | AWS  API Gateway | [Open](/guide/features/waf-and-application-security/api-schema-validation) |

## 12. Rate limiting and traffic protection (19 features)

Envoy Gateway supports local and global rate limits, bandwidth limits and request buffering through `BackendTrafficPolicy` and a distributed rate-limit service (Redis). This repository does not deploy a Redis/global rate-limit service, and `BackendTrafficPolicy` is currently denied in Tenant Namespaces by Kyverno; platform administrators own/qualify these policies.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Requests per second limit](/guide/features/rate-limiting-and-traffic-protection/requests-per-second-limit) | Envoy Gateway / admin-managed | AWS  API Gateway throttling | [Open](/guide/features/rate-limiting-and-traffic-protection/requests-per-second-limit) |
| [Per-IP rate limit](/guide/features/rate-limiting-and-traffic-protection/per-ip-rate-limit) | Not implemented (roadmap) | AWS  WAF rate rules | [Open](/guide/features/rate-limiting-and-traffic-protection/per-ip-rate-limit) |
| [Per-domain rate limit](/guide/features/rate-limiting-and-traffic-protection/per-domain-rate-limit) | Not implemented (roadmap) | AWS  WAF rules | [Open](/guide/features/rate-limiting-and-traffic-protection/per-domain-rate-limit) |
| [Per-route rate limit](/guide/features/rate-limiting-and-traffic-protection/per-route-rate-limit) | Not implemented (roadmap) | AWS  API Gateway | [Open](/guide/features/rate-limiting-and-traffic-protection/per-route-rate-limit) |
| [Per-user rate limit](/guide/features/rate-limiting-and-traffic-protection/per-user-rate-limit) | Not implemented (roadmap) | AWS  API Gateway usage plans | [Open](/guide/features/rate-limiting-and-traffic-protection/per-user-rate-limit) |
| [Per-API-key rate limit](/guide/features/rate-limiting-and-traffic-protection/per-api-key-rate-limit) | Not implemented (roadmap) | AWS  API Gateway | [Open](/guide/features/rate-limiting-and-traffic-protection/per-api-key-rate-limit) |
| [Per-tenant rate limit](/guide/features/rate-limiting-and-traffic-protection/per-tenant-rate-limit) | Not implemented (roadmap) | Extended | [Open](/guide/features/rate-limiting-and-traffic-protection/per-tenant-rate-limit) |
| [Local rate limiting](/guide/features/rate-limiting-and-traffic-protection/local-rate-limiting) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/rate-limiting-and-traffic-protection/local-rate-limiting) |
| [Distributed rate limiting](/guide/features/rate-limiting-and-traffic-protection/distributed-rate-limiting) | Not implemented (roadmap) | AWS  Managed throttling | [Open](/guide/features/rate-limiting-and-traffic-protection/distributed-rate-limiting) |
| [Burst limits](/guide/features/rate-limiting-and-traffic-protection/burst-limits) | Envoy Gateway / admin-managed | AWS  API Gateway | [Open](/guide/features/rate-limiting-and-traffic-protection/burst-limits) |
| [Daily/monthly request quotas](/guide/features/rate-limiting-and-traffic-protection/daily-monthly-request-quotas) | Not implemented (roadmap) | AWS  API Gateway usage plans | [Open](/guide/features/rate-limiting-and-traffic-protection/daily-monthly-request-quotas) |
| [Dynamic customer quotas](/guide/features/rate-limiting-and-traffic-protection/dynamic-customer-quotas) | Not implemented (roadmap) | Extended | [Open](/guide/features/rate-limiting-and-traffic-protection/dynamic-customer-quotas) |
| [Upload bandwidth throttling](/guide/features/rate-limiting-and-traffic-protection/upload-bandwidth-throttling) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/rate-limiting-and-traffic-protection/upload-bandwidth-throttling) |
| [Download bandwidth throttling](/guide/features/rate-limiting-and-traffic-protection/download-bandwidth-throttling) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/rate-limiting-and-traffic-protection/download-bandwidth-throttling) |
| [Maximum concurrent connections](/guide/features/rate-limiting-and-traffic-protection/maximum-concurrent-connections) | Not implemented (roadmap) | Extended | [Open](/guide/features/rate-limiting-and-traffic-protection/maximum-concurrent-connections) |
| [Maximum request body size](/guide/features/rate-limiting-and-traffic-protection/maximum-request-body-size) | Envoy Gateway / admin-managed | AWS  API Gateway limits | [Open](/guide/features/rate-limiting-and-traffic-protection/maximum-request-body-size) |
| [Maximum request header size](/guide/features/rate-limiting-and-traffic-protection/maximum-request-header-size) | Envoy Gateway / admin-managed | ALB  Header limits | [Open](/guide/features/rate-limiting-and-traffic-protection/maximum-request-header-size) |
| [Custom rate-limit response](/guide/features/rate-limiting-and-traffic-protection/custom-rate-limit-response) | Envoy Gateway / admin-managed | AWS  WAF custom response | [Open](/guide/features/rate-limiting-and-traffic-protection/custom-rate-limit-response) |
| [Waiting room](/guide/features/rate-limiting-and-traffic-protection/waiting-room) | Not implemented (roadmap) | Extended | [Open](/guide/features/rate-limiting-and-traffic-protection/waiting-room) |

## 13. Header enrichment and extensibility (18 features)

Envoy Gateway provides header modifiers, credential injection, ext_authz/ ext_proc, Lua/WASM and dynamic modules through HTTPRoute filters and EnvoyExtensionPolicy/EnvoyPolicy resources. The current Tenant policy denies HTTPRoute filters and unreviewed Envoy extension/patch/traffic policies, and team RBAC does not grant them; the platform owns and qualifies these extensions before exposing them to tenants.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Static context headers](/guide/features/header-enrichment-and-extensibility/static-context-headers) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/header-enrichment-and-extensibility/static-context-headers) |
| [Headers from Kubernetes Secrets](/guide/features/header-enrichment-and-extensibility/headers-from-kubernetes-secrets) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/header-enrichment-and-extensibility/headers-from-kubernetes-secrets) |
| [Inject backend API keys](/guide/features/header-enrichment-and-extensibility/inject-backend-api-keys) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/header-enrichment-and-extensibility/inject-backend-api-keys) |
| [Inject backend Basic Auth](/guide/features/header-enrichment-and-extensibility/inject-backend-basic-auth) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/header-enrichment-and-extensibility/inject-backend-basic-auth) |
| [Inject backend bearer token](/guide/features/header-enrichment-and-extensibility/inject-backend-bearer-token) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/header-enrichment-and-extensibility/inject-backend-bearer-token) |
| [External HTTP enrichment](/guide/features/header-enrichment-and-extensibility/external-http-enrichment) | Envoy Gateway / admin-managed | AWS  Custom Lambda integration | [Open](/guide/features/header-enrichment-and-extensibility/external-http-enrichment) |
| [External gRPC enrichment](/guide/features/header-enrichment-and-extensibility/external-grpc-enrichment) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/header-enrichment-and-extensibility/external-grpc-enrichment) |
| [JSON-to-header mapping](/guide/features/header-enrichment-and-extensibility/json-to-header-mapping) | Not implemented (roadmap) | Extended | [Open](/guide/features/header-enrichment-and-extensibility/json-to-header-mapping) |
| [Plaintext-to-header mapping](/guide/features/header-enrichment-and-extensibility/plaintext-to-header-mapping) | Not implemented (roadmap) | Extended | [Open](/guide/features/header-enrichment-and-extensibility/plaintext-to-header-mapping) |
| [Multiple parallel enrichment calls](/guide/features/header-enrichment-and-extensibility/multiple-parallel-enrichment-calls) | Not implemented (roadmap) | Extended | [Open](/guide/features/header-enrichment-and-extensibility/multiple-parallel-enrichment-calls) |
| [Customer segment discovery](/guide/features/header-enrichment-and-extensibility/customer-segment-discovery) | Not implemented (roadmap) | Extended | [Open](/guide/features/header-enrichment-and-extensibility/customer-segment-discovery) |
| [GeoIP enrichment](/guide/features/header-enrichment-and-extensibility/geoip-enrichment) | Not implemented (roadmap) | Extended | [Open](/guide/features/header-enrichment-and-extensibility/geoip-enrichment) |
| [Conditional header enrichment](/guide/features/header-enrichment-and-extensibility/conditional-header-enrichment) | Not implemented (roadmap) | Extended | [Open](/guide/features/header-enrichment-and-extensibility/conditional-header-enrichment) |
| [AWS SigV4 signing](/guide/features/header-enrichment-and-extensibility/aws-sigv4-signing) | Not implemented (roadmap) | AWS  API Gateway service integration | [Open](/guide/features/header-enrichment-and-extensibility/aws-sigv4-signing) |
| [OAuth token exchange](/guide/features/header-enrichment-and-extensibility/oauth-token-exchange) | Not implemented (roadmap) | Extended | [Open](/guide/features/header-enrichment-and-extensibility/oauth-token-exchange) |
| [Programmable Lua filters](/guide/features/header-enrichment-and-extensibility/programmable-lua-filters) | Not implemented (roadmap) | Extended | [Open](/guide/features/header-enrichment-and-extensibility/programmable-lua-filters) |
| [Programmable WASM filters](/guide/features/header-enrichment-and-extensibility/programmable-wasm-filters) | Not implemented (roadmap) | Extended | [Open](/guide/features/header-enrichment-and-extensibility/programmable-wasm-filters) |
| [Native custom modules](/guide/features/header-enrichment-and-extensibility/native-custom-modules) | Not implemented (roadmap) | Extended | [Open](/guide/features/header-enrichment-and-extensibility/native-custom-modules) |

## 14. Connection management and performance (16 features)

Envoy Gateway exposes client/backend connection tuning through `ClientTrafficPolicy` and `BackendTrafficPolicy`; HTTPRoute exposes per-request timeouts. Current Tenant policy allows HTTPRoute request timeout (1-60s) and uses Envoy defaults for pooling/streaming, while ClientTrafficPolicy/BackendTrafficPolicy are platform-admin managed and currently denied in Tenant Namespaces by Kyverno.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Client idle timeout](/guide/features/connection-management-and-performance/client-idle-timeout) | Envoy Gateway / admin-managed | ALB  Idle timeout | [Open](/guide/features/connection-management-and-performance/client-idle-timeout) |
| [Client keep-alive duration](/guide/features/connection-management-and-performance/client-keep-alive-duration) | Envoy Gateway / admin-managed | ALB  Client keepalive | [Open](/guide/features/connection-management-and-performance/client-keep-alive-duration) |
| [Backend connection timeout](/guide/features/connection-management-and-performance/backend-connection-timeout) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/connection-management-and-performance/backend-connection-timeout) |
| [Per-request timeout](/guide/features/connection-management-and-performance/per-request-timeout) | Available | AWS  API Gateway timeout | [Open](/guide/features/connection-management-and-performance/per-request-timeout) |
| [Backend request timeout](/guide/features/connection-management-and-performance/backend-request-timeout) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/connection-management-and-performance/backend-request-timeout) |
| [TCP keep-alive tuning](/guide/features/connection-management-and-performance/tcp-keep-alive-tuning) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/connection-management-and-performance/tcp-keep-alive-tuning) |
| [Connection pooling](/guide/features/connection-management-and-performance/connection-pooling) | Available | ALB  Managed connections | [Open](/guide/features/connection-management-and-performance/connection-pooling) |
| [Upstream HTTP/2 multiplexing](/guide/features/connection-management-and-performance/upstream-http-2-multiplexing) | Limited / constrained | ALB  HTTP/2 targets | [Open](/guide/features/connection-management-and-performance/upstream-http-2-multiplexing) |
| [Maximum connection lifetime](/guide/features/connection-management-and-performance/maximum-connection-lifetime) | Envoy Gateway / admin-managed | ALB  Client keepalive, partial | [Open](/guide/features/connection-management-and-performance/maximum-connection-lifetime) |
| [Maximum requests per connection](/guide/features/connection-management-and-performance/maximum-requests-per-connection) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/connection-management-and-performance/maximum-requests-per-connection) |
| [HTTP/2 stream limits](/guide/features/connection-management-and-performance/http-2-stream-limits) | Envoy Gateway / admin-managed | ALB  Fixed quotas | [Open](/guide/features/connection-management-and-performance/http-2-stream-limits) |
| [Request streaming](/guide/features/connection-management-and-performance/request-streaming) | Available | ALB  HTTP forwarding | [Open](/guide/features/connection-management-and-performance/request-streaming) |
| [Request buffering](/guide/features/connection-management-and-performance/request-buffering) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/connection-management-and-performance/request-buffering) |
| [SSE-specific configuration](/guide/features/connection-management-and-performance/sse-specific-configuration) | Limited / constrained | ALB  Streaming / idle timeout | [Open](/guide/features/connection-management-and-performance/sse-specific-configuration) |
| [Adaptive concurrency](/guide/features/connection-management-and-performance/adaptive-concurrency) | Envoy Gateway / admin-managed | ALB  Target Optimizer, partial | [Open](/guide/features/connection-management-and-performance/adaptive-concurrency) |
| [Connection overload protection](/guide/features/connection-management-and-performance/connection-overload-protection) | Envoy Gateway / admin-managed | ALB  Managed capacity | [Open](/guide/features/connection-management-and-performance/connection-overload-protection) |

## 15. Global server load balancing (GSLB) (12 features)

Global server load balancing (multi-region DNS/anycast/failover) is a target platform architecture capability. The current repository implements one regional cluster with API/HTTPRoute/Gateway behavior; there is no GSLB controller, global probe service or multi-cluster DNS orchestration yet.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Multi-region load balancing](/guide/features/global-server-load-balancing/multi-region-load-balancing) | Not implemented (roadmap) | AWS  Global Accelerator | [Open](/guide/features/global-server-load-balancing/multi-region-load-balancing) |
| [Active-active regions](/guide/features/global-server-load-balancing/active-active-regions) | Not implemented (roadmap) | AWS  Route 53 / Global Accelerator | [Open](/guide/features/global-server-load-balancing/active-active-regions) |
| [Active-passive regions](/guide/features/global-server-load-balancing/active-passive-regions) | Not implemented (roadmap) | AWS  Route 53 failover | [Open](/guide/features/global-server-load-balancing/active-passive-regions) |
| [Geographic routing](/guide/features/global-server-load-balancing/geographic-routing) | Not implemented (roadmap) | AWS  Route 53 geolocation | [Open](/guide/features/global-server-load-balancing/geographic-routing) |
| [Latency-based routing](/guide/features/global-server-load-balancing/latency-based-routing) | Not implemented (roadmap) | AWS  Route 53 latency | [Open](/guide/features/global-server-load-balancing/latency-based-routing) |
| [Weighted DNS routing](/guide/features/global-server-load-balancing/weighted-dns-routing) | Not implemented (roadmap) | AWS  Route 53 weighted | [Open](/guide/features/global-server-load-balancing/weighted-dns-routing) |
| [Regional health checks](/guide/features/global-server-load-balancing/regional-health-checks) | Not implemented (roadmap) | AWS  Route 53 health checks | [Open](/guide/features/global-server-load-balancing/regional-health-checks) |
| [Regional failover](/guide/features/global-server-load-balancing/regional-failover) | Not implemented (roadmap) | AWS  Route 53 / Global Accelerator | [Open](/guide/features/global-server-load-balancing/regional-failover) |
| [Regional traffic evacuation](/guide/features/global-server-load-balancing/regional-traffic-evacuation) | Not implemented (roadmap) | AWS  ARC | [Open](/guide/features/global-server-load-balancing/regional-traffic-evacuation) |
| [Multi-cloud load balancing](/guide/features/global-server-load-balancing/multi-cloud-load-balancing) | Not implemented (roadmap) | Extended | [Open](/guide/features/global-server-load-balancing/multi-cloud-load-balancing) |
| [Disaster recovery policies](/guide/features/global-server-load-balancing/disaster-recovery-policies) | Not implemented (roadmap) | AWS  ARC | [Open](/guide/features/global-server-load-balancing/disaster-recovery-policies) |
| [Regional capacity weighting](/guide/features/global-server-load-balancing/regional-capacity-weighting) | Not implemented (roadmap) | AWS  Traffic dials | [Open](/guide/features/global-server-load-balancing/regional-capacity-weighting) |

## 16. Observability (26 features)

Envoy Gateway and the platform controller expose Prometheus metrics and can emit access/TLS/trace telemetry when the platform configures the telemetry pipeline. The repository includes optional Prometheus rules (`observability/paris/`) for certificate expiry and controller availability; the full Prometheus/Loki/Tempo/Grafana stack is a platform integration, not deployed by the sandbox by default. The Portal Events tab surfaces Kubernetes controller events.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Request count](/guide/features/observability/request-count) | Envoy Gateway / admin-managed | ALB  RequestCount | [Open](/guide/features/observability/request-count) |
| [HTTP status distribution](/guide/features/observability/http-status-distribution) | Envoy Gateway / admin-managed | ALB  HTTPCode metrics | [Open](/guide/features/observability/http-status-distribution) |
| [Gateway-generated error metrics](/guide/features/observability/gateway-generated-error-metrics) | Envoy Gateway / admin-managed | ALB  HTTPCode_ELB | [Open](/guide/features/observability/gateway-generated-error-metrics) |
| [Backend-generated error metrics](/guide/features/observability/backend-generated-error-metrics) | Envoy Gateway / admin-managed | ALB  HTTPCode_Target | [Open](/guide/features/observability/backend-generated-error-metrics) |
| [Backend response time](/guide/features/observability/backend-response-time) | Envoy Gateway / admin-managed | ALB  TargetResponseTime | [Open](/guide/features/observability/backend-response-time) |
| [Latency percentiles](/guide/features/observability/latency-percentiles) | Envoy Gateway / admin-managed | ALB  CloudWatch percentiles | [Open](/guide/features/observability/latency-percentiles) |
| [Active connections](/guide/features/observability/active-connections) | Envoy Gateway / admin-managed | ALB  ActiveConnectionCount | [Open](/guide/features/observability/active-connections) |
| [New connections](/guide/features/observability/new-connections) | Envoy Gateway / admin-managed | ALB  NewConnectionCount | [Open](/guide/features/observability/new-connections) |
| [Bytes transferred](/guide/features/observability/bytes-transferred) | Envoy Gateway / admin-managed | ALB  ProcessedBytes | [Open](/guide/features/observability/bytes-transferred) |
| [Healthy/unhealthy targets](/guide/features/observability/healthy-unhealthy-targets) | Limited / constrained | ALB  HostCount metrics | [Open](/guide/features/observability/healthy-unhealthy-targets) |
| [Access logs](/guide/features/observability/access-logs) | Envoy Gateway / admin-managed | ALB  S3 access logs | [Open](/guide/features/observability/access-logs) |
| [TLS connection logs](/guide/features/observability/tls-connection-logs) | Envoy Gateway / admin-managed | ALB  Connection logs | [Open](/guide/features/observability/tls-connection-logs) |
| [Health check logs](/guide/features/observability/health-check-logs) | Envoy Gateway / admin-managed | ALB  Health check logs | [Open](/guide/features/observability/health-check-logs) |
| [Request trace ID](/guide/features/observability/request-trace-id) | Envoy Gateway / admin-managed | ALB  X-Amzn-Trace-Id | [Open](/guide/features/observability/request-trace-id) |
| [Distributed tracing](/guide/features/observability/distributed-tracing) | Envoy Gateway / admin-managed | AWS  X-Ray | [Open](/guide/features/observability/distributed-tracing) |
| [Per-route metrics](/guide/features/observability/per-route-metrics) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/observability/per-route-metrics) |
| [Per-tenant metrics](/guide/features/observability/per-tenant-metrics) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/observability/per-tenant-metrics) |
| [Per-security-policy metrics](/guide/features/observability/per-security-policy-metrics) | Not implemented (roadmap) | Extended | [Open](/guide/features/observability/per-security-policy-metrics) |
| [Enrichment service latency](/guide/features/observability/enrichment-service-latency) | Not implemented (roadmap) | Extended | [Open](/guide/features/observability/enrichment-service-latency) |
| [WAF rule statistics](/guide/features/observability/waf-rule-statistics) | Not implemented (roadmap) | AWS  WAF metrics | [Open](/guide/features/observability/waf-rule-statistics) |
| [Real-time request inspection](/guide/features/observability/real-time-request-inspection) | Not implemented (roadmap) | Extended | [Open](/guide/features/observability/real-time-request-inspection) |
| [Service dependency topology](/guide/features/observability/service-dependency-topology) | Not implemented (roadmap) | AWS  CloudWatch ServiceLens | [Open](/guide/features/observability/service-dependency-topology) |
| [SLO and error budgets](/guide/features/observability/slo-and-error-budgets) | Not implemented (roadmap) | AWS  Application Signals | [Open](/guide/features/observability/slo-and-error-budgets) |
| [Burn-rate alerting](/guide/features/observability/burn-rate-alerting) | Not implemented (roadmap) | Extended | [Open](/guide/features/observability/burn-rate-alerting) |
| [Synthetic availability checks](/guide/features/observability/synthetic-availability-checks) | Not implemented (roadmap) | AWS  CloudWatch Synthetics | [Open](/guide/features/observability/synthetic-availability-checks) |
| [Custom dashboards](/guide/features/observability/custom-dashboards) | Limited / constrained | AWS  CloudWatch | [Open](/guide/features/observability/custom-dashboards) |

## 17. Multi-tenancy and governance (20 features)

Capsule Tenants, Kubernetes Namespaces, Keycloak/OIDC, Kubernetes RBAC, Gateway API ListenerSets and Kyverno admission implement multi-tenant isolation. Tenant annotations control entitlements/zones; the Namespace initializer creates protected metadata, quotas, default-deny policy and CA copies. Platform-only controls remain read-only/GitOps-administered.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Project creation](/guide/features/multi-tenancy-and-governance/project-creation) | Available | AWS  AWS accounts | [Open](/guide/features/multi-tenancy-and-governance/project-creation) |
| [Project namespace](/guide/features/multi-tenancy-and-governance/project-namespace) | Available | AWS  Account/resource boundary | [Open](/guide/features/multi-tenancy-and-governance/project-namespace) |
| [User and team management](/guide/features/multi-tenancy-and-governance/user-and-team-management) | Available | AWS  IAM / Identity Center | [Open](/guide/features/multi-tenancy-and-governance/user-and-team-management) |
| [Role-based access](/guide/features/multi-tenancy-and-governance/role-based-access) | Available | AWS  IAM | [Open](/guide/features/multi-tenancy-and-governance/role-based-access) |
| [Shared listener attachment](/guide/features/multi-tenancy-and-governance/shared-listener-attachment) | Available | Extended | [Open](/guide/features/multi-tenancy-and-governance/shared-listener-attachment) |
| [Cross-namespace references](/guide/features/multi-tenancy-and-governance/cross-namespace-references) | Envoy Gateway / admin-managed | Extended | [Open](/guide/features/multi-tenancy-and-governance/cross-namespace-references) |
| [Domain quotas](/guide/features/multi-tenancy-and-governance/domain-quotas) | Limited / constrained | AWS  Service Quotas | [Open](/guide/features/multi-tenancy-and-governance/domain-quotas) |
| [Listener quotas](/guide/features/multi-tenancy-and-governance/listener-quotas) | Available | AWS  Service Quotas | [Open](/guide/features/multi-tenancy-and-governance/listener-quotas) |
| [Route quotas](/guide/features/multi-tenancy-and-governance/route-quotas) | Available | AWS  Service Quotas | [Open](/guide/features/multi-tenancy-and-governance/route-quotas) |
| [Backend quotas](/guide/features/multi-tenancy-and-governance/backend-quotas) | Available | AWS  Service Quotas | [Open](/guide/features/multi-tenancy-and-governance/backend-quotas) |
| [Tenant-specific traffic quotas](/guide/features/multi-tenancy-and-governance/tenant-specific-traffic-quotas) | Not implemented (roadmap) | Extended | [Open](/guide/features/multi-tenancy-and-governance/tenant-specific-traffic-quotas) |
| [Secret isolation](/guide/features/multi-tenancy-and-governance/secret-isolation) | Available | AWS  IAM / Secrets Manager | [Open](/guide/features/multi-tenancy-and-governance/secret-isolation) |
| [Network isolation](/guide/features/multi-tenancy-and-governance/network-isolation) | Available | AWS  VPC / security groups | [Open](/guide/features/multi-tenancy-and-governance/network-isolation) |
| [Backend destination allowlists](/guide/features/multi-tenancy-and-governance/backend-destination-allowlists) | Available | AWS  Security groups | [Open](/guide/features/multi-tenancy-and-governance/backend-destination-allowlists) |
| [Mandatory security policies](/guide/features/multi-tenancy-and-governance/mandatory-security-policies) | Available | AWS  Firewall Manager | [Open](/guide/features/multi-tenancy-and-governance/mandatory-security-policies) |
| [Policy exceptions](/guide/features/multi-tenancy-and-governance/policy-exceptions) | Limited / constrained | AWS  Governance exceptions | [Open](/guide/features/multi-tenancy-and-governance/policy-exceptions) |
| [Resource configuration audit](/guide/features/multi-tenancy-and-governance/resource-configuration-audit) | Envoy Gateway / admin-managed | AWS  CloudTrail / Config | [Open](/guide/features/multi-tenancy-and-governance/resource-configuration-audit) |
| [Compliance reports](/guide/features/multi-tenancy-and-governance/compliance-reports) | Limited / constrained | AWS  Security Hub / Config | [Open](/guide/features/multi-tenancy-and-governance/compliance-reports) |
| [Policy templates](/guide/features/multi-tenancy-and-governance/policy-templates) | Limited / constrained | AWS  CloudFormation | [Open](/guide/features/multi-tenancy-and-governance/policy-templates) |
| [Security configuration locking](/guide/features/multi-tenancy-and-governance/security-configuration-locking) | Available | AWS  IAM / SCP | [Open](/guide/features/multi-tenancy-and-governance/security-configuration-locking) |

## 18. Developer experience and service management (19 features)

The repository ships a self-service Next.js Portal/Admin console, a Go Portal API, Kubernetes-native Gateway API and Kyverno admission validation, Argo CD manifests and a task-oriented `/guide`. A dedicated platform CLI, OpenAPI document, automated connectivity probe and multi-stage onboarding wizard are roadmap items; teams use the Portal, kubectl, curl and GitOps today.

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Self-service web console](/guide/features/developer-experience-and-service-management/self-service-web-console) | Available | AWS Console | [Open](/guide/features/developer-experience-and-service-management/self-service-web-console) |
| [REST API](/guide/features/developer-experience-and-service-management/rest-api) | Available | ELB API | [Open](/guide/features/developer-experience-and-service-management/rest-api) |
| [CLI](/guide/features/developer-experience-and-service-management/cli) | Limited / constrained | AWS CLI | [Open](/guide/features/developer-experience-and-service-management/cli) |
| [Kubernetes API](/guide/features/developer-experience-and-service-management/kubernetes-api) | Available | AWS Load Balancer Controller | [Open](/guide/features/developer-experience-and-service-management/kubernetes-api) |
| [Infrastructure as Code](/guide/features/developer-experience-and-service-management/infrastructure-as-code) | Limited / constrained | CloudFormation / Terraform | [Open](/guide/features/developer-experience-and-service-management/infrastructure-as-code) |
| [GitOps](/guide/features/developer-experience-and-service-management/gitops) | Limited / constrained | External AWS integration | [Open](/guide/features/developer-experience-and-service-management/gitops) |
| [Configuration dry-run](/guide/features/developer-experience-and-service-management/configuration-dry-run) | Limited / constrained | CloudFormation change sets, partial | [Open](/guide/features/developer-experience-and-service-management/configuration-dry-run) |
| [Configuration diff](/guide/features/developer-experience-and-service-management/configuration-diff) | Limited / constrained | AWS Config / change sets | [Open](/guide/features/developer-experience-and-service-management/configuration-diff) |
| [Configuration history](/guide/features/developer-experience-and-service-management/configuration-history) | Limited / constrained | CloudTrail / AWS Config | [Open](/guide/features/developer-experience-and-service-management/configuration-history) |
| [Rollback](/guide/features/developer-experience-and-service-management/rollback) | Limited / constrained | IaC deployment workflow | [Open](/guide/features/developer-experience-and-service-management/rollback) |
| [Application onboarding wizard](/guide/features/developer-experience-and-service-management/application-onboarding-wizard) | Limited / constrained | ALB console wizard | [Open](/guide/features/developer-experience-and-service-management/application-onboarding-wizard) |
| [Backend connectivity testing](/guide/features/developer-experience-and-service-management/backend-connectivity-testing) | Not implemented (roadmap) | Reachability Analyzer, partial | [Open](/guide/features/developer-experience-and-service-management/backend-connectivity-testing) |
| [Route conflict detection](/guide/features/developer-experience-and-service-management/route-conflict-detection) | Available | ALB rule validation | [Open](/guide/features/developer-experience-and-service-management/route-conflict-detection) |
| [Certificate diagnostics](/guide/features/developer-experience-and-service-management/certificate-diagnostics) | Available | ACM | [Open](/guide/features/developer-experience-and-service-management/certificate-diagnostics) |
| [Live backend health](/guide/features/developer-experience-and-service-management/live-backend-health) | Limited / constrained | Target group console | [Open](/guide/features/developer-experience-and-service-management/live-backend-health) |
| [Change approval workflow](/guide/features/developer-experience-and-service-management/change-approval-workflow) | Limited / constrained | AWS deployment tooling | [Open](/guide/features/developer-experience-and-service-management/change-approval-workflow) |
| [Environment promotion](/guide/features/developer-experience-and-service-management/environment-promotion) | Limited / constrained | CI/CD | [Open](/guide/features/developer-experience-and-service-management/environment-promotion) |
| [Maintenance schedules](/guide/features/developer-experience-and-service-management/maintenance-schedules) | Not implemented (roadmap) | Custom AWS workflows | [Open](/guide/features/developer-experience-and-service-management/maintenance-schedules) |
| [API documentation](/guide/features/developer-experience-and-service-management/api-documentation) | Limited / constrained | AWS API documentation | [Open](/guide/features/developer-experience-and-service-management/api-documentation) |

## 19. Metering, billing and capacity management (13 features)

The repository does not implement billing, chargeback or a metering controller. Envoy and Kubernetes metrics can be wired into Prometheus/OpenCost for usage analysis, but project-level allocation, chargeback/showback, budget alerts and security inspection usage require a platform metering pipeline (roadmap).

| Feature | Status | AWS / ALB equivalent | Page |
|---|---|---|---|
| [Load balancer running hours](/guide/features/metering-billing-and-capacity/load-balancer-running-hours) | Limited / constrained | ALB hourly charge | [Open](/guide/features/metering-billing-and-capacity/load-balancer-running-hours) |
| [New connections per second](/guide/features/metering-billing-and-capacity/new-connections-per-second) | Limited / constrained | LCU dimension | [Open](/guide/features/metering-billing-and-capacity/new-connections-per-second) |
| [Active connections](/guide/features/metering-billing-and-capacity/active-connections) | Limited / constrained | LCU dimension | [Open](/guide/features/metering-billing-and-capacity/active-connections) |
| [Processed bytes](/guide/features/metering-billing-and-capacity/processed-bytes) | Limited / constrained | LCU dimension | [Open](/guide/features/metering-billing-and-capacity/processed-bytes) |
| [Rule evaluations](/guide/features/metering-billing-and-capacity/rule-evaluations) | Not implemented (roadmap) | LCU dimension | [Open](/guide/features/metering-billing-and-capacity/rule-evaluations) |
| [Request count per project](/guide/features/metering-billing-and-capacity/request-count-per-project) | Limited / constrained | Usage metering | [Open](/guide/features/metering-billing-and-capacity/request-count-per-project) |
| [Egress traffic per project](/guide/features/metering-billing-and-capacity/egress-traffic-per-project) | Limited / constrained | Data transfer metering | [Open](/guide/features/metering-billing-and-capacity/egress-traffic-per-project) |
| [CPU and memory consumption](/guide/features/metering-billing-and-capacity/cpu-and-memory-consumption) | Limited / constrained | Managed service capacity | [Open](/guide/features/metering-billing-and-capacity/cpu-and-memory-consumption) |
| [Reserved capacity](/guide/features/metering-billing-and-capacity/reserved-capacity) | Limited / constrained | LCU reservation | [Open](/guide/features/metering-billing-and-capacity/reserved-capacity) |
| [Security inspection usage](/guide/features/metering-billing-and-capacity/security-inspection-usage) | Not implemented (roadmap) | AWS WAF pricing | [Open](/guide/features/metering-billing-and-capacity/security-inspection-usage) |
| [Cost allocation](/guide/features/metering-billing-and-capacity/cost-allocation) | Not implemented (roadmap) | AWS Cost Explorer | [Open](/guide/features/metering-billing-and-capacity/cost-allocation) |
| [Project chargeback/showback](/guide/features/metering-billing-and-capacity/project-chargeback-showback) | Not implemented (roadmap) | AWS Billing | [Open](/guide/features/metering-billing-and-capacity/project-chargeback-showback) |
| [Usage alerts](/guide/features/metering-billing-and-capacity/usage-alerts) | Not implemented (roadmap) | AWS Budgets | [Open](/guide/features/metering-billing-and-capacity/usage-alerts) |
