Envoy-as-a-Service — Feature catalogue
I would design your platform as a cloud-agnostic alternative to AWS Elastic Load Balancing, primarily targeting ALB functionality while also supporting NLB, API Gateway and AWS WAF capabilities.

Based on your architecture:
- Multi-tenant Kubernetes clusters managed with Capsule.
- One project associated with a namespace.
- Shared or dedicated Envoy data planes.
- Gateway API and ListenerSet for tenant configuration.
- Application backends exclusively outside the platform cluster.
- Kyverno for governance.
- No caching functionality.
The following catalogue distinguishes:
- ALB
   Native AWS ALB equivalent.
- AWS
   Available through another AWS service or integration.
- Extended
   Beyond standard ALB functionality.
1. Load balancer lifecycle
Feature	AWS equivalent	Platform implementation
Create/delete load balancer	ALB  Load Balancer	Gateway
Public load balancer	ALB  Internet-facing	Public GatewayClass
Private load balancer	ALB  Internal	Private GatewayClass
Dedicated load balancer	ALB  Individual ALB	Dedicated Envoy deployment
Shared load balancer	ALB  Shared listeners	Shared Gateway
Multiple availability zones	ALB  Network mapping	Topology spread
Automatic scaling	ALB  Managed scaling	HPA / Karpenter
Capacity reservation	ALB  LCU reservation	Reserved replicas and resources
IPv4	ALB  IPv4	IPv4 Service
IPv6 / dual-stack	ALB  Dual-stack	Dual-stack Service
Static public IP	AWS  NLB / Global Accelerator	NLB / static IPAM
Deletion protection	ALB  Deletion protection	Admission policy
Resource tagging	ALB  AWS tags	Kubernetes labels
Deployment status	ALB  Provisioning status	CRD status conditions
AWS ALB automatically manages capacity, target distribution and availability across configured zones. With Envoy, these infrastructure responsibilities must be implemented by the platform. 

Elastic Load Balancing+1

2. Listener and protocol management
Feature	AWS equivalent	Platform implementation
HTTP listener	ALB  HTTP	Gateway / ListenerSet
HTTPS listener	ALB  HTTPS	Gateway / ListenerSet
Multiple listener ports	ALB  Listeners	ListenerSet
Shared HTTPS port	ALB  SNI	Hostname-based listeners
HTTP/1.1	ALB  HTTP/1.1	Envoy
HTTP/2	ALB  HTTP/2	Envoy
HTTP/3 / QUIC	AWS  CloudFront	ClientTrafficPolicy
gRPC	ALB  gRPC	GRPCRoute
gRPC-Web	Extended	Envoy filter
WebSockets	ALB  WebSocket	HTTPRoute
Server-Sent Events	ALB  HTTP streaming	HTTPRoute
Raw TCP	AWS  NLB	TCPRoute
UDP	AWS  NLB	UDPRoute
TLS passthrough	AWS  NLB	TLSRoute
gRPC-JSON transcoding	Extended	HTTPRouteFilter
Envoy Gateway supports multiple route types and HTTP/3 through QUIC-enabled listeners. 

Envoy Gateway+1

3. Domain and DNS management
Feature	AWS equivalent	Platform implementation
Generated load balancer DNS name	ALB  DNS name	Platform DNS controller
Custom domain	AWS  Route 53	ExternalDNS
Multiple domains	ALB  Host routing	HTTPRoute
Wildcard domains	ALB  Host conditions	Gateway / ListenerSet
Public DNS zones	AWS  Route 53	ExternalDNS
Private DNS zones	AWS  Route 53	ExternalDNS
Automatic DNS registration	AWS  Route 53	ExternalDNS
Domain ownership validation	AWS  ACM validation	Domain controller
DNS delegation per project	AWS  Hosted zones	Tenant zone configuration
Multiple DNS providers	Extended	ExternalDNS providers
TSIG / RFC2136 support	Extended	ExternalDNS
Domain conflict prevention	Extended	Admission controller
For your multi-tenant setup, I would allow projects to register only domains or subdomains assigned to them.
4. TLS and certificate management
Feature	AWS equivalent	Platform implementation
TLS termination	ALB  HTTPS listener	Gateway
Certificate import	AWS  ACM import	Kubernetes Secret
Automatic certificate issuance	AWS  ACM	cert-manager
Automatic renewal	AWS  ACM	cert-manager
Multiple certificates per listener	ALB  SNI certificates	CertificateRefs
Wildcard certificates	AWS  ACM	cert-manager
Private CA certificates	AWS  Private CA	Issuer / ClusterIssuer
TLS version restrictions	ALB  Security policy	ClientTrafficPolicy
Cipher suite configuration	ALB  Security policy	ClientTrafficPolicy
Client mTLS	ALB  Mutual authentication	ClientTrafficPolicy
Client CA trust management	ALB  Trust stores	CA references
Client certificate forwarding	ALB  mTLS headers	XFCC / header transformation
Certificate revocation checks	ALB  CRL support	Envoy TLS configuration
Backend HTTPS	ALB  HTTPS target group	BackendTLSPolicy
Backend certificate validation	Extended	BackendTLSPolicy
Backend mTLS	Extended	Backend client certificates
Custom certificate issuers	Extended	cert-manager webhook
An important advantage for your platform: AWS ALB encrypts HTTPS target connections but does not validate target certificates. Envoy can enforce backend certificate validation, which is especially useful for external and on-premise backends. 

Elastic Load Balancing

5. Routing and traffic matching
Feature	AWS equivalent	Platform implementation
Host-based routing	ALB  Host-header	HTTPRoute
Path-based routing	ALB  Path-pattern	HTTPRoute
Exact path matching	ALB  Path conditions	HTTPRoute
Prefix matching	ALB  Path conditions	HTTPRoute
Regex path matching	ALB  Regex conditions	HTTPRoute
HTTP method matching	ALB  Method condition	HTTPRoute
Header matching	ALB  HTTP-header	HTTPRoute
Query parameter matching	ALB  Query-string	HTTPRoute
Source IP matching	ALB  Source-IP condition	Envoy custom routing
Cookie-based routing	ALB  Header condition	HTTPRoute / cookie filter
gRPC service matching	ALB  gRPC path routing	GRPCRoute
gRPC method matching	ALB  gRPC path routing	GRPCRoute
Combined matching conditions	ALB  Listener rules	HTTPRoute matches
Default backend	ALB  Default action	Catch-all HTTPRoute
Weighted routing	ALB  Weighted target groups	BackendRef weights
Canary routing	ALB  Weighted target groups	HTTPRoute
Blue/green routing	ALB  Weighted target groups	HTTPRoute
Traffic mirroring	Extended	RequestMirror
Metadata-driven routing	Extended	Custom Envoy extension
Dynamic endpoint selection	Extended	Endpoint override
AWS ALB evaluates listener rules using explicit priorities. Gateway API uses its own rule precedence semantics, so an arbitrary ALB-style rule priority system is not a direct one-to-one mapping. 

Elastic Load Balancing+1

6. Request and response manipulation
Feature	AWS equivalent	Platform implementation
HTTP-to-HTTPS redirect	ALB  Redirect	RequestRedirect
Host redirect	ALB  Redirect	RequestRedirect
Path redirect	ALB  Redirect	RequestRedirect
URL rewrite	ALB  URL transform	URLRewrite
Host rewrite	ALB  Host transform	URLRewrite
Regex URL rewrite	ALB  Regex transform	HTTPRouteFilter
Fixed response	ALB  Fixed-response	HTTPRouteFilter
Custom maintenance page	ALB  Fixed-response	HTTPRouteFilter
Arbitrary request header injection	Extended	RequestHeaderModifier
Remove request headers	Extended	RequestHeaderModifier
Dynamic header values	Extended	Envoy format expressions
Response header injection	ALB  Limited header modification	ResponseHeaderModifier
Arbitrary response header removal	Extended	ResponseHeaderModifier
Custom backend error pages	Extended	ResponseOverride
Replace backend response code/body	Extended	ResponseOverride / ext_proc
Response compression	AWS  CloudFront	BackendTrafficPolicy
Request body transformation	AWS  API Gateway	ext_proc / WASM
Response body transformation	AWS  API Gateway	ext_proc / WASM
JSON/XML conversion	Extended	External processor
Modern ALB supports host and URL rewrites, as well as limited TLS-related request header renaming and response header modification. Envoy provides substantially more general transformations. 

Elastic Load Balancing+3

7. Target group and backend management
Since you only support external application backends, I would expose an explicit backend group abstraction.
Feature	AWS equivalent	Platform implementation
Create backend group	ALB  Target group	Backend CRD
Register IP targets	ALB  IP target	Backend endpoints
Remove IP targets	ALB  DeregisterTargets	Backend update
FQDN targets	Extended	Backend FQDN
DNS-based discovery	Extended	Envoy DNS clusters
Multiple backend ports	ALB  Target registration	Backend endpoints
External VM targets	ALB  IP targets	Backend
On-premise targets	ALB  Private IP connectivity	Backend
Multi-cloud targets	Extended	Backend
External Kubernetes services	Extended	FQDN / external IP
Backend protocol selection	ALB  Target protocol	Backend configuration
Backend host override	ALB  Host rewrite	URLRewrite
Backend SNI configuration	Extended	BackendTLSPolicy
Target health visibility	ALB  DescribeTargetHealth	Envoy health metrics
Backend sharing between routes	ALB  Shared target groups	Backend references
Lambda targets	ALB  Lambda target group	Additional integration
Envoy Gateway provides a native Backend resource for FQDN and IP-based external backends. 

Envoy Gateway

8. Load balancing algorithms
Feature	AWS equivalent	Platform implementation
Round robin	ALB  Round robin	BackendTrafficPolicy
Least requests	ALB  Least outstanding requests	BackendTrafficPolicy
Random balancing	ALB  Weighted random, broadly comparable	BackendTrafficPolicy
Weighted backend groups	ALB  Weighted forwarding	HTTPRoute
Weighted individual endpoints	ALB  Automatic Target Weights, partial equivalent	Endpoint weights
Consistent hashing	Extended	BackendTrafficPolicy
Source IP hashing	Extended	Hash policy
Header-based hashing	Extended	Hash policy
Cookie-based session affinity	ALB  Stickiness	Session persistence
Slow start	ALB  Slow start	BackendTrafficPolicy
Cross-zone balancing	ALB  Cross-zone	Locality configuration
Zone-aware routing	Extended	Locality / topology policies
Priority-based failover	Extended	Priority endpoints / controller
Load-aware balancing	Extended	ORCA / custom integration
ALB supports round robin, least outstanding requests, weighted random, anomaly mitigation and slow start. Envoy provides overlapping algorithms but they are not always behaviourally identical. 

Elastic Load Balancing+2

9. Health checking and resilience
Feature	AWS equivalent	Platform implementation
HTTP health checks	ALB  Health checks	BackendTrafficPolicy
HTTPS health checks	ALB  Health checks	BackendTrafficPolicy
gRPC health checks	ALB  gRPC health checks	BackendTrafficPolicy
TCP health checks	AWS  NLB	Envoy health checking
Custom health check path	ALB  Health check path	BackendTrafficPolicy
Custom health check port	ALB  Health check port	BackendTrafficPolicy
Health check interval	ALB  Interval	BackendTrafficPolicy
Healthy/unhealthy thresholds	ALB  Thresholds	BackendTrafficPolicy
Expected response status	ALB  Health matcher	BackendTrafficPolicy
Custom health check headers	Extended	BackendTrafficPolicy
Passive health checks	ALB  ATW, partial equivalent	Outlier detection
Automatic endpoint ejection	ALB  Anomaly mitigation, partial equivalent	Outlier detection
Failure threshold policies	ALB  Target group health settings	Health thresholds
Target draining	ALB  Deregistration delay	Endpoint lifecycle controller
Configurable fail-open/fail-closed	ALB  Fail-open / routing failover	Panic threshold policy
Automatic retries	Extended	HTTPRoute / BackendTrafficPolicy
Retry conditions	Extended	Retry policy
Per-attempt timeout	Extended	Retry policy
Retry backoff	Extended	Retry policy
Circuit breaking	Extended	BackendTrafficPolicy
Pending request limits	Extended	Circuit breaker
Concurrent request protection	ALB  Target Optimizer, partial equivalent	Circuit breaker / adaptive concurrency
Graceful proxy shutdown	ALB  Managed lifecycle	Envoy draining
Availability zone evacuation	AWS  ARC Zonal Shift	Platform controller
Fault injection	AWS  Fault Injection Service	BackendTrafficPolicy
Target Optimizer in ALB can enforce per-target concurrency using an agent. Envoy circuit breakers provide a related protection mechanism, but their counters and enforcement scopes differ. 

Elastic Load Balancing+2

10. Authentication and authorization
Feature	AWS equivalent	Platform implementation
OIDC authentication	ALB  authenticate-oidc	SecurityPolicy
Cognito authentication	ALB  authenticate-cognito	OIDC provider
JWT validation	ALB  JWT verification	SecurityPolicy
Issuer validation	ALB  JWT verification	SecurityPolicy
Audience validation	ALB  JWT claims	SecurityPolicy
JWKS retrieval	ALB  JWT verification	SecurityPolicy
JWT claim restrictions	ALB  JWT verification	SecurityPolicy
JWT claims to headers	Extended	ClaimToHeaders
API key authentication	AWS  API Gateway	SecurityPolicy
Basic authentication	Extended	SecurityPolicy
Header-based authorization	Extended	SecurityPolicy
JWT role-based authorization	AWS  Verified Permissions / API Gateway	SecurityPolicy / OPA
External HTTP authorization	AWS  Lambda authorizer	ext_authz
External gRPC authorization	Extended	ext_authz
Custom session validation	Extended	ext_authz
OAuth token introspection	Extended	External authorization
Optional authentication	ALB  Allow unauthenticated	Route authentication profile
Machine-to-machine authentication	ALB  JWT/mTLS	SecurityPolicy
Identity-based routing	Extended	Custom extension
AWS ALB now supports JWT verification directly alongside OIDC and Cognito authentication. Envoy Gateway additionally exposes API key, basic authentication and external authorization. 

Elastic Load Balancing+1

11. WAF and application security
Feature	AWS equivalent	Platform implementation
Web Application Firewall	AWS  AWS WAF	Coraza
Managed security rules	AWS  Managed rule groups	OWASP CRS
Custom WAF rules	AWS  Custom rules	Coraza SecLang
SQL injection protection	AWS  AWS WAF	Coraza
XSS protection	AWS  AWS WAF	Coraza
Path traversal protection	AWS  AWS WAF	Coraza
Request body inspection	AWS  AWS WAF	Coraza
Response body inspection	Extended	Coraza / ext_proc
Detection-only mode	AWS  Count action	Coraza
Per-route rule exceptions	AWS  Rule scope-down	WAFPolicy
IP reputation	AWS  Reputation rule groups	CrowdSec
IP allowlist/denylist	ALB  Security groups / rules	SecurityPolicy
Country filtering	AWS  Geographic match	GeoIP
Bot management	AWS  Bot Control	External bot protection service
CAPTCHA/challenge	AWS  AWS WAF challenge	External protection service
DDoS mitigation	AWS  Shield	Network/edge provider
HTTP desync protection	ALB  Desync mitigation	Envoy HTTP validation
Request header validation	ALB  Invalid header filtering	ClientTrafficPolicy
HTTP path normalization	Extended	ClientTrafficPolicy
CORS	ALB  Static CORS headers	SecurityPolicy
CSRF protection	Extended	CSRF filter
Security response headers	ALB  Header modification	ResponseHeaderModifier
Content Security Policy	ALB  CSP header	ResponseHeaderModifier
HSTS	ALB  HSTS header	ResponseHeaderModifier
Sensitive data redaction	Extended	ext_proc
API schema validation	AWS  API Gateway	Custom processor
Coraza provides an OWASP-compatible WAF integrated through WASM or native dynamic modules. CrowdSec or an external protection service can complement it, but AWS Shield-level volumetric DDoS protection requires infrastructure beyond Envoy. 

GitHub+2

12. Rate limiting and traffic protection
Feature	AWS equivalent	Platform implementation
Requests per second limit	AWS  API Gateway throttling	BackendTrafficPolicy
Per-IP rate limit	AWS  WAF rate rules	RateLimit
Per-domain rate limit	AWS  WAF rules	RateLimit
Per-route rate limit	AWS  API Gateway	RateLimit
Per-user rate limit	AWS  API Gateway usage plans	Header-based descriptors
Per-API-key rate limit	AWS  API Gateway	RateLimit
Per-tenant rate limit	Extended	Shared rate limit service
Local rate limiting	Extended	Envoy local filter
Distributed rate limiting	AWS  Managed throttling	Redis + rate limit service
Burst limits	AWS  API Gateway	Token bucket
Daily/monthly request quotas	AWS  API Gateway usage plans	Global rate limits / quota service
Dynamic customer quotas	Extended	Metadata / external processor
Upload bandwidth throttling	Extended	BandwidthLimit
Download bandwidth throttling	Extended	BandwidthLimit
Maximum concurrent connections	Extended	Connection limits
Maximum request body size	AWS  API Gateway limits	Buffer limits / processor
Maximum request header size	ALB  Header limits	ClientTrafficPolicy
Custom rate-limit response	AWS  WAF custom response	ResponseOverride
Waiting room	Extended	External admission service
Envoy Gateway supports both local and global rate limiting, as well as request and response bandwidth throttling. 

Envoy Gateway+1

13. Header enrichment and extensibility
This is one of the largest areas where your platform can go beyond AWS ALB.
Feature	AWS equivalent	Platform implementation
Static context headers	Extended	RequestHeaderModifier
Headers from Kubernetes Secrets	Extended	Credential injection
Inject backend API keys	Extended	HTTPRouteFilter
Inject backend Basic Auth	Extended	HTTPRouteFilter
Inject backend bearer token	Extended	HTTPRouteFilter
External HTTP enrichment	AWS  Custom Lambda integration	ext_authz
External gRPC enrichment	Extended	ext_proc
JSON-to-header mapping	Extended	ext_proc
Plaintext-to-header mapping	Extended	ext_proc
Multiple parallel enrichment calls	Extended	Enrichment processor
Customer segment discovery	Extended	Enrichment processor
GeoIP enrichment	Extended	GeoIP extension
Conditional header enrichment	Extended	ext_proc
AWS SigV4 signing	AWS  API Gateway service integration	Envoy signing filter
OAuth token exchange	Extended	External token service
Programmable Lua filters	Extended	Lua
Programmable WASM filters	Extended	WASM
Native custom modules	Extended	Dynamic modules
Envoy Gateway already provides credential injection for API keys, JWTs and other credentials, so you don't necessarily need to implement that feature yourself. 

Envoy Gateway

14. Connection management and performance
Feature	AWS equivalent	Platform implementation
Client idle timeout	ALB  Idle timeout	ClientTrafficPolicy
Client keep-alive duration	ALB  Client keepalive	ClientTrafficPolicy
Backend connection timeout	Extended	BackendTrafficPolicy
Per-request timeout	AWS  API Gateway timeout	HTTPRoute
Backend request timeout	Extended	HTTPRoute / policy
TCP keep-alive tuning	Extended	Traffic policies
Connection pooling	ALB  Managed connections	Envoy
Upstream HTTP/2 multiplexing	ALB  HTTP/2 targets	Backend protocol
Maximum connection lifetime	ALB  Client keepalive, partial	Traffic policies
Maximum requests per connection	Extended	BackendTrafficPolicy
HTTP/2 stream limits	ALB  Fixed quotas	ClientTrafficPolicy
Request streaming	ALB  HTTP forwarding	Envoy
Request buffering	Extended	BackendTrafficPolicy
SSE-specific configuration	ALB  Streaming / idle timeout	Route profile
Adaptive concurrency	ALB  Target Optimizer, partial	Envoy adaptive concurrency filter
Connection overload protection	ALB  Managed capacity	Envoy overload manager
15. Global server load balancing (GSLB)
Feature	AWS equivalent	Platform implementation
Multi-region load balancing	AWS  Global Accelerator	GSLB controller
Active-active regions	AWS  Route 53 / Global Accelerator	DNS / anycast
Active-passive regions	AWS  Route 53 failover	DNS
Geographic routing	AWS  Route 53 geolocation	DNS provider
Latency-based routing	AWS  Route 53 latency	GSLB probes
Weighted DNS routing	AWS  Route 53 weighted	DNS provider
Regional health checks	AWS  Route 53 health checks	Global probe service
Regional failover	AWS  Route 53 / Global Accelerator	GSLB controller
Regional traffic evacuation	AWS  ARC	Platform controller
Multi-cloud load balancing	Extended	Cloud-independent GSLB
Disaster recovery policies	AWS  ARC	Platform controller
Regional capacity weighting	AWS  Traffic dials	GSLB controller
16. Observability
Given your existing Grafana, Prometheus, Loki and Tempo infrastructure, this is another area where your platform can substantially exceed ALB.
Feature	AWS equivalent	Platform implementation
Request count	ALB  RequestCount	Prometheus
HTTP status distribution	ALB  HTTPCode metrics	Prometheus
Gateway-generated error metrics	ALB  HTTPCode_ELB	Envoy metrics
Backend-generated error metrics	ALB  HTTPCode_Target	Envoy metrics
Backend response time	ALB  TargetResponseTime	Histograms
Latency percentiles	ALB  CloudWatch percentiles	Prometheus
Active connections	ALB  ActiveConnectionCount	Envoy metrics
New connections	ALB  NewConnectionCount	Envoy metrics
Bytes transferred	ALB  ProcessedBytes	Envoy metrics
Healthy/unhealthy targets	ALB  HostCount metrics	Envoy metrics
Access logs	ALB  S3 access logs	Loki
TLS connection logs	ALB  Connection logs	Envoy / Loki
Health check logs	ALB  Health check logs	Loki
Request trace ID	ALB  X-Amzn-Trace-Id	W3C Trace Context
Distributed tracing	AWS  X-Ray	OpenTelemetry / Tempo
Per-route metrics	Extended	Route metadata
Per-tenant metrics	Extended	Metadata enrichment
Per-security-policy metrics	Extended	Envoy filter metrics
Enrichment service latency	Extended	OpenTelemetry
WAF rule statistics	AWS  WAF metrics	Coraza metrics/logs
Real-time request inspection	Extended	Live access log stream
Service dependency topology	AWS  CloudWatch ServiceLens	Tempo service graphs
SLO and error budgets	AWS  Application Signals	Sloth / Pyrra
Burn-rate alerting	Extended	Prometheus
Synthetic availability checks	AWS  CloudWatch Synthetics	Blackbox Exporter / k6
Custom dashboards	AWS  CloudWatch	Grafana
AWS provides native ALB metrics, access logs, connection logs, health check logs and request identifiers. Envoy Gateway exposes metrics, logs, traces and Gateway API metadata that you can integrate into your existing stack. 

Elastic Load Balancing+1

17. Multi-tenancy and governance
Feature	AWS equivalent	Platform implementation
Project creation	AWS  AWS accounts	Capsule Tenant
Project namespace	AWS  Account/resource boundary	Kubernetes namespace
User and team management	AWS  IAM / Identity Center	Keycloak
Role-based access	AWS  IAM	Kubernetes RBAC
Shared listener attachment	Extended	ListenerSet
Cross-namespace references	Extended	ReferenceGrant
Domain quotas	AWS  Service Quotas	Kyverno / controller
Listener quotas	AWS  Service Quotas	Kyverno
Route quotas	AWS  Service Quotas	Kyverno
Backend quotas	AWS  Service Quotas	Kyverno
Tenant-specific traffic quotas	Extended	Global rate limiting
Secret isolation	AWS  IAM / Secrets Manager	Namespace Secrets
Network isolation	AWS  VPC / security groups	Cilium / NetworkPolicy
Backend destination allowlists	AWS  Security groups	Admission + egress policy
Mandatory security policies	AWS  Firewall Manager	Policy controller
Policy exceptions	AWS  Governance exceptions	PolicyException
Resource configuration audit	AWS  CloudTrail / Config	Kubernetes audit
Compliance reports	AWS  Security Hub / Config	Kyverno reports
Policy templates	AWS  CloudFormation	Platform profiles
Security configuration locking	AWS  IAM / SCP	RBAC and admission
For security, I would restrict tenants from creating arbitrary EnvoyExtensionPolicy, EnvoyPatchPolicy, or executable modules directly. Instead, expose validated higher-level policies and let the platform controller generate the Envoy configuration.
18. Developer experience and service management
Feature	AWS equivalent	Platform implementation
Self-service web console	AWS Console	Platform portal
REST API	ELB API	Platform API
CLI	AWS CLI	Platform CLI
Kubernetes API	AWS Load Balancer Controller	Gateway API
Infrastructure as Code	CloudFormation / Terraform	Kubernetes / Terraform
GitOps	External AWS integration	FluxCD / ArgoCD
Configuration dry-run	CloudFormation change sets, partial	Admission validation
Configuration diff	AWS Config / change sets	GitOps / controller
Configuration history	CloudTrail / AWS Config	Git + audit logs
Rollback	IaC deployment workflow	GitOps
Application onboarding wizard	ALB console wizard	Platform portal
Backend connectivity testing	Reachability Analyzer, partial	Network probe service
Route conflict detection	ALB rule validation	Admission controller
Certificate diagnostics	ACM	cert-manager status
Live backend health	Target group console	Platform dashboard
Change approval workflow	AWS deployment tooling	GitOps approval
Environment promotion	CI/CD	GitOps
Maintenance schedules	Custom AWS workflows	Platform controller
API documentation	AWS API documentation	OpenAPI
19. Metering, billing and capacity management
AWS ALB charges based on load balancer usage and capacity units. You could expose similar metering internally, even if the platform is not directly billed.
Feature	AWS equivalent	Platform implementation
Load balancer running hours	ALB hourly charge	Gateway uptime
New connections per second	LCU dimension	Envoy metrics
Active connections	LCU dimension	Envoy metrics
Processed bytes	LCU dimension	Envoy metrics
Rule evaluations	LCU dimension	Estimated/instrumented route evaluation
Request count per project	Usage metering	Tenant metrics
Egress traffic per project	Data transfer metering	Envoy metrics
CPU and memory consumption	Managed service capacity	Kubernetes metrics
Reserved capacity	LCU reservation	Dedicated replicas
Security inspection usage	AWS WAF pricing	WAF metrics
Cost allocation	AWS Cost Explorer	OpenCost
Project chargeback/showback	AWS Billing	Platform metering
Usage alerts	AWS Budgets	Prometheus alerts
20. Proposed platform architecture
User interfaces
Web portal


CLI / API


GitOps




Global control plane
Project management


Identity and RBAC


Domain management


Certificate profiles


Global load balancing


Policy management


Usage metering


Configuration validation




Regional control plane
Envoy Gateway


Capsule


Kyverno


ExternalDNS


cert-manager


Platform controller




Regional data plane
Public Envoy fleet
Internet-facing Gateway

Private Envoy fleet
Internal Gateway


Coraza WAF


External authorization


Rate limit service + Redis


Enrichment processor




External application backends
Cloud


On-premise


External K8s




Central observability
OpenTelemetry · Prometheus · Loki · Tempo · Grafana

21. Recommended resource model
I would keep Gateway API as the main application-facing standard rather than inventing custom CRDs for everything.
Resource	Purpose	Owner
Tenant	Project creation and isolation	Platform
GatewayClass	Available load-balancer classes	Platform
Gateway	Actual load-balancer instance	Platform
ListenerSet	Tenant listeners	Tenant
HTTPRoute	HTTP routing	Tenant
GRPCRoute	gRPC routing	Tenant
TCPRoute	TCP routing	Tenant
TLSRoute	TLS passthrough	Tenant
UDPRoute	UDP routing	Tenant
Backend	External backend definition	Tenant, validated
BackendTLSPolicy	Upstream TLS	Tenant
ClientTrafficPolicy	Client connection settings	Platform / restricted tenant
BackendTrafficPolicy	Load balancing and resilience	Tenant, restricted
SecurityPolicy	Authentication and authorization	Generated or restricted
HTTPRouteFilter	Advanced HTTP operations	Restricted tenant
EnvoyExtensionPolicy	Processor and WAF integration	Platform
EnvoyProxy	Data plane infrastructure	Platform
Additional platform-specific CRDs
I would only introduce custom resources where a product-level abstraction is genuinely needed.
Proposed CRD	Purpose
DomainClaim	Domain ownership and delegation
GlobalLoadBalancer	Multi-region traffic management
WAFPolicy	Managed WAF configuration and exceptions
HeaderEnrichmentPolicy	Dynamic HTTP enrichment
SecurityProfile	Mandatory reusable security baseline
CapacityProfile	Shared or dedicated capacity
TrafficQuota	Tenant traffic limits
BackendAccessPolicy	Approved external backend destinations
The controller would reconcile these into native Envoy Gateway and Kubernetes resources.
22. Implementation roadmap
Phase 1 — ALB parity
Core load balancing service- Project and listener management
- DNS and certificates
- External backends
- Routing and weighted forwarding
- Health checks
- TLS / mTLS
- Basic observability


Phase 2 — Security and resilience
ALB + WAF + API Gateway- Coraza WAF
- JWT, OIDC and API keys
- External authorization
- Rate limiting
- Circuit breaking and retries
- Security profiles and governance


Phase 3 — Advanced application delivery
Capabilities beyond ALB- Dynamic header enrichment
- Backend credential injection
- Request and response transformation
- Traffic mirroring
- Advanced traffic protection
- Self-service portal


Phase 4 — Global platform
Multi-region and multi-cloud service- Regional fleets
- GSLB and regional failover
- Capacity reservations
- Tenant cost allocation
- Global availability monitoring



Overall AWS service mapping
AWS product	Your platform equivalent
Application Load Balancer	Envoy Gateway HTTPRoute
Network Load Balancer	Envoy TCPRoute / UDPRoute + infrastructure LB
API Gateway	Envoy authentication, authorization and rate limiting
AWS WAF	Coraza
AWS Shield	External DDoS protection provider
AWS Certificate Manager	cert-manager
AWS Private CA	Private certificate issuer
Route 53	ExternalDNS + DNS provider
Global Accelerator	GSLB / anycast infrastructure
AWS Cognito	Keycloak
IAM	Keycloak + Kubernetes RBAC
AWS Firewall Manager	Kyverno + security policy controller
CloudWatch	Prometheus + Grafana
AWS X-Ray	OpenTelemetry + Tempo
CloudTrail	Kubernetes audit + Loki
AWS Secrets Manager	Vault / External Secrets
AWS Config	Kyverno policy reports
AWS Service Quotas	Platform quota controller
AWS Billing	OpenCost + custom traffic metering
The key design decision is to build a managed application delivery platform, not just a managed Envoy deployment.

Most core traffic features are already available through Envoy Gateway. Your main development effort should therefore focus on the control plane: multi-tenancy, self-service provisioning, safe policy composition, external backend governance, observability and global orchestration.

This catalogue describes the target capabilities rather than claiming all of them are immediately available natively in Envoy Gateway. Several advanced features require extensions, dedicated controllers, infrastructure integrations or version-specific support.