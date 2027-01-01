#!/usr/bin/env python3
"""Generate per-feature documentation pages from alb-featires.md.

Run from the repository root:
    python3 scripts/generate-feature-docs.py

The generated files live under guide/features/:
- catalogue.json: structured index consumed by the Portal /guide/features routes
- README.md: markdown overview / fallback index
- <category-slug>/<feature-slug>.md: one documentation page per catalogue feature

Status classifications reflect what is implemented in this repository today.
Features marked admin-managed exist in Envoy Gateway/Kubernetes but are not
exposed to Tenant self-service (current Kyverno/RBAC policy blocks or requires
platform administration). planned means the capability is a roadmap target not
implemented in this repository.
"""
from __future__ import annotations

import json
import re
import shutil
from collections import OrderedDict
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from feature_doc_examples import example_for

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "alb-featires.md"
OUT = ROOT / "guide" / "features"


def slugify(text: str) -> str:
    text = text.lower().replace("&", " and ")
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-") or "feature"


def parse_catalogue():
    sections: "OrderedDict[int, dict]" = OrderedDict()
    current = None
    for line in SOURCE.read_text().splitlines():
        m = re.match(r"^(\d+)\.\s+(.*)$", line.strip())
        if m:
            number = int(m.group(1))
            if number <= 19:
                current = number
                sections[number] = {"number": number, "title": m.group(2).strip(), "features": []}
            else:
                current = None
            continue
        if current and "\t" in line:
            cols = [c.strip() for c in line.split("\t")]
            if len(cols) >= 3 and cols[0] and cols[0] != "Feature":
                sections[current]["features"].append({
                    "title": cols[0],
                    "aws": cols[1],
                    "implementation": cols[2],
                })
    assert len(sections) == 19, f"expected 19 sections, got {len(sections)}"
    return list(sections.values())


# Category metadata: route slug, explanation of how the platform maps this area,
# and the default example used when a feature has no specific example.
CATEGORIES = {
    1: dict(slug="load-balancer-lifecycle", intro=(
        "A load balancer is represented by a Gateway API `Gateway`. Shared Gateways "
        "(`shared-public`, `shared-private`) live in platform namespaces and use "
        "ListenerSets delegated to Tenant Namespaces; dedicated Gateways live in the "
        "Tenant Namespace and get their own Envoy proxy Deployment/Service through "
        "Envoy Gateway `GatewayNamespace` mode."),
        example="""```yaml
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

Verify with `kubectl get gateway -n retail-prod web -o yaml` or the Portal Gateways tab; status conditions show `Accepted`/`Programmed` and addresses."""),
    2: dict(slug="listener-and-protocol-management", intro=(
        "Listeners are declared on Gateway API `Gateway` (dedicated or shared) or "
        "`ListenerSet` (`shared-public`/`shared-private`). Tenant policy currently "
        "enforces one exact-host HTTPS/443 listener per team ListenerSet/Gateway; "
        "protocol and listener tuning beyond Gateway API requires Envoy Gateway "
        "traffic policies, which are platform-admin managed."),
        example="""```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: ListenerSet
metadata:
  name: portal
  namespace: retail-prod
spec:
  parentRef:
    name: shared-public
    namespace: edge-public-system
  listeners:
    - name: retail-prod-portal
      hostname: portal.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: retail-prod-portal-tls
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute
```"""),
    3: dict(slug="domain-and-dns-management", intro=(
        "The platform does not own or write DNS records. Tenant members supply listener "
        "hostnames inside the Tenant's allowed zones (validated by Kyverno) and point "
        "their own DNS records at the Gateway `status.addresses` reported by the "
        "Portal or kubectl. There is no Domain CRD or platform DNS controller."),
        example="""```bash
# Read the Gateway address reported by Envoy Gateway
kubectl get gateway -n edge-public-system shared-public \\
  -o jsonpath='{.status.addresses}'

# Verify your DNS record points at that address
curl -vk --resolve portal.example.com:443:<gateway-address> https://portal.example.com/
```

Listener hostname:
```yaml
spec:
  listeners:
    - name: retail-prod-portal
      hostname: portal.example.com
      port: 443
      protocol: HTTPS
```"""),
    4: dict(slug="tls-and-certificate-management", intro=(
        "TLS termination uses Gateway API listeners with a local Kubernetes Secret. "
        "Teams own a namespaced cert-manager `Issuer` and `Certificate` (or a manually "
        "created TLS Secret); `ClusterIssuer` references are forbidden for team "
        "Certificates. Envoy Gateway connects to external Backends with TLS validation "
        "using the Backend CRD trust settings."),
        example="""```yaml
apiVersion: cert-manager.io/v1
kind: Issuer
metadata:
  name: portal-issuer
  namespace: retail-prod
spec:
  selfSigned: {}
---
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: portal-tls
  namespace: retail-prod
spec:
  secretName: retail-prod-portal-tls
  dnsNames:
    - portal.example.com
  issuerRef:
    group: cert-manager.io
    kind: Issuer
    name: portal-issuer
```

Check `kubectl get certificate -n retail-prod portal-tls` or the Portal Certificates status."""),
    5: dict(slug="routing-and-traffic-matching", intro=(
        "HTTP routing is expressed with Gateway API `HTTPRoute`. Current Tenant "
        "admission (Kyverno `edge-httproute-rules`) allows one exact hostname and "
        "PathPrefix/Exact matches on paths, request timeouts of 1-60s and 1-4 weighted "
        "local Backend references. Filters, header/query/method matchers and other "
        "route kinds are denied until separately enabled by the platform."),
        example="""```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shared-main
  namespace: retail-prod
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: ListenerSet
      name: portal
      sectionName: retail-prod-portal
  hostnames:
    - portal.example.com
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 90
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin-canary
          weight: 10
```"""),
    6: dict(slug="request-and-response-manipulation", intro=(
        "HTTPRoute filters (`RequestRedirect`, `URLRewrite`, `RequestHeaderModifier`, "
        "`ResponseHeaderModifier`, `RequestMirror`) and Envoy Gateway policies can "
        "perform these transforms. Current Tenant admission explicitly denies HTTPRoute "
        "filters/retries/mirroring and unreviewed Envoy policies, and team RBAC does "
        "not grant those resources; a platform administrator must enable and qualify "
        "them before tenants can use them."),
        example="""```yaml
# Platform-admin example only: current Kyverno edge-httproute-rules denies
# route.filters in Tenant Namespaces until this capability is qualified.
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shared-main
  namespace: retail-prod
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: ListenerSet
      name: portal
      sectionName: retail-prod-portal
  hostnames:
    - portal.example.com
  rules:
    - filters:
        - type: RequestHeaderModifier
          requestHeaderModifier:
            set:
              - name: X-Edge-Route
                value: portal
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
```"""),
    7: dict(slug="target-group-and-backend-management", intro=(
        "A target group is an Envoy Gateway `Backend` resource. Current Kyverno "
        "`edge-backend-origin` requires exactly one static external FQDN endpoint with "
        "port, TLS SNI equal to that FQDN, verification enabled and System or one "
        "approved local CA ConfigMap trust. Raw IP/socket targets, in-cluster Service "
        "references, dynamic resolvers and extra endpoints are denied."),
        example="""```yaml
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata:
  name: portal-origin
  namespace: retail-prod
spec:
  endpoints:
    - fqdn:
        hostname: portal.origin.example.net
        port: 443
  tls:
    sni: portal.origin.example.net
    wellKnownCACertificates: System
```"""),
    8: dict(slug="load-balancing-algorithms", intro=(
        "Envoy Gateway uses an Envoy cluster per Backend/route target. Weighted routing "
        "is available today through HTTPRoute `backendRefs[].weight`; other algorithms "
        "and hash policies require a `BackendTrafficPolicy` (platform-admin managed; "
        "currently denied in Tenant Namespaces by Kyverno `edge-disable-unreviewed-extensions`)."),
        example="""```yaml
# Available today: weighted Backends in an HTTPRoute
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shared-main
  namespace: retail-prod
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: ListenerSet
      name: portal
      sectionName: retail-prod-portal
  hostnames:
    - portal.example.com
  rules:
    - backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 90
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin-canary
          weight: 10
```"""),
    9: dict(slug="health-checking-and-resilience", intro=(
        "Envoy Gateway exposes active/passive health checks, retries, circuit breakers "
        "and timeout controls through `BackendTrafficPolicy`. That policy is currently "
        "not allowed in Tenant Namespaces (Kyverno `edge-disable-unreviewed-extensions`); "
        "a platform administrator must qualify and apply it. Per-route request timeout "
        "1-60s is available today through HTTPRoute `timeouts.request`."),
        example="""```yaml
# Platform-admin target configuration (not enabled for Tenant self-service by
# current Kyverno policy). Requires platform review/qualification.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: checkout-health
  namespace: retail-prod
spec:
  targetRefs:
    - group: gateway.envoyproxy.io
      kind: Backend
      name: checkout-origin
  healthCheck:
    active:
      type: HTTP
      http:
        path: /healthz
        expectedStatuses: [200]
      timeout: 2s
      interval: 5s
      unhealthyThreshold: 3
      healthyThreshold: 2
  retry:
    numRetries: 2
    retryOn:
      triggers: [5xx, connect-failure]
```"""),
    10: dict(slug="authentication-and-authorization", intro=(
        "There are two distinct authentication layers: (1) the **Portal's own OIDC "
        "session** using Keycloak (authorization code + PKCE, server-side refresh, "
        "bearer-token mode), documented in `docs/session-service.md`; and (2) **data-plane "
        "authentication at the Gateway**, configured with Envoy Gateway `SecurityPolicy` "
        "(OIDC, JWT, API key, Basic Auth, external authorization, CORS/CSRF). In this "
        "repository, Tenant self-service is not granted `SecurityPolicy`; Kyverno "
        "`edge-disable-unreviewed-extensions` denies `securitypolicies` in Tenant "
        "Namespaces. Platform administrators own/qualify Gateway authentication policies."),
        example="""```yaml
# Platform-admin managed SecurityPolicy (not a tenant-owned resource today).
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: api-jwt
  namespace: retail-prod
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  jwt:
    providers:
      - name: keycloak
        issuer: https://keycloak.example.com/realms/customers
        audiences: [edge-api]
        remoteJWKS:
          uri: https://keycloak.example.com/realms/customers/protocol/openid-connect/certs
```"""),
    11: dict(slug="waf-and-application-security", intro=(
        "The target WAF is Coraza/OWASP CRS integrated at the Envoy data plane through "
        "platform-owned extensions. The current repository does not deploy Coraza, "
        "CrowdSec, GeoIP or an external bot/DDoS provider, and Tenant Namespaces cannot "
        "create EnvoyExtensionPolicy/EnvoyPatchPolicy or executable modules. Some "
        "built-in Envoy protections are active by default; platform administrators can "
        "enable supported SecurityPolicy/ClientTrafficPolicy controls."),
        example="""```yaml
# Platform-admin target example: SecurityPolicy CORS/CSRF are supported by
# Envoy Gateway but SecurityPolicy is currently denied in Tenant Namespaces.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: portal-cors
  namespace: retail-prod
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  cors:
    allowOrigins:
      - type: Exact
        value: https://portal.example.com
    allowMethods: [GET, POST]
    allowHeaders: [Authorization, Content-Type]
```"""),
    12: dict(slug="rate-limiting-and-traffic-protection", intro=(
        "Envoy Gateway supports local and global rate limits, bandwidth limits and "
        "request buffering through `BackendTrafficPolicy` and a distributed rate-limit "
        "service (Redis). This repository does not deploy a Redis/global rate-limit "
        "service, and `BackendTrafficPolicy` is currently denied in Tenant Namespaces "
        "by Kyverno; platform administrators own/qualify these policies."),
        example="""```yaml
# Platform-admin target configuration (not enabled for Tenant self-service by
# current Kyverno policy). Local rate limit example using Envoy Gateway.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: portal-rate-limit
  namespace: retail-prod
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  rateLimit:
    local:
      rules:
        - limit:
            requests: 100
            unit: Second
```"""),
    13: dict(slug="header-enrichment-and-extensibility", intro=(
        "Envoy Gateway provides header modifiers, credential injection, ext_authz/ "
        "ext_proc, Lua/WASM and dynamic modules through HTTPRoute filters and "
        "EnvoyExtensionPolicy/EnvoyPolicy resources. The current Tenant policy denies "
        "HTTPRoute filters and unreviewed Envoy extension/patch/traffic policies, and "
        "team RBAC does not grant them; the platform owns and qualifies these "
        "extensions before exposing them to tenants."),
        example="""```yaml
# Platform-admin target configuration: EnvoyExtensionPolicy is platform-owned;
# current Kyverno edge-disable-unreviewed-extensions denies it in Tenant Namespaces.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: EnvoyExtensionPolicy
metadata:
  name: portal-ext-proc
  namespace: retail-prod
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  extProc:
    - backendRefs:
        - group: ""
          kind: Service
          name: portal-ext-proc
          port: 9000
```"""),
    14: dict(slug="connection-management-and-performance", intro=(
        "Envoy Gateway exposes client/backend connection tuning through "
        "`ClientTrafficPolicy` and `BackendTrafficPolicy`; HTTPRoute exposes per-request "
        "timeouts. Current Tenant policy allows HTTPRoute request timeout (1-60s) and "
        "uses Envoy defaults for pooling/streaming, while ClientTrafficPolicy/"
        "BackendTrafficPolicy are platform-admin managed and currently denied in Tenant "
        "Namespaces by Kyverno."),
        example="""```yaml
# Available today: per-request timeout on HTTPRoute (1-60 seconds)
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shared-main
  namespace: retail-prod
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: ListenerSet
      name: portal
      sectionName: retail-prod-portal
  hostnames: [portal.example.com]
  rules:
    - timeouts:
        request: 15s
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
```"""),
    15: dict(slug="global-server-load-balancing", intro=(
        "Global server load balancing (multi-region DNS/anycast/failover) is a target "
        "platform architecture capability. The current repository implements one "
        "regional cluster with API/HTTPRoute/Gateway behavior; there is no GSLB "
        "controller, global probe service or multi-cluster DNS orchestration yet."),
        example="""Target design (not implemented in this repository):
- a GSLB controller publishing DNS/anycast endpoints per region;
- global health probes and failover/weighting;
- regional evacuation and disaster-recovery policy;
- external DNS provider integration.

For the current regional deployment, teams point DNS at the regional Gateway
`status.addresses`; see the Tenant owner guide for that flow."""),
    16: dict(slug="observability", intro=(
        "Envoy Gateway and the platform controller expose Prometheus metrics and can "
        "emit access/TLS/trace telemetry when the platform configures the telemetry "
        "pipeline. The repository includes optional Prometheus rules (`observability/paris/`) "
        "for certificate expiry and controller availability; the full Prometheus/Loki/"
        "Tempo/Grafana stack is a platform integration, not deployed by the sandbox by "
        "default. The Portal Events tab surfaces Kubernetes controller events."),
        example="""```bash
# Current repository observability overlay (requires Prometheus Operator CRDs)
kubectl apply -k observability/paris

# Check controller metrics endpoint if scraped
curl -s http://<controller-pod>:8080/metrics | head
```

`observability/paris/README.md` describes wiring Envoy Gateway metrics, logs and
traces and redacting credentials/cookies in the telemetry pipeline."""),
    17: dict(slug="multi-tenancy-and-governance", intro=(
        "Capsule Tenants, Kubernetes Namespaces, Keycloak/OIDC, Kubernetes RBAC, "
        "Gateway API ListenerSets and Kyverno admission implement multi-tenant "
        "isolation. Tenant annotations control entitlements/zones; the Namespace "
        "initializer creates protected metadata, quotas, default-deny policy and CA "
        "copies. Platform-only controls remain read-only/GitOps-administered."),
        example="""```yaml
# Tenant owner creates a Namespace through Capsule with only the Tenant label
apiVersion: v1
kind: Namespace
metadata:
  name: retail-prod
  labels:
    capsule.clastix.io/tenant: retail
```

Wait for initialization:
```bash
kubectl wait --for=jsonpath='{.metadata.annotations.edge\\.example\\.com/metadata-ready}'=true \\
  namespace/retail-prod --timeout=2m
```"""),
    18: dict(slug="developer-experience-and-service-management", intro=(
        "The repository ships a self-service Next.js Portal/Admin console, a Go "
        "Portal API, Kubernetes-native Gateway API and Kyverno admission validation, "
        "Argo CD manifests and a task-oriented `/guide`. A dedicated platform CLI, "
        "OpenAPI document, automated connectivity probe and multi-stage onboarding "
        "wizard are roadmap items; teams use the Portal, kubectl, curl and GitOps today."),
        example="""```bash
# Portal API read
curl -sS -H "Authorization: Bearer $TOKEN" \\
  "$EDGE/api/v1/namespaces/retail-prod/overview" | jq 'keys'

# Server-side dry-run admission validation
kubectl apply --dry-run=server -f backend.yaml

# In-product guide
open "$EDGE/guide"
```"""),
    19: dict(slug="metering-billing-and-capacity", intro=(
        "The repository does not implement billing, chargeback or a metering controller. "
        "Envoy and Kubernetes metrics can be wired into Prometheus/OpenCost for usage "
        "analysis, but project-level allocation, chargeback/showback, budget alerts and "
        "security inspection usage require a platform metering pipeline (roadmap)."),
        example="""Target metering inputs (not yet assembled into a billing API):
- Envoy Gateway metrics: requests, connections, bytes, errors and latency;
- Kubernetes metrics: CPU, memory, replica capacity;
- Gateway uptime and reserved replica configuration;
- optional OpenCost for cost allocation;
- Prometheus alerting for usage budgets.

Today teams and operators can inspect resource usage and Kubernetes Events in the
Portal; Envoy metrics become available once the platform configures its telemetry
pipeline."""),
}


def sets(**kwargs):
    return kwargs


# Status assignment per category. Defaults plus explicit title lists. Titles not
# listed fall back to default; the generator verifies every title is accounted for
# or intentionally falls through a documented default.
STATUS = {
    1: dict(default="limited",
            available=["Create/delete load balancer", "Public load balancer", "Private load balancer",
                       "Dedicated load balancer", "Shared load balancer", "IPv4", "Resource tagging",
                       "Deployment status"],
            limited=["Multiple availability zones", "Capacity reservation"],
            admin=["IPv6 / dual-stack"],
            planned=["Automatic scaling", "Static public IP", "Deletion protection"]),
    2: dict(default="admin",
            available=["HTTPS listener", "Shared HTTPS port", "HTTP/1.1", "WebSockets"],
            limited=["HTTP listener", "Multiple listener ports", "HTTP/2", "Server-Sent Events"],
            admin=["HTTP/3 / QUIC", "gRPC", "Raw TCP", "UDP", "TLS passthrough"],
            planned=["gRPC-Web", "gRPC-JSON transcoding"]),
    3: dict(default="planned",
            available=["Custom domain", "DNS delegation per project"],
            limited=["Multiple domains", "Wildcard domains", "Domain ownership validation",
                     "Multiple DNS providers", "Domain conflict prevention"],
            admin=[], planned=["Generated load balancer DNS name", "Public DNS zones", "Private DNS zones",
                               "Automatic DNS registration", "TSIG / RFC2136 support"]),
    4: dict(default="admin",
            available=["TLS termination", "Certificate import", "Automatic certificate issuance",
                       "Automatic renewal", "Private CA certificates", "Backend HTTPS",
                       "Backend certificate validation"],
            limited=["Multiple certificates per listener", "Wildcard certificates", "Custom certificate issuers"],
            admin=["TLS version restrictions", "Cipher suite configuration", "Client mTLS",
                   "Client CA trust management", "Client certificate forwarding",
                   "Certificate revocation checks", "Backend mTLS"],
            planned=[]),
    5: dict(default="admin",
            available=["Host-based routing", "Path-based routing", "Exact path matching", "Prefix matching",
                       "Default backend", "Weighted routing", "Canary routing", "Blue/green routing"],
            limited=["Combined matching conditions"],
            admin=["Regex path matching", "HTTP method matching", "Header matching", "Query parameter matching",
                   "Source IP matching", "Cookie-based routing", "gRPC service matching", "gRPC method matching",
                   "Traffic mirroring"],
            planned=["Metadata-driven routing", "Dynamic endpoint selection"]),
    6: dict(default="admin", available=[], limited=[], admin=[], planned=[
        "Request body transformation", "Response body transformation", "JSON/XML conversion"]),
    7: dict(default="limited",
            available=["Create backend group", "FQDN targets", "DNS-based discovery", "External VM targets",
                       "On-premise targets", "Multi-cloud targets", "External Kubernetes services",
                       "Backend sharing between routes"],
            limited=["Register IP targets", "Remove IP targets", "Multiple backend ports", "Backend protocol selection",
                     "Backend SNI configuration", "Target health visibility"],
            admin=["Backend host override"], planned=["Lambda targets"]),
    8: dict(default="admin",
            available=["Round robin", "Weighted backend groups"],
            limited=["Weighted individual endpoints"],
            admin=["Least requests", "Random balancing", "Consistent hashing", "Source IP hashing",
                   "Header-based hashing", "Cookie-based session affinity", "Slow start", "Cross-zone balancing",
                   "Zone-aware routing"],
            planned=["Priority-based failover", "Load-aware balancing"]),
    9: dict(default="admin",
            available=["Graceful proxy shutdown"], limited=["Target draining"],
            admin=["HTTP health checks", "HTTPS health checks", "gRPC health checks", "TCP health checks",
                   "Custom health check path", "Custom health check port", "Health check interval",
                   "Healthy/unhealthy thresholds", "Expected response status", "Custom health check headers",
                   "Passive health checks", "Automatic endpoint ejection", "Failure threshold policies",
                   "Configurable fail-open/fail-closed", "Automatic retries", "Retry conditions",
                   "Per-attempt timeout", "Retry backoff", "Circuit breaking", "Pending request limits",
                   "Concurrent request protection", "Fault injection"],
            planned=["Availability zone evacuation"]),
    10: dict(default="admin", available=[], limited=[], admin=[], planned=["Identity-based routing"]),
    11: dict(default="planned",
             available=["HTTP desync protection"],
             limited=["Request header validation"],
             admin=["CORS", "CSRF protection", "Security response headers", "Content Security Policy", "HSTS",
                    "IP allowlist/denylist", "HTTP path normalization"],
             planned=["Web Application Firewall", "Managed security rules", "Custom WAF rules",
                      "SQL injection protection", "XSS protection", "Path traversal protection",
                      "Request body inspection", "Response body inspection", "Detection-only mode",
                      "Per-route rule exceptions", "IP reputation", "Country filtering", "Bot management",
                      "CAPTCHA/challenge", "DDoS mitigation", "Sensitive data redaction",
                      "API schema validation"]),
    12: dict(default="planned", available=[], limited=[],
             admin=["Requests per second limit", "Local rate limiting", "Burst limits",
                    "Upload bandwidth throttling", "Download bandwidth throttling",
                    "Maximum request body size", "Maximum request header size", "Custom rate-limit response"],
             planned=[]),
    13: dict(default="admin", available=[], limited=[], admin=[],
             planned=["Multiple parallel enrichment calls", "Customer segment discovery", "GeoIP enrichment",
                      "AWS SigV4 signing", "OAuth token exchange", "Programmable Lua filters",
                      "Programmable WASM filters", "Native custom modules", "JSON-to-header mapping",
                      "Plaintext-to-header mapping", "Conditional header enrichment"]),
    14: dict(default="admin",
             available=["Per-request timeout", "Connection pooling", "Request streaming"],
             limited=["SSE-specific configuration", "Upstream HTTP/2 multiplexing"],
             admin=["Client idle timeout", "Client keep-alive duration", "Backend connection timeout",
                    "Backend request timeout", "TCP keep-alive tuning", "Maximum connection lifetime",
                    "Maximum requests per connection", "HTTP/2 stream limits", "Request buffering",
                    "Adaptive concurrency", "Connection overload protection"],
             planned=[]),
    15: dict(default="planned", available=[], limited=[], admin=[],
             planned=["Multi-region load balancing", "Active-active regions", "Active-passive regions",
                      "Geographic routing", "Latency-based routing", "Weighted DNS routing",
                      "Regional health checks", "Regional failover", "Regional traffic evacuation",
                      "Multi-cloud load balancing", "Disaster recovery policies", "Regional capacity weighting"]),
    16: dict(default="admin",
             available=[],
             limited=["Healthy/unhealthy targets", "Custom dashboards"],
             admin=["Request count", "HTTP status distribution", "Gateway-generated error metrics",
                    "Backend-generated error metrics", "Backend response time", "Latency percentiles",
                    "Active connections", "New connections", "Bytes transferred", "Access logs",
                    "TLS connection logs", "Health check logs", "Request trace ID", "Distributed tracing",
                    "Per-route metrics", "Per-tenant metrics"],
             planned=["Per-security-policy metrics", "Enrichment service latency", "WAF rule statistics",
                      "Real-time request inspection", "Service dependency topology", "SLO and error budgets",
                      "Burn-rate alerting", "Synthetic availability checks"]),
    17: dict(default="available",
             available=["Project creation", "Project namespace", "User and team management", "Role-based access",
                        "Shared listener attachment", "Listener quotas", "Route quotas", "Backend quotas",
                        "Secret isolation", "Network isolation", "Backend destination allowlists",
                        "Mandatory security policies", "Security configuration locking"],
             limited=["Domain quotas", "Policy exceptions", "Compliance reports", "Policy templates"],
             admin=["Cross-namespace references", "Resource configuration audit"],
             planned=["Tenant-specific traffic quotas"]),
    18: dict(default="limited",
             available=["Self-service web console", "REST API", "Kubernetes API", "Route conflict detection",
                        "Certificate diagnostics"],
             limited=["CLI", "Infrastructure as Code", "GitOps", "Configuration dry-run", "Configuration diff",
                      "Configuration history", "Rollback", "Application onboarding wizard", "Live backend health",
                      "Change approval workflow", "Environment promotion", "API documentation"],
             admin=[], planned=["Backend connectivity testing", "Maintenance schedules"]),
    19: dict(default="planned",
             limited=["Load balancer running hours", "New connections per second", "Active connections",
                      "Processed bytes", "Request count per project", "Egress traffic per project",
                      "CPU and memory consumption", "Reserved capacity"],
             available=[], admin=[],
             planned=["Rule evaluations", "Security inspection usage", "Cost allocation",
                      "Project chargeback/showback", "Usage alerts"]),
}

STATUS_LABEL = {
    "available": "Available",
    "limited": "Limited / constrained",
    "admin": "Envoy Gateway / admin-managed",
    "planned": "Not implemented (roadmap)",
}

STATUS_INTRO = {
    "available": "This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.",
    "limited": "This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.",
    "admin": "Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.",
    "planned": "This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.",
}

# Rich, feature-specific details and examples. The fallback pages still include
# category mapping, status and a configuration example.
DETAILS = {
    (10, "OIDC authentication"): """### OIDC in the Portal vs OIDC at the Gateway

Do not confuse the two authentication layers:

- **Portal/Admin OIDC** is the browser session handled by `edge-session-service`
  against Keycloak (authorization code + PKCE, state/nonce, HttpOnly session cookie,
  server-side refresh token, CSRF-protected mutations, optional bearer token). The
  reference is `docs/session-service.md`; see also
  [CLI and API automation](/guide/api-automation). No gateway OIDC resource is
  required for team members to sign in to the Portal.
- **Gateway OIDC authentication** protects an application route with Envoy Gateway
  `SecurityPolicy.spec.oidc`. Envoy performs the OIDC login flow and forwards the
  authenticated identity. This policy is platform-admin managed in the current
  repository: Kyverno `edge-disable-unreviewed-extensions` denies `securitypolicies`
  in Tenant Namespaces and `edge-editor` RBAC does not grant them.

### Platform-admin configuration example

The OIDC client Secret contains `client-id` and `client-secret` (the keys Envoy
Gateway expects).

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: portal-oidc-client
  namespace: retail-prod
type: Opaque
stringData:
  client-id: edge-portal
  client-secret: replace-me
---
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: portal-oidc
  namespace: retail-prod
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  oidc:
    provider:
      issuer: https://keycloak.example.com/realms/customers
    clientIDRef:
      name: portal-oidc-client
    clientSecret:
      name: portal-oidc-client
    redirectURL: https://portal.example.com/oauth2/callback
    logoutPath: /logout
```

Before this works for a tenant route, a platform administrator must qualify the
SecurityPolicy, allow the required policy/RBAC path (or apply it as platform
configuration), add OIDC callbacks/logout URIs at the provider and ensure the
route's hostname matches `redirectURL`. Events/status on the HTTPRoute and
SecurityPolicy are the first place to look when configuration fails.""",
    (10, "JWT validation"): """### Gateway JWT verification

Envoy Gateway can validate bearer JWTs on a route with `SecurityPolicy.spec.jwt`.
The provider checks the token issuer (when configured), audience (when configured)
and fetches/caches the JWKS. This is a data-plane check independent of the Portal's
own OIDC login session.

**Current enablement:** `SecurityPolicy` is denied in Tenant Namespaces by Kyverno
and is not in the `edge-editor` RBAC; platform administrators own and qualify this
policy in the current repository.

```yaml
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: api-jwt
  namespace: retail-prod
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  jwt:
    providers:
      - name: keycloak
        issuer: https://keycloak.example.com/realms/customers
        audiences:
          - edge-api
        remoteJWKS:
          uri: https://keycloak.example.com/realms/customers/protocol/openid-connect/certs
          cacheDuration: 300s
        claimToHeaders:
          - header: x-auth-user
            claim: preferred_username
```

Clients send `Authorization: Bearer <token>`. By default a missing/invalid token is
rejected; `jwt.optional: true` allows missing tokens (invalid ones still fail), and
`claimToHeaders` forwards validated claims as request headers. Combine with
`authorization` rules for role/scope checks. Inspect `SecurityPolicy`/route status
and the Portal **Events** tab for `JWT`/configuration errors.

For local Portal/API bearer tokens, see [CLI and API automation](/guide/api-automation);
those tokens authenticate the Portal API, not the data-plane JWT filter unless the
same issuer/audience is configured in the Gateway SecurityPolicy.""",
    (10, "Issuer validation"): """JWT issuer validation is configured by `SecurityPolicy.spec.jwt.providers[].issuer`.
Envoy rejects tokens whose `iss` does not match the configured issuer. If `issuer`
is omitted, the issuer is not checked. The issuer should be the OIDC provider realm
URL, for example `https://keycloak.example.com/realms/customers`.

```yaml
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  jwt:
    providers:
      - name: keycloak
        issuer: https://keycloak.example.com/realms/customers
        remoteJWKS:
          uri: https://keycloak.example.com/realms/customers/protocol/openid-connect/certs
```

Current Tenant policy denies `SecurityPolicy` (platform-admin managed). See the
JWT validation page for status checks and Events troubleshooting.""",
    (10, "Audience validation"): """JWT audience validation is configured with
`SecurityPolicy.spec.jwt.providers[].audiences` (up to 8 values). A token is accepted
if its `aud` matches an allowed audience. Omitting `audiences` skips audience checks.

```yaml
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  jwt:
    providers:
      - name: keycloak
        issuer: https://keycloak.example.com/realms/customers
        audiences: [edge-api, edge-portal]
        remoteJWKS:
          uri: https://keycloak.example.com/realms/customers/protocol/openid-connect/certs
```

Current Tenant policy denies `SecurityPolicy`; platform-admin qualification is
required. Use a dedicated audience per API and test with a token that has the wrong
`aud` to confirm rejection.""",
    (10, "JWKS retrieval"): """Envoy Gateway fetches signing keys from
`remoteJWKS.uri` and caches them for `cacheDuration` (default 300s). It retries on
failure after `failedRefetchDuration` (default 1s). The JWKS URI must be HTTPS;
custom trust can be configured with BackendTLSConfig/BackendSettings for the remote
JWKS backend. `localJWKS` can reference an inline JWKS or a ConfigMap key `jwks`
for providers where remote fetch is not desirable.

```yaml
remoteJWKS:
  uri: https://keycloak.example.com/realms/customers/protocol/openid-connect/certs
  cacheDuration: 300s
  failedRefetchDuration: 5s
```

If tokens validate after key rotation events, check `SecurityPolicy`/HTTPRoute
status, Events and network egress from the Envoy proxy to the JWKS URL. Current
Tenant policy denies `SecurityPolicy`; this is a platform-admin configuration.""",
    (10, "JWT claim restrictions"): """Envoy Gateway validates issuer/audience/JWKS with
`SecurityPolicy.spec.jwt`. For fine-grained claim/role checks use
`SecurityPolicy.spec.authorization` rules with `principal.jwt`/claims, or extract
claims to headers with `claimToHeaders` and enforce with an external authorizer.
A rule-based claim check (platform-admin managed) adds an `authorization` section
alongside JWT in the target configuration below:

```yaml
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  jwt:
    providers:
      - name: keycloak
        issuer: https://keycloak.example.com/realms/customers
        remoteJWKS:
          uri: https://keycloak.example.com/realms/customers/protocol/openid-connect/certs
        claimToHeaders:
          - header: x-auth-user
            claim: preferred_username
  authorization:
    defaultAction: Deny
    rules:
      - action: Allow
        principal:
          jwt:
            provider: keycloak
            claims:
              - name: realm_access.roles
                valueType: StringArray
                values: [edge-admin]
```

Check the exact claim structure of your IdP and test with allowed/denied tokens.
Current Kyverno policy denies `SecurityPolicy` in Tenant Namespaces; this is
platform-admin managed.""",
    (10, "JWT claims to headers"): """`claimToHeaders` copies validated JWT claims
(string/number/bool; array-valued claims such as `realm_access.roles` are not
supported by this field — use `authorization` claim rules for those) into request
headers for the backend. Use `claim` for simple dot-separated claims or `claimPath`
for claim names containing dots/slashes.
`recomputeRoute: true` is useful when the header is used for route matching (and
requires at least one `claimToHeaders` entry).

```yaml
jwt:
  providers:
    - name: keycloak
      issuer: https://keycloak.example.com/realms/customers
      remoteJWKS:
        uri: https://keycloak.example.com/realms/customers/protocol/openid-connect/certs
      claimToHeaders:
        - header: x-auth-user
          claim: preferred_username
        - header: x-auth-tenant
          claimPath: ["https://example.com/claims/tenant"]
```

Current Tenant policy denies `SecurityPolicy`; platform-admin managed. Never put
sensitive tokens into untrusted headers; only trusted backends should see identities.""",
    (10, "Cognito authentication"): """Amazon Cognito is an OIDC provider. Use
`SecurityPolicy.spec.oidc` with the Cognito user-pool issuer/domain as `provider.issuer`
and a Cognito app client ID/secret Secret. No Cognito-specific resource is required;
Envoy performs OIDC discovery against the issuer. Platform-admin managed in this
repository because Tenant Namespaces cannot create SecurityPolicy.

Example issuer: `https://cognito-idp.<region>.amazonaws.com/<user-pool-id>`. Configure
the app client callback URL as `https://<route-host>/oauth2/callback` and logout
path as needed.""",
    (10, "API key authentication"): """Envoy Gateway `SecurityPolicy.spec.apiKeyAuth`
validates API keys from Kubernetes Secret credential refs; keys can be extracted from
headers, query parameters or cookies, forwarded as a client-ID header and sanitized
from the request. Current Tenant policy denies `SecurityPolicy`; this is platform-admin
managed.

High-level shape:
```yaml
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: shared-main
  apiKeyAuth:
    credentialRefs:
      - name: api-key-credentials
    extractFrom:
      - headers: [x-api-key]
    forwardClientIDHeader: x-client-id
    sanitize: true
```
Store the credentials in the Secret format expected by Envoy Gateway (`credentials`)
and rotate/revoke keys operationally.""",
    (10, "Basic authentication"): """Envoy Gateway `SecurityPolicy.spec.basicAuth`
validates HTTP Basic credentials from an htpasswd Secret (key `.htpasswd`; SHA hashes
supported). It can forward the authenticated username in a header. Current Tenant
policy denies `SecurityPolicy`; platform-admin managed. Prefer OIDC/JWT/mTLS for
machine traffic; Basic Auth is legacy and should only be used over HTTPS.""",
    (10, "External HTTP authorization"): """Envoy Gateway `SecurityPolicy.spec.extAuth.http`
calls an external HTTP authorization service for each request. Configure the
authorization service backendRef/port and optional headers/body/timeout; `failOpen`
controls behavior when the service is unavailable (default fail-closed). Current
Tenant policy denies `SecurityPolicy`; platform-admin managed and requires deploying/
operating the authorizer.""",
    (10, "Machine-to-machine authentication"): """For machine clients, validate JWTs
(issuer/audience/JWKS, optionally scopes/claims via Authorization rules) or use mTLS.
The Gateway `SecurityPolicy` JWT flow is suitable for OAuth2 client-credentials access
tokens; the Portal API also accepts a short-lived Kubernetes bearer token forwarded
to Kubernetes for CLI automation. Both paths use the caller's identity; neither uses a
shared admin credential. Gateway SecurityPolicy is platform-admin managed today.""",
    (2, "HTTPS listener"): """HTTPS listeners are the current Tenant self-service
default. Kyverno requires one listener, HTTPS/443, TLS Terminate, one local Secret
reference and same-Namespace HTTPRoutes. Use a ListenerSet for shared Gateways or a
dedicated Gateway for dedicated exposure. Verify `Accepted`/`Programmed` status and
check **Events** (`InvalidListener`, secret/ref errors) in the Portal.""",
    (2, "HTTP listener"): """Envoy Gateway supports plain HTTP listeners, but the
current Tenant policy (`edge-listenerset`/`edge-dedicated-gateway`) requires HTTPS/443
TLS Terminate for team-created listeners. A platform administrator can add an
admin-owned HTTP listener or a reviewed policy change if plaintext HTTP is required
(for example a redirect-only listener); ensure redirects to HTTPS are configured
before serving application traffic.""",
    (4, "Certificate import"): """Teams can create a TLS Secret with `kubectl` (Portal
does not expose Secrets) and reference it from a ListenerSet/Gateway listener. The
Secret must be in the same Namespace and key names must match the certificate
(`tls.crt`, `tls.key`, optional `ca.crt`). Kyverno requires one local Secret reference.""",
    (4, "Backend certificate validation"): """The `Backend` CRD enables upstream TLS
verification: Kyverno requires `tls.sni` equal to the origin FQDN, verification
enabled, and exactly one trust source — `wellKnownCACertificates: System` or one
local CA ConfigMap labelled `edge.example.com/origin-ca=true` (admin-replicated).
This is stricter than ALB's target-group default and catches wrong-name/expired
origin certificates without plaintext fallback. Current Backend destination/TLS
settings are immutable; replace with a new Backend name and update routes.""",
    (4, "Client mTLS"): """Client mTLS is an Envoy Gateway `ClientTrafficPolicy` TLS
feature (client CA validation, optional client-certificate forwarding). In this
repository Tenant Namespaces cannot create ClientTrafficPolicy (Kyverno denies it),
so mTLS requires platform-admin configuration and certificate trust-store management.""",
    (5, "Host-based routing"): """Host routing is exact-host based: the ListenerSet or
dedicated Gateway listener declares one exact hostname (inside Tenant zones, not
reserved), and HTTPRoute declares the same hostname. Multiple domains are achieved by
creating multiple ListenerSets/Gateways/routes, not a wildcard listener.""",
    (5, "Path-based routing"): """HTTPRoute `matches` supports PathPrefix and Exact path
matching in current Tenant policy (for example `/api` or `/`); Kyverno rejects other
match types and route filters. Match precedence follows Gateway API rules, not ALB
rule priorities.""",
    (5, "Weighted routing"): """Weighted routing uses 1-4 local Backend references with
positive weights in HTTPRoute `backendRefs`. Weights split traffic for canary or
blue/green releases; each Backend must already exist in the same Namespace. The
Portal form creates weighted routes and shows the resulting table/status.""",
    (7, "FQDN targets"): """A Backend declares exactly one external FQDN endpoint (for
example `portal.origin.example.net:443`) with static SNI equal to that hostname and
TLS verification. The platform does not deploy application workloads or Services;
all origins are external. Teams must also allow the origin in the dedicated Gateway
egress policy (or rely on the admin-managed shared-pool allowlist).""",
    (3, "Custom domain"): """Custom domains are supported through listener hostnames and
team-managed DNS: the hostname must be inside the Tenant's allowed zones and not
platform-reserved; point its DNS record at the Gateway `status.addresses`. The
platform does not create or update DNS records.""",
    (1, "Deployment status"): """Gateway, ListenerSet, HTTPRoute, Backend and
Certificate status conditions are shown in the Portal tables/topology and the
Portal **Events** tab. CLI equivalents: `kubectl get gateway,listenerset,httproute -n <ns>`
and `kubectl describe ...`. Controller errors appear as Warning Events.""",
    (16, "Access logs"): """Envoy Gateway can emit access logs when configured through
EnvoyProxy telemetry to a sink (for example an access log service or sidecar); Loki
is the target log store in the platform architecture. The sandbox does not deploy
Loki by default and Tenant teams do not configure EnvoyProxy telemetry. The Portal
**Events** tab shows Kubernetes controller Events, not HTTP access logs.""",
    (18, "Self-service web console"): """The Next.js Portal at `/` provides OIDC/bearer
sign-in, Namespace overview/quota/protected metadata, resource tabs and forms, YAML
apply/edit/delete with warnings, topology graph and Kubernetes Events. `/admin`
provides Tenant and origin CA management plus read-only shared Gateway/class/egress
visibility. `/guide` hosts this documentation.""",
    (18, "REST API"): """The Go session service exposes `/api/v1/*` and `/auth/*` behind
the Portal origin. Bearer tokens are forwarded to Kubernetes as the caller; writes use
server-side apply `fieldManager=edge-portal`, `force=false`. See
[CLI and API automation](/guide/api-automation) and the reference `docs/portal-api.md`.""",
    (18, "Route conflict detection"): """Kyverno validates listener/route structure at
admission and performs live lookups for local ListenerSets/Gateways/Backends; Gateway
API/Envoy Gateway status reports listener conflicts and route acceptance. The Portal
shows status badges and Warning Events (for example `InvalidListener`) to surface
conflicts.""",
    (18, "Certificate diagnostics"): """Certificates and Issuers show status badges
in the Portal; cert-manager emits Kubernetes Events (`Issuing`, `Failed`,
`BadRequest`, challenge errors) visible in the **Events** tab. Use
`kubectl describe certificate,issuer -n <ns>` and `kubectl get events` for details.""",
    (17, "Project creation"): """A project is a Capsule `Tenant`; an administrator
creates it in `/admin` (Tenants → New Tenant) or via the admin API. Tenant annotations
carry entitlements and allowed DNS zones; owners create Namespaces through Capsule.""",
    (17, "Project namespace"): """A Namespace carrying `capsule.clastix.io/tenant=<tenant>`
is the Tenant Namespace/project boundary. The Namespace name is the project identity
(for example `retail-prod`); the Namespace initializer applies quotas, network policy,
CA copies and protected metadata.""",
    (17, "Role-based access"): """Kubernetes RBAC maps IdP groups to `edge-editor`,
`dedicated-gateway-editor`, `edge-viewer` and `edge-platform-admin`. Every Portal/API
action runs as the signed-in identity; viewer writes and admin gate denials are
enforced by Kubernetes, not just UI controls.""",
}

# Feature-specific examples overriding the category example where useful.
EXAMPLES = {
    (10, "OIDC authentication"): None,
    (10, "JWT validation"): None,
    (10, "Issuer validation"): None,
    (10, "Audience validation"): None,
    (10, "JWKS retrieval"): None,
    (10, "JWT claim restrictions"): None,
    (10, "JWT claims to headers"): None,
}


def status_for(cat, title):
    cfg = STATUS[cat]
    for key in ("available", "limited", "admin", "planned"):
        if title in cfg.get(key, []):
            return key
    return cfg["default"]


def build():
    sections = parse_catalogue()
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True, exist_ok=True)
    catalogue = {
        "title": "ALB feature catalogue — platform documentation",
        "description": "Per-feature documentation for the capabilities in alb-featires.md, mapped to Gateway API, Envoy Gateway, cert-manager, Kyverno, Capsule, Cilium and this platform's Portal/API.",
        "statuses": [
            {"id": k, "label": STATUS_LABEL[k], "description": STATUS_INTRO[k]} for k in ("available", "limited", "admin", "planned")
        ],
        "categories": [],
    }
    total = 0
    readme_lines = [
        "# Feature catalogue documentation",
        "",
        "This section documents every feature in `alb-featires.md` by category, with its",
        "AWS/ALB equivalent, platform implementation, current status and configuration",
        "example or target design. Each feature has its own page at",
        "`/guide/features/<category>/<feature>`.",
        "",
        "## Status legend",
        "",
        "| Status | Meaning |",
        "|---|---|",
    ]
    for k in ("available", "limited", "admin", "planned"):
        readme_lines.append(f"| **{STATUS_LABEL[k]}** | {STATUS_INTRO[k]} |")
    readme_lines.append("")
    for section in sections:
        num = section["number"]
        cat = CATEGORIES[num]
        cat_slug = cat["slug"]
        cat_dir = OUT / cat_slug
        cat_dir.mkdir(parents=True, exist_ok=True)
        cat_obj = {
            "number": num,
            "id": cat_slug,
            "title": section["title"],
            "intro": cat["intro"],
            "featureCount": len(section["features"]),
            "features": [],
        }
        readme_lines.append(f"## {num}. {section['title']} ({len(section['features'])} features)")
        readme_lines.append("")
        readme_lines.append(cat["intro"])
        readme_lines.append("")
        readme_lines.append("| Feature | Status | AWS / ALB equivalent | Page |")
        readme_lines.append("|---|---|---|---|")
        seen = set()
        for feature in section["features"]:
            title = feature["title"]
            slug = slugify(title)
            if slug in seen:
                n = 2
                while f"{slug}-{n}" in seen:
                    n += 1
                slug = f"{slug}-{n}"
            seen.add(slug)
            status = status_for(num, title)
            detail = DETAILS.get((num, title))
            if detail:
                # All examples live in feature_doc_examples.py; remove legacy
                # embedded code fences so each page has one reviewed example.
                detail = re.sub(r"```.*?```", "", detail, flags=re.S).strip()
                detail = detail.replace("The OIDC client Secret contains `client-id` and `client-secret` (the keys Envoy Gateway expects).", "The OIDC client Secret contains `client-id` and `client-secret` (the keys Envoy Gateway expects).")
                detail = re.sub(r"High-level shape:\s*", "", detail)
                detail = re.sub(r"\n{3,}", "\n\n", detail).strip()
            example = example_for(num, title)
            lines = [
                f"# {title}",
                "",
                f"**Category:** [{section['title']}](/guide/features#{cat_slug})  ",
                f"**AWS / ALB equivalent:** {feature['aws']}  ",
                f"**Platform implementation:** {feature['implementation']}  ",
                f"**Status:** **{STATUS_LABEL[status]}**",
                "",
                STATUS_INTRO[status],
                "",
                "## How this maps to this platform",
                "",
                cat["intro"],
                "",
            ]
            if detail:
                lines += [detail.strip(), ""]
            else:
                lines += [
                    f"The catalogue maps **{title}** to **{feature['implementation']}** "
                    f"(AWS/ALB equivalent: **{feature['aws']}**).",
                    "",
                ]
                if status == "available":
                    lines.append("This is available through the team-facing Portal/API and Kubernetes resources described in the linked guides.")
                elif status == "limited":
                    lines.append("This is available with the constraints described above; review admission policy and Portal behavior before relying on it.")
                elif status == "admin":
                    lines.append("Envoy Gateway/Kubernetes supports this capability, but current Tenant policy does not expose it for self-service; a platform administrator needs to qualify and apply the relevant resource/policy.")
                else:
                    lines.append("This capability is not implemented in this repository yet; it is a roadmap/target extension.")
                lines.append("")
            if example:
                fenced = example.strip().startswith("```")
                platform_only = "Platform-admin" in example
                heading = "## Configuration example" if fenced and status in ("available", "limited") and not platform_only else "## Target configuration / design"
                lines += [heading, "", example.strip(), ""]
            lines += [
                "## Guardrails and enablement",
                "",
            ]
            if status == "admin":
                lines.append("Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.")
            elif status == "planned":
                lines.append("Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.")
            elif status == "limited":
                lines.append("Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).")
            else:
                lines.append("Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.")
            lines += [
                "",
                "## Related",
                "",
                "- [Feature catalogue index](/guide/features)",
                "- [Platform administrator flows](/guide/platform-admin)",
                "- [Tenant owner flows](/guide/tenant-owner)",
                "- [Tenant editor flows](/guide/tenant-editor)",
                "- [Troubleshooting with Events](/guide/troubleshooting)",
                "",
            ]
            md_path = cat_dir / f"{slug}.md"
            md_text = re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip() + "\n"
            md_path.write_text(md_text)
            cat_obj["features"].append({
                "id": slug,
                "title": title,
                "aws": feature["aws"],
                "implementation": feature["implementation"],
                "status": status,
                "statusLabel": STATUS_LABEL[status],
                "file": f"{cat_slug}/{slug}.md",
            })
            total += 1
            readme_lines.append(f"| [{title}](/guide/features/{cat_slug}/{slug}) | {STATUS_LABEL[status]} | {feature['aws']} | [Open](/guide/features/{cat_slug}/{slug}) |")
        readme_lines.append("")
        catalogue["categories"].append(cat_obj)
    (OUT / "catalogue.json").write_text(json.dumps(catalogue, indent=2) + "\n")
    (OUT / "README.md").write_text("\n".join(readme_lines))
    print(f"Generated {total} feature pages in {OUT}")


if __name__ == "__main__":
    build()
