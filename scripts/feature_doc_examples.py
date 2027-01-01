"""Feature-specific examples for the generated ALB feature documentation.

Every feature in alb-featires.md is mapped explicitly in ``EXAMPLES``. Examples
are reviewed against the pinned Envoy Gateway v1.10.1 / Gateway API v1.5.1
CRDs and the repository's Kyverno policies:

* tenant examples use ``retail-prod`` and the seeded names ``portal``,
  ``shared-main``, ``portal-origin``, ``portal-origin-canary`` and
  ``retail-prod-portal-tls``;
* platform-admin examples live in platform-owned namespaces and are clearly
  marked as not available to Tenant self-service;
* capabilities that are not implemented in this repository have no fake
  applyable manifest; they explain the target integration instead.
"""
from __future__ import annotations

ADMIN_COMMENT = (
    "# Platform-admin target configuration (shared Gateway / platform namespace).\n"
    "# Current Kyverno policy denies this resource kind in Tenant Namespaces; a\n"
    "# platform administrator must qualify and apply it through reviewed GitOps."
)
ROUTE_ADMIN_COMMENT = (
    "# Platform-admin target configuration. Current Kyverno policy\n"
    "# edge-httproute-rules denies this route filter/match in Tenant Namespaces;\n"
    "# qualify it before enabling for tenants."
)
TENANT_NOTE = "Apply in the `retail-prod` Tenant Namespace."


def yaml_block(body: str, comment: str | None = None) -> str:
    body = body.strip("\n")
    if comment:
        body = "\n".join(("# " + line if not line.startswith("#") else line) for line in comment.splitlines()) + "\n" + body
    return "```yaml\n" + body + "\n```"


def bash_block(body: str, comment: str | None = None) -> str:
    body = body.strip("\n")
    if comment:
        body = "\n".join(("# " + line if not line.startswith("#") else line) for line in comment.splitlines()) + "\n" + body
    return "```bash\n" + body + "\n```"


def text_block(body: str) -> str:
    return body.strip()


def listenerset(name: str, host: str, secret: str, *, namespace: str = "retail-prod", parent: str = "shared-public", parent_ns: str = "edge-public-system", listener_name: str | None = None, comment: str | None = None) -> str:
    listener = listener_name or f"{namespace}-{name}"
    return yaml_block(f"""apiVersion: gateway.networking.k8s.io/v1
kind: ListenerSet
metadata:
  name: {name}
  namespace: {namespace}
spec:
  parentRef:
    group: gateway.networking.k8s.io
    kind: Gateway
    name: {parent}
    namespace: {parent_ns}
  listeners:
    - name: {listener}
      hostname: {host}
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: {secret}
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute""", comment)


def backend(name: str, hostname: str, *, port: int = 443, namespace: str = "retail-prod", trust: str = "System", ca_name: str = "staff-origin-ca", comment: str | None = None) -> str:
    if trust == "CA":
        tls = f"""  tls:
    sni: {hostname}
    caCertificateRefs:
      - group: ""
        kind: ConfigMap
        name: {ca_name}"""
    else:
        tls = f"""  tls:
    sni: {hostname}
    wellKnownCACertificates: System"""
    return yaml_block(f"""apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata:
  name: {name}
  namespace: {namespace}
spec:
  endpoints:
    - fqdn:
        hostname: {hostname}
        port: {port}
{tls}""", comment)


def httproute(name: str, host: str, rules: str, *, namespace: str = "retail-prod", parent_kind: str = "ListenerSet", parent_name: str = "portal", section: str | None = None, comment: str | None = None) -> str:
    if section is None:
        section = f"{namespace}-{parent_name}" if parent_kind == "ListenerSet" else parent_name
    return yaml_block(f"""apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: {name}
  namespace: {namespace}
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: {parent_kind}
      name: {parent_name}
      sectionName: {section}
  hostnames:
    - {host}
  rules:
{rules.strip(chr(10))}""", comment)


def backend_ref(name: str, weight: int | None = None) -> str:
    w = f"\n          weight: {weight}" if weight is not None else ""
    return f"""        - group: gateway.envoyproxy.io
          kind: Backend
          name: {name}{w}"""


def match_path(path: str = "/", path_type: str = "PathPrefix") -> str:
    return f"""      matches:
        - path:
            type: {path_type}
            value: {path}"""


def policy(kind: str, name: str, spec: str, *, namespace: str = "edge-public-system", target_kind: str = "Gateway", target_name: str = "shared-public", target_group: str = "gateway.networking.k8s.io", comment: str | None = ADMIN_COMMENT) -> str:
    return yaml_block(f"""apiVersion: gateway.envoyproxy.io/v1alpha1
kind: {kind}
metadata:
  name: {name}
  namespace: {namespace}
spec:
  targetRefs:
    - group: {target_group}
      kind: {target_kind}
      name: {target_name}
{spec.strip(chr(10))}""", comment)


def target_note(kind: str, name: str, spec: str, *, namespace: str = "edge-public-system", target_kind: str = "Gateway", target_name: str = "shared-public", target_group: str = "gateway.networking.k8s.io", comment: str | None = ADMIN_COMMENT) -> str:
    return policy(kind, name, spec, namespace=namespace, target_kind=target_kind, target_name=target_name, target_group=target_group, comment=comment)


def no_manifest(title: str, target: str, detail: str) -> str:
    return text_block(f"""**No applyable manifest exists in this repository for {title}.** The target implementation is **{target}**. {detail}""")


# ---------------------------------------------------------------------------
# Category 1 - Load balancer lifecycle
# ---------------------------------------------------------------------------
CATEGORY_1 = {
    "Create/delete load balancer": yaml_block("""apiVersion: gateway.networking.k8s.io/v1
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
          - kind: HTTPRoute""") + "\n\nTo delete it after removing routes: `kubectl delete gateway web -n retail-prod`.",
    "Public load balancer": yaml_block("""# Dedicated public Gateway (Stage class edge-public). A shared public listener is
# created with a ListenerSet attached to shared-public in edge-public-system.
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: public-web
  namespace: retail-prod
spec:
  gatewayClassName: edge-public
  listeners:
    - name: web
      hostname: public.example.com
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
          - kind: HTTPRoute"""),
    "Private load balancer": yaml_block("""# Dedicated private Gateway requires Tenant edge.example.com/dedicated-private=true.
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: internal-web
  namespace: retail-prod
spec:
  gatewayClassName: edge-private
  listeners:
    - name: web
      hostname: internal.example.com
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
          - kind: HTTPRoute"""),
    "Dedicated load balancer": yaml_block("""apiVersion: gateway.networking.k8s.io/v1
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
          - kind: HTTPRoute""", "Envoy Gateway creates the proxy Deployment/Service in retail-prod (GatewayNamespace mode)."),
    "Shared load balancer": listenerset("portal", "portal.example.com", "retail-prod-portal-tls"),
    "Multiple availability zones": yaml_block("""# Platform-admin target in envoy-gateway-system (public-profile / private-profile).
# The repository profiles set replicas: 3 but do not yet add topology spread.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: EnvoyProxy
metadata:
  name: public-profile
  namespace: envoy-gateway-system
spec:
  mergeGateways: false
  provider:
    type: Kubernetes
    kubernetes:
      envoyDeployment:
        replicas: 3
        pod:
          topologySpreadConstraints:
            - maxSkew: 1
              topologyKey: topology.kubernetes.io/zone
              whenUnsatisfiable: ScheduleAnyway
              labelSelector:
                matchLabels:
                  gateway.envoyproxy.io/owning-gatewayclass: edge-public
      envoyPDB:
        minAvailable: 2""", "# Platform-admin target configuration; public-profile is platform-owned."),
    "Automatic scaling": yaml_block("""# Platform-admin target in envoy-gateway-system. HPA scaling is not enabled in
# the shipped public-profile/private-profile EnvoyProxy manifests yet.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: EnvoyProxy
metadata:
  name: public-profile
  namespace: envoy-gateway-system
spec:
  provider:
    type: Kubernetes
    kubernetes:
      envoyHpa:
        minReplicas: 3
        maxReplicas: 12
        metrics:
          - type: Resource
            resource:
              name: cpu
              target:
                type: Utilization
                averageUtilization: 70""", "# Platform-admin target configuration; not enabled in the current repository."),
    "Capacity reservation": yaml_block("""# Platform-admin target in envoy-gateway-system: reserved replicas and a PDB.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: EnvoyProxy
metadata:
  name: public-profile
  namespace: envoy-gateway-system
spec:
  mergeGateways: false
  provider:
    type: Kubernetes
    kubernetes:
      envoyDeployment:
        replicas: 3
        container:
          resources:
            requests:
              cpu: 250m
              memory: 256Mi
            limits:
              cpu: "1"
              memory: 1Gi
      envoyPDB:
        minAvailable: 2""", "# Platform-admin target configuration; public-profile is platform-owned."),
    "IPv4": bash_block("""# IPv4 is the default address family in the sandbox; read the address from the
# dedicated Gateway or from the platform administrator for a shared Gateway.
kubectl get gateway web -n retail-prod -o jsonpath='{.status.addresses[0].type} {.status.addresses[0].value}'
# Output example: IPAddress 172.30.0.202"""),
    "IPv6 / dual-stack": yaml_block("""# Platform-admin target in envoy-gateway-system. Requires an IPv6-capable cloud
# LoadBalancer/provider; the sandbox Cilium LB pool is IPv4-only.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: EnvoyProxy
metadata:
  name: public-profile
  namespace: envoy-gateway-system
spec:
  provider:
    type: Kubernetes
    kubernetes:
      envoyService:
        type: LoadBalancer
        patch:
          type: StrategicMerge
          value:
            spec:
              ipFamilyPolicy: PreferDualStack
              ipFamilies:
                - IPv4
                - IPv6""", "# Platform-admin target configuration; not supported by the current sandbox provider."),
    "Static public IP": no_manifest("Static public IP", "NLB / static IPAM", "The sandbox uses a Cilium LB IPAM pool and has no cloud static-IP allocation integration. A platform provider-specific configuration is required."),
    "Deletion protection": no_manifest("Deletion protection", "Admission policy", "No finalizer or admission deletion guard is implemented; platform administrators can still delete dedicated Gateways. Remove routes and DNS before deleting a Gateway."),
    "Resource tagging": yaml_block("""apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: web
  namespace: retail-prod
  labels:
    app.kubernetes.io/part-of: edge-platform
    team: retail
    cost-center: retail-prod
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
          - kind: HTTPRoute""", "Teams may add their own non-reserved labels; cloud-side tags require provider EnvoyProxy configuration."),
    "Deployment status": bash_block("""kubectl get gateway web -n retail-prod
kubectl get gateway web -n retail-prod -o jsonpath='{.status.conditions[?(@.type=="Accepted")].status}{" "}{.status.conditions[?(@.type=="Programmed")].status}{"\\n"}'
kubectl get events -n retail-prod --sort-by=.lastTimestamp"""),
}

# ---------------------------------------------------------------------------
# Category 2 - Listener and protocol management
# ---------------------------------------------------------------------------
CATEGORY_2 = {
    "HTTP listener": yaml_block("""# Platform-admin target listener in a platform-owned Gateway. Current Tenant
# Kyverno policy requires HTTPS/443 TLS Terminate for team listeners.
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: portal-http
  namespace: edge-public-system
spec:
  gatewayClassName: edge-public
  listeners:
    - name: http
      hostname: http.example.com
      port: 80
      protocol: HTTP
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute"""),
    "HTTPS listener": listenerset("portal", "portal.example.com", "retail-prod-portal-tls"),
    "Multiple listener ports": yaml_block("""# Platform-admin target. Current Tenant policy allows exactly one HTTPS/443
# listener per ListenerSet/Gateway; this platform Gateway illustrates multiple ports.
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: portal-multi
  namespace: edge-public-system
spec:
  gatewayClassName: edge-public
  listeners:
    - name: https-443
      hostname: portal.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: platform-public-tls
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute
    - name: https-8443
      hostname: portal.example.com
      port: 8443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: platform-public-tls
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute""", "# Platform-admin target only; current Tenant policy requires one HTTPS/443 listener."),
    "Shared HTTPS port": listenerset("portal", "portal.example.com", "retail-prod-portal-tls", comment="One shared 443 listener; hostname/SNI selects the ListenerSet tenant."),
    "HTTP/1.1": bash_block("""# HTTP/1.1 is served by default on the HTTPS listener; verify against your DNS.
curl -sk --http1.1 --resolve portal.example.com:443:172.30.0.200 \\
  -o /dev/null -w '%{http_version}\\n' https://portal.example.com/"""),
    "HTTP/2": bash_block("""# TLS listeners negotiate HTTP/2 via ALPN by default; verify with curl.
# Platform-admin ClientTrafficPolicy.http2 tunes stream limits but is not exposed to tenants.
curl -sk --http2 --resolve portal.example.com:443:172.30.0.200 \\
  -o /dev/null -w '%{http_version}\\n' https://portal.example.com/"""),
    "HTTP/3 / QUIC": yaml_block("""# Platform-admin target; requires a UDP-capable LoadBalancer/provider path and
# Envoy Gateway HTTP/3 support. Not enabled in the sandbox profiles.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: ClientTrafficPolicy
metadata:
  name: shared-public-http3
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  http3:
    advertisedPort: 443""", ADMIN_COMMENT),
    "gRPC": yaml_block("""# Platform-admin target GRPCRoute; GRPCRoutes are denied in Tenant Namespaces.
apiVersion: gateway.networking.k8s.io/v1
kind: GRPCRoute
metadata:
  name: grpc-api
  namespace: edge-public-system
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
      sectionName: platform-public
  hostnames:
    - grpc.edge.example.com
  rules:
    - backendRefs:
        - group: ""
          kind: Service
          name: grpc-backend
          port: 50051""", "# Platform-admin target; GRPCRoute is blocked by Kyverno policy 17 in Tenant Namespaces."),
    "gRPC-Web": yaml_block("""# Platform-admin target: Envoy Gateway supports gRPC-Web via ClientTrafficPolicy.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: ClientTrafficPolicy
metadata:
  name: shared-public-grpcweb
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  grpc:
    enableWeb: true""", ADMIN_COMMENT),
    "WebSockets": httproute("ws-route", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /ws
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""") + "\n\nWebSocket upgrades require no extra route filter; Envoy forwards the `Upgrade` headers on this allowed HTTPRoute.",
    "Server-Sent Events": httproute("sse-route", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /events
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment="Omit timeouts.request for streaming routes; current Tenant policy caps request timeout at 60s when set."),
    "Raw TCP": yaml_block("""# Platform-admin target: TCPRoute and non-HTTP listeners are blocked in Tenant Namespaces.
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: tcp-gateway
  namespace: edge-public-system
spec:
  gatewayClassName: edge-public
  listeners:
    - name: tcp
      port: 9000
      protocol: TCP
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: TCPRoute
---
apiVersion: gateway.networking.k8s.io/v1
kind: TCPRoute
metadata:
  name: tcp-api
  namespace: edge-public-system
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: tcp-gateway
      sectionName: tcp
  rules:
    - backendRefs:
        - group: ""
          kind: Service
          name: tcp-backend
          port: 9000""", ADMIN_COMMENT),
    "UDP": yaml_block("""# Platform-admin target: UDPRoute and UDP listeners are blocked in Tenant Namespaces.
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: udp-gateway
  namespace: edge-public-system
spec:
  gatewayClassName: edge-public
  listeners:
    - name: udp
      port: 9001
      protocol: UDP
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: UDPRoute
---
apiVersion: gateway.networking.k8s.io/v1
kind: UDPRoute
metadata:
  name: udp-api
  namespace: edge-public-system
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: udp-gateway
      sectionName: udp
  rules:
    - backendRefs:
        - group: ""
          kind: Service
          name: udp-backend
          port: 9001""", ADMIN_COMMENT),
    "TLS passthrough": yaml_block("""# Platform-admin target: TLSRoute and TLS passthrough listeners are blocked in Tenant Namespaces.
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: tls-gateway
  namespace: edge-public-system
spec:
  gatewayClassName: edge-public
  listeners:
    - name: tls
      hostname: tls.example.com
      port: 8443
      protocol: TLS
      tls:
        mode: Passthrough
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: TLSRoute
---
apiVersion: gateway.networking.k8s.io/v1
kind: TLSRoute
metadata:
  name: tls-api
  namespace: edge-public-system
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: tls-gateway
      sectionName: tls
  hostnames:
    - tls.example.com
  rules:
    - backendRefs:
        - group: ""
          kind: Service
          name: tls-backend
          port: 8443""", ADMIN_COMMENT),
    "gRPC-JSON transcoding": yaml_block("""# Platform-admin target: Envoy Gateway v1.10.1 supports gRPC-JSON transcoding
# through HTTPRouteFilter referencing a protobuf descriptor ConfigMap.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: HTTPRouteFilter
metadata:
  name: grpc-json
  namespace: edge-public-system
spec:
  grpcJSONTranscoder:
    protoDescriptor:
      valueRef:
        group: ""
        kind: ConfigMap
        name: grpc-descriptor
    services:
      - example.v1.Orders
    convertGRPCStatus: true""", ADMIN_COMMENT),
}

# ---------------------------------------------------------------------------
# Category 3 - Domain and DNS management
# ---------------------------------------------------------------------------
SHARED_ADDR_NOTE = """# Shared Gateway addresses are platform-admin read-only for Tenant users:
# inspect Admin console -> Gateways & egress, or ask a platform administrator.
# In the sandbox shared-public is 172.30.0.200 (replace with your cluster value).
SHARED_ADDR=172.30.0.200
curl -vk --resolve "portal.example.com:443:${SHARED_ADDR}" https://portal.example.com/"""

CATEGORY_3 = {
    "Generated load balancer DNS name": text_block("""**No platform-generated DNS name exists.** Envoy Gateway publishes Gateway `status.addresses` (IP addresses in the sandbox), not hostnames. Teams create their own DNS record pointing at the address. Use a dedicated Gateway to read its address directly:

```bash
ADDR=$(kubectl get gateway web -n retail-prod -o jsonpath='{.status.addresses[0].value}')
echo "$ADDR"
```

For shared Gateways, ask a platform administrator or use Admin console -> Gateways & egress -> Shared Gateways."""),
    "Custom domain": listenerset("portal", "portal.example.com", "retail-prod-portal-tls") + "\n\n" + bash_block(SHARED_ADDR_NOTE),
    "Multiple domains": listenerset("shop", "shop.example.com", "retail-prod-shop-tls") + "\n\nEach ListenerSet carries one exact hostname and its own local TLS Secret; create a matching HTTPRoute per ListenerSet (`sectionName: retail-prod-shop`).",
    "Wildcard domains": yaml_block("""# Platform-admin target: current Kyverno policy rejects wildcard listener
# hostnames in Tenant Namespaces; wildcard certificates are supported separately.
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: wildcard-gateway
  namespace: edge-public-system
spec:
  gatewayClassName: edge-public
  listeners:
    - name: wildcard
      hostname: "*.example.com"
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: platform-wildcard-tls
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute""", "# Platform-admin target only; wildcard ListenerSet hostnames are denied for tenants."),
    "Public DNS zones": no_manifest("Public DNS zones", "ExternalDNS", "No ExternalDNS controller or cloud DNS provider is installed in this repository; teams manage public DNS records at their own provider."),
    "Private DNS zones": no_manifest("Private DNS zones", "ExternalDNS", "No private DNS zone/controller integration exists. Point private DNS records at the private Gateway address through your own DNS provider."),
    "Automatic DNS registration": no_manifest("Automatic DNS registration", "ExternalDNS", "The platform never creates, updates or withdraws DNS records; no ExternalDNS integration is deployed."),
    "Domain ownership validation": bash_block("""# Only the Tenant zone allowlist is enforced by Kyverno; there is no DNS TXT ownership check.
kubectl get namespace retail-prod -o jsonpath='{.metadata.annotations.edge\\.example\\.com/zones}{"\\n"}'
# Output: example.com,corp.example.com"""),
    "DNS delegation per project": bash_block("""# Administrators configure Tenant zones; Tenant users read the derived values.
kubectl get namespace retail-prod -o jsonpath='{.metadata.annotations.edge\\.example\\.com/zones}{"\\n"}'
kubectl get namespace retail-prod -o jsonpath='{.metadata.labels.edge\\.example\\.com/region}{"\\n"}'
# Ask a platform administrator to change edge.example.com/zones on the Tenant.""", "Read-only for Tenant members; Tenant metadata is admin-managed."),
    "Multiple DNS providers": no_manifest("Multiple DNS providers", "ExternalDNS providers", "No DNS provider integrations are deployed; teams use their own DNS providers and can point records at the same Gateway addresses."),
    "TSIG / RFC2136 support": no_manifest("TSIG / RFC2136 support", "ExternalDNS", "No RFC2136/TSIG DNS update integration is implemented."),
    "Domain conflict prevention": bash_block("""# Audit hostnames in the Namespace; Kyverno enforces allowed zones, reserved
# names and listener/route hostname equality, but there is no cluster-wide DNS ledger.
kubectl get listenerset -n retail-prod -o custom-columns='NAME:.metadata.name,LISTENER_HOST:.spec.listeners[*].hostname'
kubectl get httproute -n retail-prod -o custom-columns='NAME:.metadata.name,HOSTS:.spec.hostnames[*],PARENTS:.spec.parentRefs[*].name'"""),
}

# ---------------------------------------------------------------------------
# Category 4 - TLS and certificate management
# ---------------------------------------------------------------------------
ISSUER_CERT = """apiVersion: cert-manager.io/v1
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
  privateKey:
    algorithm: ECDSA
    size: 256
    rotationPolicy: Always
  usages:
    - server auth
    - digital signature
    - key encipherment"""

CATEGORY_4 = {
    "TLS termination": listenerset("portal", "portal.example.com", "retail-prod-portal-tls"),
    "Certificate import": bash_block("""# Create or replace a local TLS Secret directly (Secrets are not exposed by the Portal API).
kubectl create secret tls retail-prod-portal-tls \\
  --cert=portal.crt --key=portal.key -n retail-prod"""),
    "Automatic certificate issuance": yaml_block(ISSUER_CERT),
    "Automatic renewal": yaml_block("""apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: portal-tls
  namespace: retail-prod
spec:
  secretName: retail-prod-portal-tls
  dnsNames:
    - portal.example.com
  duration: 2160h
  renewBefore: 360h
  issuerRef:
    group: cert-manager.io
    kind: Issuer
    name: portal-issuer
  privateKey:
    algorithm: ECDSA
    size: 256
    rotationPolicy: Always""", "cert-manager renews before expiry and updates the same Secret."),
    "Multiple certificates per listener": yaml_block("""# Platform-admin target. Current Kyverno policy requires exactly one local
# certificateRef per team listener; multiple refs/SNI certificates need qualification.
apiVersion: gateway.networking.k8s.io/v1
kind: ListenerSet
metadata:
  name: multi-cert
  namespace: retail-prod
spec:
  parentRef:
    group: gateway.networking.k8s.io
    kind: Gateway
    name: shared-public
    namespace: edge-public-system
  listeners:
    - name: retail-prod-multi-cert
      hostname: portal.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: retail-prod-portal-tls
          - kind: Secret
            name: retail-prod-portal-tls-alt
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute""", "# Platform-admin target only; current Tenant policy requires exactly one certificateRef."),
    "Wildcard certificates": yaml_block("""# A wildcard certificate can be issued by cert-manager and referenced by an exact
# hostname listener; wildcard listener hostnames themselves are denied for tenants.
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: wildcard-tls
  namespace: retail-prod
spec:
  secretName: retail-prod-wildcard-tls
  dnsNames:
    - "*.example.com"
    - "example.com"
  issuerRef:
    group: cert-manager.io
    kind: Issuer
    name: portal-issuer"""),
    "Private CA certificates": yaml_block("""# Team-owned CA Issuer using a team-created Secret (ca.crt + tls.crt/tls.key or ca.key).
apiVersion: cert-manager.io/v1
kind: Issuer
metadata:
  name: team-ca
  namespace: retail-prod
spec:
  ca:
    secretName: team-ca-key-pair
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
    name: team-ca""", "Create team-ca-key-pair first with kubectl in retail-prod."),
    "TLS version restrictions": policy("ClientTrafficPolicy", "shared-public-tls-versions", """  tls:
    minVersion: "1.2"
    maxVersion: "1.3\""""),
    "Cipher suite configuration": policy("ClientTrafficPolicy", "shared-public-ciphers", """  tls:
    minVersion: "1.2"
    maxVersion: "1.2"
    ciphers:
      - ECDHE-ECDSA-AES128-GCM-SHA256
      - ECDHE-RSA-AES128-GCM-SHA256"""),
    "Client mTLS": yaml_block("""# Platform-admin target in edge-public-system. Upload the client CA bundle as
# Secret client-ca (key ca.crt) in the same namespace.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: ClientTrafficPolicy
metadata:
  name: shared-public-mtls
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  tls:
    clientValidation:
      mode: RequireAndVerify
      caCertificateRefs:
        - group: ""
          kind: Secret
          name: client-ca""", ADMIN_COMMENT),
    "Client CA trust management": yaml_block("""# Platform-admin target. Multiple CA bundles are supported via caCertificateRefs.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: ClientTrafficPolicy
metadata:
  name: shared-public-client-ca
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  tls:
    clientValidation:
      mode: RequireAndVerify
      caCertificateRefs:
        - group: ""
          kind: Secret
          name: client-ca-primary
        - group: ""
          kind: Secret
          name: client-ca-partner""", ADMIN_COMMENT),
    "Client certificate forwarding": yaml_block("""# Platform-admin target: forward the verified client certificate details in XFCC.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: ClientTrafficPolicy
metadata:
  name: shared-public-xfcc
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  tls:
    clientValidation:
      mode: RequireAndVerify
      caCertificateRefs:
        - group: ""
          kind: Secret
          name: client-ca
  headers:
    xForwardedClientCert:
      mode: SanitizeSet
      certDetailsToAdd:
        - Subject
        - DNS
        - URI""", ADMIN_COMMENT),
    "Certificate revocation checks": yaml_block("""# Platform-admin target. Store the CRL PEM in a local Secret key named ca.crl.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: ClientTrafficPolicy
metadata:
  name: shared-public-crl
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  tls:
    clientValidation:
      mode: RequireAndVerify
      caCertificateRefs:
        - group: ""
          kind: Secret
          name: client-ca
      crl:
        refs:
          - group: ""
            kind: Secret
            name: client-ca-crl
        onlyVerifyLeafCertificate: true""", ADMIN_COMMENT),
    "Backend HTTPS": backend("portal-origin", "portal.origin.example.net"),
    "Backend certificate validation": backend("staff-origin", "staff.origin.corp.example.net", trust="CA", ca_name="staff-origin-ca"),
    "Backend mTLS": yaml_block("""# Platform-admin target Backend in a platform namespace. Tenant policy 15 allows
# only sni, wellKnownCACertificates, caCertificateRefs and insecureSkipVerify in TLS.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata:
  name: mtls-origin
  namespace: edge-public-system
spec:
  endpoints:
    - fqdn:
        hostname: partner.origin.example.net
        port: 443
  tls:
    sni: partner.origin.example.net
    wellKnownCACertificates: System
    clientCertificateRef:
      group: ""
      kind: Secret
      name: backend-client-cert""", "# Platform-admin target only; create backend-client-cert (tls.crt/tls.key) in edge-public-system."),
    "Custom certificate issuers": yaml_block("""# A local namespaced ACME Issuer is allowed; external cert-manager issuer
# plugins/ClusterIssuers remain platform-admin owned.
apiVersion: cert-manager.io/v1
kind: Issuer
metadata:
  name: portal-acme
  namespace: retail-prod
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: team@example.com
    privateKeySecretRef:
      name: portal-acme-account-key
    solvers:
      - http01:
          ingress:
            ingressClassName: envoy""", "Replace the ACME server/email as appropriate; for DNS-01 configure a solver and credentials via kubectl."),
}

# ---------------------------------------------------------------------------
# Category 5 - Routing and traffic matching
# ---------------------------------------------------------------------------
def route_one(host: str = "portal.example.com", path: str = "/", path_type: str = "PathPrefix", backend: str = "portal-origin", extra_match: str = "", comment: str | None = None, name: str = "shared-main") -> str:
    match = f"""        - path:
            type: {path_type}
            value: {path}
{extra_match}""".rstrip()
    return httproute(name, host, f"""    - matches:
{match}
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: {backend}
          weight: 100""", comment=comment)


CATEGORY_5 = {
    "Host-based routing": route_one(path="/"),
    "Path-based routing": route_one(path="/api"),
    "Exact path matching": route_one(path="/healthz", path_type="Exact"),
    "Prefix matching": route_one(path="/static"),
    "Regex path matching": route_one(name="regex-path-route", path="^/api/v[0-9]+/.*$", path_type="RegularExpression", comment=ROUTE_ADMIN_COMMENT),
    "HTTP method matching": httproute("method-route", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /admin
          method: GET
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment=ROUTE_ADMIN_COMMENT),
    "Header matching": httproute("header-route", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
          headers:
            - name: X-Edge-Canary
              value: "true"
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin-canary
          weight: 100""", comment=ROUTE_ADMIN_COMMENT),
    "Query parameter matching": httproute("query-route", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
          queryParams:
            - name: version
              value: v2
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment=ROUTE_ADMIN_COMMENT),
    "Source IP matching": policy("SecurityPolicy", "shared-public-source-ip", """  authorization:
    defaultAction: Deny
    rules:
      - action: Allow
        principal:
          clientCIDRs:
            - 203.0.113.0/24
            - 2001:db8:1::/48"""),
    "Cookie-based routing": httproute("cookie-route", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
          headers:
            - name: cookie
              type: RegularExpression
              value: ".*session=blue.*"
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment=ROUTE_ADMIN_COMMENT),
    "gRPC service matching": yaml_block("""# Platform-admin target. GRPCRoute is blocked in Tenant Namespaces.
apiVersion: gateway.networking.k8s.io/v1
kind: GRPCRoute
metadata:
  name: orders-grpc
  namespace: edge-public-system
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
      sectionName: platform-public
  hostnames:
    - grpc.edge.example.com
  rules:
    - matches:
        - method:
            service: example.v1.Orders
      backendRefs:
        - group: ""
          kind: Service
          name: orders-grpc
          port: 50051""", "# Platform-admin target; GRPCRoute is denied in Tenant Namespaces."),
    "gRPC method matching": yaml_block("""# Platform-admin target. GRPCRoute is blocked in Tenant Namespaces.
apiVersion: gateway.networking.k8s.io/v1
kind: GRPCRoute
metadata:
  name: orders-grpc-method
  namespace: edge-public-system
spec:
  parentRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
      sectionName: platform-public
  hostnames:
    - grpc.edge.example.com
  rules:
    - matches:
        - method:
            service: example.v1.Orders
            method: GetOrder
      backendRefs:
        - group: ""
          kind: Service
          name: orders-grpc
          port: 50051""", "# Platform-admin target; GRPCRoute is denied in Tenant Namespaces."),
    "Combined matching conditions": httproute("combined-route", "portal.example.com", """    - matches:
        - path:
            type: Exact
            value: /healthz
        - path:
            type: PathPrefix
            value: /api
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment="Multiple path matches are allowed; header/query/method matches require platform qualification."),
    "Default backend": route_one(path="/"),
    "Weighted routing": httproute("shared-main", "portal.example.com", """    - matches:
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
          weight: 10"""),
    "Canary routing": httproute("canary-route", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 95
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin-canary
          weight: 5"""),
    "Blue/green routing": httproute("bluegreen-route", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment="Cut over by editing the route to reference portal-origin-canary (or swap weights) and verify before deleting the old backend."),
    "Traffic mirroring": httproute("mirror-route", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      filters:
        - type: RequestMirror
          requestMirror:
            backendRef:
              group: gateway.envoyproxy.io
              kind: Backend
              name: portal-origin-canary
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment=ROUTE_ADMIN_COMMENT),
    "Metadata-driven routing": no_manifest("Metadata-driven routing", "Custom Envoy extension", "No metadata-based router or ext_proc route-selection controller is deployed. Use header/path routing as a simpler alternative or qualify an extension."),
    "Dynamic endpoint selection": yaml_block("""# Platform-admin target: Envoy Gateway supports header-based endpoint override via
# BackendTrafficPolicy. This is not enabled for Tenant self-service.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: BackendTrafficPolicy
metadata:
  name: shared-public-endpoint-override
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  loadBalancer:
    type: RoundRobin
    endpointOverride:
      extractFrom:
        - header: x-endpoint-override""", ADMIN_COMMENT),
}

# ---------------------------------------------------------------------------
# Category 6 - Request and response manipulation
# ---------------------------------------------------------------------------
CATEGORY_6 = {
    "HTTP-to-HTTPS redirect": httproute("https-redirect", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      filters:
        - type: RequestRedirect
          requestRedirect:
            scheme: https
            port: 443
            statusCode: 301""", comment=ROUTE_ADMIN_COMMENT),
    "Host redirect": httproute("host-redirect", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      filters:
        - type: RequestRedirect
          requestRedirect:
            hostname: www.example.com
            statusCode: 301""", comment=ROUTE_ADMIN_COMMENT),
    "Path redirect": httproute("path-redirect", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /old
      filters:
        - type: RequestRedirect
          requestRedirect:
            path:
              type: ReplaceFullPath
              replaceFullPath: /new
            statusCode: 302""", comment=ROUTE_ADMIN_COMMENT),
    "URL rewrite": httproute("url-rewrite", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /api
      filters:
        - type: URLRewrite
          urlRewrite:
            path:
              type: ReplacePrefixMatch
              replacePrefixMatch: /v2
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment=ROUTE_ADMIN_COMMENT),
    "Host rewrite": httproute("host-rewrite", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      filters:
        - type: URLRewrite
          urlRewrite:
            hostname: portal.origin.example.net
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment=ROUTE_ADMIN_COMMENT),
    "Regex URL rewrite": yaml_block("""# Platform-admin target: HTTPRouteFilter with regex path rewrite attached via ExtensionRef.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: HTTPRouteFilter
metadata:
  name: regex-rewrite
  namespace: retail-prod
spec:
  urlRewrite:
    path:
      type: ReplaceRegexMatch
      replaceRegexMatch:
        pattern: "^/service/([^/]+)(/.*)$"
        substitution: "\\\\2/instance/\\\\1"
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: regex-route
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
            value: /service
      filters:
        - type: ExtensionRef
          extensionRef:
            group: gateway.envoyproxy.io
            kind: HTTPRouteFilter
            name: regex-rewrite
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", ROUTE_ADMIN_COMMENT),
    "Fixed response": yaml_block("""# Platform-admin target: HTTPRouteFilter DirectResponse attached with ExtensionRef.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: HTTPRouteFilter
metadata:
  name: frozen-response
  namespace: retail-prod
spec:
  directResponse:
    statusCode: 503
    contentType: text/plain
    body:
      type: Inline
      inline: "Service temporarily unavailable\\n"
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: frozen-route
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
        - type: ExtensionRef
          extensionRef:
            group: gateway.envoyproxy.io
            kind: HTTPRouteFilter
            name: frozen-response
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", ROUTE_ADMIN_COMMENT),
    "Custom maintenance page": yaml_block("""# Platform-admin target: direct HTML response from an HTTPRouteFilter.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: HTTPRouteFilter
metadata:
  name: maintenance-page
  namespace: retail-prod
spec:
  directResponse:
    statusCode: 503
    contentType: text/html
    body:
      type: Inline
      inline: "<html><body><h1>Maintenance in progress</h1></body></html>"
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: maintenance-route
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
        - type: ExtensionRef
          extensionRef:
            group: gateway.envoyproxy.io
            kind: HTTPRouteFilter
            name: maintenance-page
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", ROUTE_ADMIN_COMMENT),
    "Arbitrary request header injection": httproute("header-injection", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      filters:
        - type: RequestHeaderModifier
          requestHeaderModifier:
            set:
              - name: X-Edge-Route
                value: portal
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment=ROUTE_ADMIN_COMMENT),
    "Remove request headers": httproute("header-remove", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      filters:
        - type: RequestHeaderModifier
          requestHeaderModifier:
            remove:
              - X-Internal-Debug
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment=ROUTE_ADMIN_COMMENT),
    "Dynamic header values": httproute("dynamic-header", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      filters:
        - type: RequestHeaderModifier
          requestHeaderModifier:
            set:
              - name: X-Forwarded-Host
                value: "%REQ(:AUTHORITY)%"
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment=ROUTE_ADMIN_COMMENT + "\n# Envoy command operators such as %REQ(:AUTHORITY)% are expanded by Envoy."),
    "Response header injection": httproute("response-header", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      filters:
        - type: ResponseHeaderModifier
          responseHeaderModifier:
            set:
              - name: X-Edge-Route
                value: portal
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment=ROUTE_ADMIN_COMMENT),
    "Arbitrary response header removal": httproute("response-header-remove", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      filters:
        - type: ResponseHeaderModifier
          responseHeaderModifier:
            remove:
              - Server
              - X-Powered-By
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment=ROUTE_ADMIN_COMMENT),
    "Custom backend error pages": policy("BackendTrafficPolicy", "shared-public-error-pages", """  responseOverride:
    - match:
        statusCodes:
          - type: Range
            range:
              start: 500
              end: 599
      response:
        statusCode: 503
        contentType: text/html
        body:
          type: Inline
          inline: "<html><body><h1>Temporary error</h1></body></html>\""""),
    "Replace backend response code/body": policy("BackendTrafficPolicy", "shared-public-response-replace", """  responseOverride:
    - match:
        statusCodes:
          - type: Value
            value: 404
      response:
        statusCode: 200
        contentType: application/json
        body:
          type: Inline
          inline: '{"message":"not found","source":"gateway"}'"""),
    "Response compression": policy("BackendTrafficPolicy", "shared-public-compression", """  compressor:
    - type: Gzip
      gzip: {}
    - type: Brotli
      brotli: {}"""),
    "Request body transformation": no_manifest("Request body transformation", "ext_proc / WASM", "No ext_proc or WASM body-transforming service is deployed; Envoy Gateway can attach one through EnvoyExtensionPolicy after platform qualification."),
    "Response body transformation": no_manifest("Response body transformation", "ext_proc / WASM", "No ext_proc/WASM response processor is deployed in this repository; requires a platform-managed extension service."),
    "JSON/XML conversion": no_manifest("JSON/XML conversion", "External processor", "No JSON/XML conversion processor is deployed; use an ext_proc/WASM service managed by the platform."),
}

# ---------------------------------------------------------------------------
# Category 7 - Target group and backend management
# ---------------------------------------------------------------------------
CATEGORY_7 = {
    "Create backend group": backend("portal-origin", "portal.origin.example.net"),
    "Register IP targets": yaml_block("""# Platform-admin target only: Tenant Kyverno policy 15 allows exactly one FQDN
# endpoint and rejects raw IP endpoints in Tenant Namespaces.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata:
  name: legacy-ip-origin
  namespace: edge-public-system
spec:
  endpoints:
    - ip:
        address: 203.0.113.10
        port: 443
  tls:
    sni: legacy.origin.example.net
    wellKnownCACertificates: System""", "# Platform-admin target; raw IP targets are not permitted in Tenant Namespaces."),
    "Remove IP targets": bash_block("""# Platform-admin workflow: update all routes to a replacement Backend first,
# then delete the obsolete IP Backend in the platform namespace.
kubectl delete backend legacy-ip-origin -n edge-public-system --ignore-not-found""", "Tenant Backends are immutable and cannot use raw IP endpoints; remove stale IP targets as a platform review change."),
    "FQDN targets": backend("portal-origin", "portal.origin.example.net"),
    "DNS-based discovery": backend("dns-origin", "dynamic.origin.example.net", comment="Envoy resolves the FQDN via cluster DNS; Backend policy allows one static FQDN endpoint (no DynamicResolver)."),
    "Multiple backend ports": backend("checkout-origin-alt", "checkout.origin.example.net", port=8443, comment="One port per Backend; use multiple Backend resources and weighted refs for multiple ports."),
    "External VM targets": backend("vm-origin", "vm.origin.corp.example.net", trust="CA"),
    "On-premise targets": backend("onprem-origin", "onprem.origin.corp.example.net", trust="CA"),
    "Multi-cloud targets": backend("cloud-origin", "cloud.origin.example.net"),
    "External Kubernetes services": backend("eks-origin", "ingress.origin.example.net"),
    "Backend protocol selection": yaml_block("""# Platform-admin target: appProtocols is not in the Tenant Backend allowlist (Kyverno 15).
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata:
  name: ws-origin
  namespace: edge-public-system
spec:
  endpoints:
    - fqdn:
        hostname: ws.origin.example.net
        port: 443
  appProtocols:
    - gateway.envoyproxy.io/wss
  tls:
    sni: ws.origin.example.net
    wellKnownCACertificates: System""", "# Platform-admin target; Tenant policy allows only type/endpoints/tls fields."),
    "Backend host override": httproute("host-override", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      filters:
        - type: URLRewrite
          urlRewrite:
            hostname: portal.origin.example.net
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment=ROUTE_ADMIN_COMMENT),
    "Backend SNI configuration": backend("sni-origin", "sni.origin.example.net", comment="Tenant policy requires tls.sni to equal the endpoint FQDN."),
    "Target health visibility": bash_block("""kubectl get backend portal-origin -n retail-prod -o jsonpath='{.status.conditions}{"\\n"}'
kubectl get events -n retail-prod --sort-by=.lastTimestamp
# Deeper Envoy target health metrics require the platform observability pipeline.""", "Works for a Tenant user (read-only Backend status/events)."),
    "Backend sharing between routes": yaml_block("""apiVersion: gateway.networking.k8s.io/v1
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
            value: /api
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: secondary-route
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
            value: /assets
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100"""),
    "Lambda targets": no_manifest("Lambda targets", "Additional integration", "Envoy Gateway Backends support FQDN/IP/Service endpoints, not AWS Lambda invocation; an external adapter or Lambda Function URL as an HTTPS FQDN would be required."),
}

# ---------------------------------------------------------------------------
# Category 8 - Load balancing algorithms
# ---------------------------------------------------------------------------
CATEGORY_8 = {
    "Round robin": httproute("round-robin-route", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin-canary
          weight: 100""", comment="Default Envoy round-robin across the weighted Backend targets; no BackendTrafficPolicy required."),
    "Least requests": policy("BackendTrafficPolicy", "shared-public-least-request", """  loadBalancer:
    type: LeastRequest"""),
    "Random balancing": policy("BackendTrafficPolicy", "shared-public-random", """  loadBalancer:
    type: Random"""),
    "Weighted backend groups": httproute("shared-main", "portal.example.com", """    - matches:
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
          weight: 10"""),
    "Weighted individual endpoints": text_block("""**Limited:** Backend has exactly one endpoint under current Kyverno policy, so per-endpoint weights cannot be expressed inside one Backend. Use HTTPRoute `backendRefs[].weight` across multiple Backends (both in the same Namespace) to approximate weighted targets."""),
    "Consistent hashing": policy("BackendTrafficPolicy", "shared-public-consistent-hash", """  loadBalancer:
    type: ConsistentHash
    consistentHash:
      type: Headers
      headers:
        - name: x-user-id"""),
    "Source IP hashing": policy("BackendTrafficPolicy", "shared-public-source-hash", """  loadBalancer:
    type: ConsistentHash
    consistentHash:
      type: SourceIP"""),
    "Header-based hashing": policy("BackendTrafficPolicy", "shared-public-header-hash", """  loadBalancer:
    type: ConsistentHash
    consistentHash:
      type: Headers
      headers:
        - name: x-tenant-id
        - name: x-session-id"""),
    "Cookie-based session affinity": policy("BackendTrafficPolicy", "shared-public-cookie-affinity", """  loadBalancer:
    type: ConsistentHash
    consistentHash:
      type: Cookie
      cookie:
        name: edge-session
        ttl: 1h"""),
    "Slow start": policy("BackendTrafficPolicy", "shared-public-slow-start", """  loadBalancer:
    type: LeastRequest
    slowStart:
      window: 30s"""),
    "Cross-zone balancing": policy("BackendTrafficPolicy", "shared-public-cross-zone", """  loadBalancer:
    type: RoundRobin
    zoneAware:
      preferLocal:
        percentageEnabled: 100
        minEndpointsThreshold: 2"""),
    "Zone-aware routing": policy("BackendTrafficPolicy", "shared-public-zone-aware", """  loadBalancer:
    type: RoundRobin
    zoneAware:
      weightedZones:
        - zone: zone-a
          weight: 70
        - zone: zone-b
          weight: 30"""),
    "Priority-based failover": yaml_block("""# Platform-admin target: attach an HTTPRouteFilter BackendPriority via backendRef filters.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: HTTPRouteFilter
metadata:
  name: primary-priority
  namespace: retail-prod
spec:
  backendPriority: 0
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: priority-route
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
          weight: 100
          filters:
            - type: ExtensionRef
              extensionRef:
                group: gateway.envoyproxy.io
                kind: HTTPRouteFilter
                name: primary-priority
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin-canary
          weight: 100""", ROUTE_ADMIN_COMMENT),
    "Load-aware balancing": policy("BackendTrafficPolicy", "shared-public-load-aware", """  loadBalancer:
    type: BackendUtilization
    backendUtilization:
      blackoutPeriod: 10s""", comment=ADMIN_COMMENT + "\n# Requires backends that emit ORCA load metrics."),
}

# ---------------------------------------------------------------------------
# Category 9 - Health checking and resilience
# ---------------------------------------------------------------------------
def active_hc(*, interval: str = "5s", timeout: str = "2s", unhealthy: int = 3, healthy: int = 2, kind: str = "HTTP", path: str = "/healthz", protocol: str | None = None, expected: list[int] | None = None, overrides_port: int | None = None) -> str:
    lines = ["  healthCheck:", "    active:", f"      type: {kind}"]
    if kind == "HTTP":
        lines.append("      http:")
        lines.append(f"        path: {path}")
        if protocol:
            lines.append(f"        protocol: {protocol}")
        if expected:
            lines.append("        expectedStatuses: [" + ", ".join(str(x) for x in expected) + "]")
    elif kind == "GRPC":
        lines.append("      grpc:")
        lines.append('        service: ""')
    else:
        lines.append("      tcp: {}")
    lines += [
        f"      timeout: {timeout}",
        f"      interval: {interval}",
        f"      unhealthyThreshold: {unhealthy}",
        f"      healthyThreshold: {healthy}",
    ]
    if overrides_port:
        lines += ["      overrides:", f"        port: {overrides_port}"]
    return "\n".join(lines)


CATEGORY_9 = {
    "HTTP health checks": policy("BackendTrafficPolicy", "shared-public-http-hc", active_hc()),
    "HTTPS health checks": policy("BackendTrafficPolicy", "shared-public-https-hc", active_hc(protocol="HTTP1"), comment=ADMIN_COMMENT + "\n# HTTPS is determined by the Backend TLS transport; ActiveHealthCheck.type has no HTTPS enum."),
    "gRPC health checks": policy("BackendTrafficPolicy", "shared-public-grpc-hc", active_hc(kind="GRPC")),
    "TCP health checks": policy("BackendTrafficPolicy", "shared-public-tcp-hc", active_hc(kind="TCP")),
    "Custom health check path": policy("BackendTrafficPolicy", "shared-public-hc-path", active_hc(path="/readyz")),
    "Custom health check port": policy("BackendTrafficPolicy", "shared-public-hc-port", active_hc(overrides_port=8443)),
    "Health check interval": policy("BackendTrafficPolicy", "shared-public-hc-interval", active_hc(interval="10s")),
    "Healthy/unhealthy thresholds": policy("BackendTrafficPolicy", "shared-public-hc-thresholds", active_hc(unhealthy=5, healthy=3)),
    "Expected response status": policy("BackendTrafficPolicy", "shared-public-hc-status", active_hc(expected=[200, 204])),
    "Custom health check headers": no_manifest("Custom health check headers", "BackendTrafficPolicy", "Envoy Gateway v1.10.1 HTTPActiveHealthChecker supports path, hostname, method, protocol, statuses and payloads, but not custom HTTP headers. A platform EnvoyPatchPolicy or extension is required; Tenant policy also denies BackendTrafficPolicy."),
    "Passive health checks": policy("BackendTrafficPolicy", "shared-public-passive-hc", """  healthCheck:
    passive:
      splitExternalLocalOriginErrors: true
      interval: 10s
      consecutive5XxErrors: 5
      baseEjectionTime: 30s
      maxEjectionPercent: 50"""),
    "Automatic endpoint ejection": policy("BackendTrafficPolicy", "shared-public-ejection", """  healthCheck:
    passive:
      consecutiveGatewayErrors: 3
      baseEjectionTime: 30s
      maxEjectionPercent: 100"""),
    "Failure threshold policies": policy("BackendTrafficPolicy", "shared-public-passive-thresholds", """  healthCheck:
    passive:
      splitExternalLocalOriginErrors: true
      consecutiveLocalOriginFailures: 3
      consecutive5XxErrors: 5
      maxEjectionPercent: 50"""),
    "Target draining": yaml_block("""# Platform-admin target in envoy-gateway-system: tune Envoy proxy drain timing.
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: EnvoyProxy
metadata:
  name: public-profile
  namespace: envoy-gateway-system
spec:
  shutdown:
    drainTimeout: 30s
    minDrainDuration: 5s
    healthCheckFailureDelay: 3s""", "# Platform-admin target configuration; the shipped profiles keep Envoy defaults."),
    "Configurable fail-open/fail-closed": policy("BackendTrafficPolicy", "shared-public-panic-threshold", """  healthCheck:
    panicThreshold: 50
    active:
      type: HTTP
      http:
        path: /healthz
      timeout: 2s
      interval: 5s
      unhealthyThreshold: 3
      healthyThreshold: 2
  loadBalancer:
    type: RoundRobin
    zoneAware:
      preferLocal:
        failTrafficOnPanic: false""", comment=ADMIN_COMMENT + "\n# failTrafficOnPanic=false is fail-open (route to all endpoints in panic); set true for fail-closed."),
    "Automatic retries": policy("BackendTrafficPolicy", "shared-public-retries", """  retry:
    numRetries: 2
    retryOn:
      triggers:
        - 5xx
        - connect-failure"""),
    "Retry conditions": policy("BackendTrafficPolicy", "shared-public-retry-conditions", """  retry:
    numRetries: 3
    retryOn:
      triggers:
        - retriable-status-codes
        - reset-before-request
      httpStatusCodes:
        - 429
        - 503"""),
    "Per-attempt timeout": policy("BackendTrafficPolicy", "shared-public-retry-timeout", """  retry:
    numRetries: 2
    perRetry:
      timeout: 2s
    retryOn:
      triggers:
        - 5xx"""),
    "Retry backoff": policy("BackendTrafficPolicy", "shared-public-retry-backoff", """  retry:
    numRetries: 3
    perRetry:
      timeout: 2s
      backOff:
        baseInterval: 100ms
        maxInterval: 1s"""),
    "Circuit breaking": policy("BackendTrafficPolicy", "shared-public-circuit-breaker", """  circuitBreaker:
    maxConnections: 1024
    maxPendingRequests: 1024
    maxParallelRequests: 1024
    maxParallelRetries: 3"""),
    "Pending request limits": policy("BackendTrafficPolicy", "shared-public-pending-limit", """  circuitBreaker:
    maxPendingRequests: 100"""),
    "Concurrent request protection": policy("BackendTrafficPolicy", "shared-public-parallel-limit", """  circuitBreaker:
    maxParallelRequests: 100
    maxConnections: 256"""),
    "Graceful proxy shutdown": bash_block("""# Deleting a dedicated Gateway triggers Envoy Gateway's proxy shutdown/drain.
# Remove routes/DNS first, then delete the Gateway and confirm removal.
kubectl delete gateway web -n retail-prod --wait=true
kubectl get gateway -n retail-prod"""),
    "Availability zone evacuation": no_manifest("Availability zone evacuation", "Platform controller", "No zonal-shift/evacuation controller is deployed. In a multi-zone cluster, platform admins can cordon/drain nodes and rely on Gateway/Envoy disruption budgets."),
    "Fault injection": policy("BackendTrafficPolicy", "shared-public-fault-injection", """  faultInjection:
    delay:
      fixedDelay: 500ms
      percentage: 10
    abort:
      httpStatus: 503
      percentage: 5"""),
}

# ---------------------------------------------------------------------------
# Category 10 - Authentication and authorization
# ---------------------------------------------------------------------------
OIDC_SECRET = """apiVersion: v1
kind: Secret
metadata:
  name: shared-public-oidc-client
  namespace: edge-public-system
type: Opaque
stringData:
  client-id: edge-portal
  client-secret: replace-me"""

JWT_PROVIDER = """      - name: keycloak
        issuer: https://keycloak.example.com/realms/customers
        remoteJWKS:
          uri: https://keycloak.example.com/realms/customers/protocol/openid-connect/certs"""

CATEGORY_10 = {
    "OIDC authentication": yaml_block(OIDC_SECRET + """
---
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: shared-public-oidc
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  oidc:
    provider:
      issuer: https://keycloak.example.com/realms/customers
    clientIDRef:
      group: ""
      kind: Secret
      name: shared-public-oidc-client
    clientSecret:
      group: ""
      kind: Secret
      name: shared-public-oidc-client
    redirectURL: https://portal.example.com/oauth2/callback
    logoutPath: /logout""", ADMIN_COMMENT + "\n# Platform OIDC session auth (Portal Keycloak sign-in) is separate from this Gateway OIDC policy."),
    "Cognito authentication": yaml_block("""apiVersion: v1
kind: Secret
metadata:
  name: shared-public-cognito-client
  namespace: edge-public-system
type: Opaque
stringData:
  client-id: replace-with-cognito-app-client-id
  client-secret: replace-with-cognito-app-client-secret
---
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: shared-public-cognito
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  oidc:
    provider:
      issuer: https://cognito-idp.eu-west-1.amazonaws.com/eu-west-1_demo
    clientIDRef:
      group: ""
      kind: Secret
      name: shared-public-cognito-client
    clientSecret:
      group: ""
      kind: Secret
      name: shared-public-cognito-client
    redirectURL: https://portal.example.com/oauth2/callback
    logoutPath: /logout""", ADMIN_COMMENT + "\n# Register https://portal.example.com/oauth2/callback on the Cognito app client."),
    "JWT validation": policy("SecurityPolicy", "shared-public-jwt", f"""  jwt:
    providers:
{JWT_PROVIDER}
        audiences:
          - edge-api
        claimToHeaders:
          - header: x-auth-user
            claim: preferred_username"""),
    "Issuer validation": policy("SecurityPolicy", "shared-public-jwt-issuer", f"""  jwt:
    providers:
{JWT_PROVIDER}"""),
    "Audience validation": policy("SecurityPolicy", "shared-public-jwt-audience", f"""  jwt:
    providers:
{JWT_PROVIDER}
        audiences:
          - edge-api
          - edge-portal"""),
    "JWKS retrieval": policy("SecurityPolicy", "shared-public-jwks", """  jwt:
    providers:
      - name: keycloak
        issuer: https://keycloak.example.com/realms/customers
        remoteJWKS:
          uri: https://keycloak.example.com/realms/customers/protocol/openid-connect/certs
          cacheDuration: 300s
          failedRefetchDuration: 5s"""),
    "JWT claim restrictions": policy("SecurityPolicy", "shared-public-jwt-claims", f"""  jwt:
    providers:
{JWT_PROVIDER}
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
                values:
                  - edge-admin"""),
    "JWT claims to headers": policy("SecurityPolicy", "shared-public-jwt-headers", f"""  jwt:
    providers:
{JWT_PROVIDER}
        claimToHeaders:
          - header: x-auth-user
            claim: preferred_username
          - header: x-auth-tenant
            claimPath:
              - https://example.com/claims/tenant"""),
    "API key authentication": yaml_block("""apiVersion: v1
kind: Secret
metadata:
  name: shared-public-api-clients
  namespace: edge-public-system
type: Opaque
stringData:
  partner-a: replace-with-api-key
---
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: shared-public-api-key
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  apiKeyAuth:
    credentialRefs:
      - group: ""
        kind: Secret
        name: shared-public-api-clients
    extractFrom:
      - headers:
          - x-api-key
    forwardClientIDHeader: x-client-id
    sanitize: true""", ADMIN_COMMENT + "\n# API key Secret entries map client IDs (keys) to API keys (values); here the client ID is partner-a."),
    "Basic authentication": yaml_block("""apiVersion: v1
kind: Secret
metadata:
  name: shared-public-htpasswd
  namespace: edge-public-system
type: Opaque
stringData:
  .htpasswd: "partner:{SHA}replace-with-sha1-hash="
---
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: shared-public-basic-auth
  namespace: edge-public-system
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: Gateway
      name: shared-public
  basicAuth:
    users:
      group: ""
      kind: Secret
      name: shared-public-htpasswd
    forwardUsernameHeader: x-auth-user""", ADMIN_COMMENT),
    "Header-based authorization": policy("SecurityPolicy", "shared-public-header-authz", """  authorization:
    defaultAction: Deny
    rules:
      - action: Allow
        principal:
          headers:
            - name: x-auth-user
              values:
                - partner-a"""),
    "JWT role-based authorization": policy("SecurityPolicy", "shared-public-jwt-roles", f"""  jwt:
    providers:
{JWT_PROVIDER}
  authorization:
    defaultAction: Deny
    rules:
      - action: Allow
        principal:
          jwt:
            provider: keycloak
            scopes:
              - orders.read"""),
    "External HTTP authorization": policy("SecurityPolicy", "shared-public-extauth-http", """  extAuth:
    http:
      backendRef:
        group: ""
        kind: Service
        name: external-authz
        port: 8080
      path: /auth
    timeout: 2s
    failOpen: false""", comment=ADMIN_COMMENT + "\n# Requires an external HTTP authorization Service in edge-public-system."),
    "External gRPC authorization": policy("SecurityPolicy", "shared-public-extauth-grpc", """  extAuth:
    grpc:
      backendRef:
        group: ""
        kind: Service
        name: external-authz-grpc
        port: 9000
    timeout: 2s
    failOpen: false""", comment=ADMIN_COMMENT + "\n# Requires an external gRPC authorization Service in edge-public-system."),
    "Custom session validation": policy("SecurityPolicy", "shared-public-session-authz", """  extAuth:
    http:
      backendRef:
        group: ""
        kind: Service
        name: session-validator
        port: 8080
      path: /validate-session
    headersToExtAuth:
      - cookie
    failOpen: false""", comment=ADMIN_COMMENT + "\n# The external service validates the application session cookie and returns allow/deny."),
    "OAuth token introspection": policy("SecurityPolicy", "shared-public-introspection", """  extAuth:
    http:
      backendRef:
        group: ""
        kind: Service
        name: token-introspector
        port: 8080
      path: /oauth2/introspect
    headersToExtAuth:
      - authorization
    timeout: 3s
    failOpen: false""", comment=ADMIN_COMMENT + "\n# The external service performs RFC 7662 introspection with the caller's bearer token."),
    "Optional authentication": policy("SecurityPolicy", "shared-public-jwt-optional", f"""  jwt:
    optional: true
    providers:
{JWT_PROVIDER}
        audiences:
          - edge-api""", comment=ADMIN_COMMENT + "\n# Missing bearer token is allowed; a present but invalid token is still rejected."),
    "Machine-to-machine authentication": policy("SecurityPolicy", "shared-public-m2m", f"""  jwt:
    providers:
{JWT_PROVIDER}
        audiences:
          - edge-api
  authorization:
    defaultAction: Deny
    rules:
      - action: Allow
        principal:
          jwt:
            provider: keycloak
            scopes:
              - orders.write""", comment=ADMIN_COMMENT + "\n# OAuth2 client-credentials access tokens are validated as JWTs with scope checks."),
    "Identity-based routing": policy("SecurityPolicy", "shared-public-identity-headers", f"""  jwt:
    providers:
{JWT_PROVIDER}
        claimToHeaders:
          - header: x-auth-tenant
            claim: tenant
        recomputeRoute: true""", comment=ADMIN_COMMENT + "\n# Target only: pair with a platform-managed HTTPRoute header match on x-auth-tenant; header matches are blocked for tenants."),
}

# ---------------------------------------------------------------------------
# Category 11 - WAF and application security
# ---------------------------------------------------------------------------
CATEGORY_11 = {
    "Web Application Firewall": no_manifest("Web Application Firewall", "Coraza", "Coraza/OWASP CRS is not deployed and no WAF policy CRD exists; EnvoyExtensionPolicy/WASM is blocked for Tenant self-service."),
    "Managed security rules": no_manifest("Managed security rules", "OWASP CRS", "No Coraza/CRS rule bundle or WAF engine is installed in this repository."),
    "Custom WAF rules": no_manifest("Custom WAF rules", "Coraza SecLang", "No Coraza SecLang rule engine/policy integration exists in this repository."),
    "SQL injection protection": no_manifest("SQL injection protection", "Coraza", "No WAF/CRS engine is deployed; this is a roadmap capability."),
    "XSS protection": no_manifest("XSS protection", "Coraza", "No WAF/CRS engine is deployed; this is a roadmap capability."),
    "Path traversal protection": no_manifest("Path traversal protection", "Coraza", "No WAF/CRS engine is deployed; built-in Envoy path normalization is the only current control."),
    "Request body inspection": no_manifest("Request body inspection", "Coraza", "No WAF or body-inspection service is deployed."),
    "Response body inspection": no_manifest("Response body inspection", "Coraza / ext_proc", "No response-body inspection processor is deployed."),
    "Detection-only mode": no_manifest("Detection-only mode", "Coraza", "No WAF engine exists to run in count/detection mode."),
    "Per-route rule exceptions": no_manifest("Per-route rule exceptions", "WAFPolicy", "No WAF policy CRD/engine exists in this repository."),
    "IP reputation": no_manifest("IP reputation", "CrowdSec", "No CrowdSec/IP reputation integration is deployed."),
    "IP allowlist/denylist": policy("SecurityPolicy", "shared-public-ip-allowlist", """  authorization:
    defaultAction: Deny
    rules:
      - action: Allow
        principal:
          clientCIDRs:
            - 203.0.113.0/24
            - 198.51.100.0/24"""),
    "Country filtering": policy("SecurityPolicy", "shared-public-geo-deny", """  authorization:
    defaultAction: Allow
    rules:
      - action: Deny
        principal:
          clientIPGeoLocations:
            - country: RU
            - country: KP""", comment=ADMIN_COMMENT + "\n# Target only: requires a platform GeoIP database/extension; not deployed in the sandbox."),
    "Bot management": no_manifest("Bot management", "External bot protection service", "No bot-management provider integration is deployed."),
    "CAPTCHA/challenge": no_manifest("CAPTCHA/challenge", "External protection service", "No CAPTCHA/challenge provider integration is deployed."),
    "DDoS mitigation": no_manifest("DDoS mitigation", "Network/edge provider", "DDoS protection is a network/edge provider concern; no integration is implemented in this repository."),
    "HTTP desync protection": bash_block("""# Envoy's HTTP/1.1 codec rejects malformed/ambiguous headers by default; there is
# no tenant-facing toggle. Verify against your Gateway address with curl.
curl -sk --http1.1 --resolve portal.example.com:443:172.30.0.200 \\
  -o /dev/null -w '%{http_code}\\n' https://portal.example.com/"""),
    "Request header validation": policy("ClientTrafficPolicy", "shared-public-header-validation", """  headers:
    withUnderscoresAction: RejectRequest
    maxRequestHeaderLimit: 60Ki"""),
    "HTTP path normalization": policy("ClientTrafficPolicy", "shared-public-path-normalization", """  path:
    escapedSlashesAction: RejectRequest
    disableMergeSlashes: true"""),
    "CORS": policy("SecurityPolicy", "shared-public-cors", """  cors:
    allowOrigins:
      - https://portal.example.com
    allowMethods:
      - GET
      - POST
      - OPTIONS
    allowHeaders:
      - Authorization
      - Content-Type"""),
    "CSRF protection": policy("SecurityPolicy", "shared-public-csrf", """  csrf:
    additionalOrigins:
      - https://portal.example.com"""),
    "Security response headers": policy("ClientTrafficPolicy", "shared-public-security-headers", """  headers:
    lateResponseHeaders:
      set:
        - name: X-Content-Type-Options
          value: nosniff
        - name: X-Frame-Options
          value: DENY
        - name: Referrer-Policy
          value: strict-origin-when-cross-origin"""),
    "Content Security Policy": policy("ClientTrafficPolicy", "shared-public-csp", '''  headers:
    lateResponseHeaders:
      set:
        - name: Content-Security-Policy
          value: "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'"'''),
    "HSTS": policy("ClientTrafficPolicy", "shared-public-hsts", '''  headers:
    lateResponseHeaders:
      set:
        - name: Strict-Transport-Security
          value: "max-age=31536000; includeSubDomains"'''),
    "Sensitive data redaction": no_manifest("Sensitive data redaction", "ext_proc", "No response/request redaction processor is deployed; requires a platform ext_proc/WASM service."),
    "API schema validation": no_manifest("API schema validation", "Custom processor", "No API schema validation processor or OpenAPI integration is deployed."),
}

# ---------------------------------------------------------------------------
# Category 12 - Rate limiting and traffic protection
# ---------------------------------------------------------------------------
def local_rl(name: str, rules_yaml: str, comment: str | None = ADMIN_COMMENT) -> str:
    return policy("BackendTrafficPolicy", name, f"""  rateLimit:
    local:
      rules:
{rules_yaml.strip(chr(10))}""", comment=comment)


CATEGORY_12 = {
    "Requests per second limit": local_rl("shared-public-rps", """        - limit:
            requests: 100
            unit: Second"""),
    "Per-IP rate limit": local_rl("shared-public-per-ip", """        - clientSelectors:
            - sourceCIDR:
                type: Distinct
                value: 0.0.0.0/0
          limit:
            requests: 20
            unit: Minute""", comment=ADMIN_COMMENT + "\n# Local per-Envoy-proxy buckets; global per-IP limits need the Redis rate-limit service."),
    "Per-domain rate limit": no_manifest("Per-domain rate limit", "RateLimit", "Envoy Gateway local rate-limit selectors support paths, methods, headers, query params and source CIDRs, not a hostname/domain selector. Use per-route or per-header limits, or a custom ext_proc/global service; Redis is not deployed."),
    "Per-route rate limit": local_rl("shared-public-per-route", """        - clientSelectors:
            - path:
                type: PathPrefix
                value: /api
          limit:
            requests: 50
            unit: Minute"""),
    "Per-user rate limit": local_rl("shared-public-per-user", """        - clientSelectors:
            - headers:
                - name: x-auth-user
                  type: Distinct
          limit:
            requests: 60
            unit: Minute""", comment=ADMIN_COMMENT + "\n# Requires a trusted identity header (for example from JWT claimToHeaders); do not accept untrusted client headers."),
    "Per-API-key rate limit": local_rl("shared-public-per-api-key", """        - clientSelectors:
            - headers:
                - name: x-api-key
                  type: Distinct
          limit:
            requests: 100
            unit: Minute""", comment=ADMIN_COMMENT + "\n# Prefer API key auth (which can sanitize the key) plus this per-key selector."),
    "Per-tenant rate limit": local_rl("shared-public-per-tenant", """        - clientSelectors:
            - headers:
                - name: x-tenant-id
                  type: Distinct
          limit:
            requests: 1000
            unit: Minute""", comment=ADMIN_COMMENT + "\n# Local buckets only; distributed per-tenant counters require Redis/global rate limiting."),
    "Local rate limiting": local_rl("shared-public-local-rl", """        - limit:
            requests: 100
            unit: Second"""),
    "Distributed rate limiting": policy("BackendTrafficPolicy", "shared-public-global-rl", """  rateLimit:
    global:
      rules:
        - limit:
            requests: 1000
            unit: Minute""", comment=ADMIN_COMMENT + "\n# Requires the Envoy Gateway rate-limit service backed by Redis; not deployed in the sandbox."),
    "Burst limits": local_rl("shared-public-burst", """        - limit:
            requests: 200
            unit: Second""", comment=ADMIN_COMMENT + "\n# Envoy Gateway exposes the bucket budget as requests/unit; bursts are bounded by that window budget."),
    "Daily/monthly request quotas": policy("BackendTrafficPolicy", "shared-public-quota", """  rateLimit:
    global:
      rules:
        - limit:
            requests: 1000000
            unit: Month""", comment=ADMIN_COMMENT + "\n# Global quota requires the Redis rate-limit service; local limits are per-proxy only."),
    "Dynamic customer quotas": policy("BackendTrafficPolicy", "shared-public-dynamic-quota", """  rateLimit:
    global:
      rules:
        - limit:
            requests: 1000
            unit: Hour
            fromMetadata:
              namespace: envoy.filters.http.ext_proc
              key: requests_per_unit""", comment=ADMIN_COMMENT + "\n# Requires ext_proc dynamic metadata and the Redis global rate-limit service; not deployed."),
    "Upload bandwidth throttling": policy("BackendTrafficPolicy", "shared-public-upload-bw", """  bandwidthLimit:
    request:
      limit:
        value: 5Mi
        unit: Second"""),
    "Download bandwidth throttling": policy("BackendTrafficPolicy", "shared-public-download-bw", """  bandwidthLimit:
    response:
      limit:
        value: 10Mi
        unit: Second"""),
    "Maximum concurrent connections": policy("ClientTrafficPolicy", "shared-public-connection-limit", """  connection:
    connectionLimit:
      value: 1000
      closeDelay: 2s"""),
    "Maximum request body size": policy("BackendTrafficPolicy", "shared-public-body-limit", """  requestBuffer:
    limit: 10Mi
    mode: BufferAndLimit"""),
    "Maximum request header size": policy("ClientTrafficPolicy", "shared-public-header-limit", """  headers:
    maxRequestHeaderLimit: 60Ki"""),
    "Custom rate-limit response": policy("BackendTrafficPolicy", "shared-public-rl-response", """  rateLimit:
    local:
      rules:
        - limit:
            requests: 100
            unit: Second
  responseOverride:
    - match:
        statusCodes:
          - type: Value
            value: 429
      response:
        statusCode: 429
        contentType: application/json
        body:
          type: Inline
          inline: '{"error":"rate limit exceeded","retryAfter":60}'"""),
    "Waiting room": no_manifest("Waiting room", "External admission service", "No waiting-room/admission queue service is deployed; integrate an external service through ext_authz/ext_proc as a platform change."),
}

# ---------------------------------------------------------------------------
# Category 13 - Header enrichment and extensibility
# ---------------------------------------------------------------------------
CRED_INJECTION = """apiVersion: v1
kind: Secret
metadata:
  name: backend-partner-key
  namespace: retail-prod
type: Opaque
stringData:
  credential: replace-with-secret-value
---
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: HTTPRouteFilter
metadata:
  name: inject-partner-key
  namespace: retail-prod
spec:
  credentialInjection:
    header: X-Partner-Key
    overwrite: false
    credential:
      valueRef:
        group: ""
        kind: Secret
        name: backend-partner-key
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: credential-route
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
      filters:
        - type: ExtensionRef
          extensionRef:
            group: gateway.envoyproxy.io
            kind: HTTPRouteFilter
            name: inject-partner-key
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100"""

EXT_PROC = """  extProc:
    - backendRefs:
        - group: ""
          kind: Service
          name: ext-proc
          port: 9000
      messageTimeout: 5s
      failOpen: false"""

CATEGORY_13 = {
    "Static context headers": httproute("static-headers", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      filters:
        - type: RequestHeaderModifier
          requestHeaderModifier:
            set:
              - name: X-Edge-Region
                value: paris
              - name: X-Edge-Environment
                value: sandbox
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment=ROUTE_ADMIN_COMMENT),
    "Headers from Kubernetes Secrets": yaml_block(CRED_INJECTION, ROUTE_ADMIN_COMMENT),
    "Inject backend API keys": yaml_block("""apiVersion: v1
kind: Secret
metadata:
  name: upstream-api-key
  namespace: retail-prod
type: Opaque
stringData:
  credential: replace-with-upstream-api-key
---
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: HTTPRouteFilter
metadata:
  name: inject-api-key
  namespace: retail-prod
spec:
  credentialInjection:
    header: X-API-Key
    overwrite: true
    credential:
      valueRef:
        group: ""
        kind: Secret
        name: upstream-api-key
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: api-key-route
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
        - type: ExtensionRef
          extensionRef:
            group: gateway.envoyproxy.io
            kind: HTTPRouteFilter
            name: inject-api-key
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", ROUTE_ADMIN_COMMENT),
    "Inject backend Basic Auth": yaml_block("""# Store the full header value in the Secret key "credential":
#   Basic <base64(username:password)>
apiVersion: v1
kind: Secret
metadata:
  name: upstream-basic-auth
  namespace: retail-prod
type: Opaque
stringData:
  credential: "Basic cmVwbGFjZTpyZXBsYWNl"
---
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: HTTPRouteFilter
metadata:
  name: inject-basic-auth
  namespace: retail-prod
spec:
  credentialInjection:
    header: Authorization
    overwrite: true
    credential:
      valueRef:
        group: ""
        kind: Secret
        name: upstream-basic-auth""", ROUTE_ADMIN_COMMENT + "\n# Attach this HTTPRouteFilter via filters[].type: ExtensionRef on the target HTTPRoute."),
    "Inject backend bearer token": yaml_block("""# Store the full header value in the Secret key "credential": Bearer <token>
apiVersion: v1
kind: Secret
metadata:
  name: upstream-bearer-token
  namespace: retail-prod
type: Opaque
stringData:
  credential: "Bearer replace-with-token"
---
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: HTTPRouteFilter
metadata:
  name: inject-bearer-token
  namespace: retail-prod
spec:
  credentialInjection:
    header: Authorization
    overwrite: true
    credential:
      valueRef:
        group: ""
        kind: Secret
        name: upstream-bearer-token""", ROUTE_ADMIN_COMMENT + "\n# Attach this HTTPRouteFilter via filters[].type: ExtensionRef on the target HTTPRoute."),
    "External HTTP enrichment": policy("SecurityPolicy", "shared-public-http-enrichment", """  extAuth:
    http:
      backendRef:
        group: ""
        kind: Service
        name: enrichment-http
        port: 8080
      path: /enrich
      headersToBackend:
        - x-customer-segment
    timeout: 3s
    failOpen: false""", comment=ADMIN_COMMENT + "\n# Requires an external HTTP authorization/enrichment Service."),
    "External gRPC enrichment": policy("EnvoyExtensionPolicy", "shared-public-grpc-extproc", EXT_PROC, comment=ADMIN_COMMENT + "\n# Requires an ext_proc gRPC Service; EnvoyExtensionPolicy is blocked in Tenant Namespaces."),
    "JSON-to-header mapping": policy("EnvoyExtensionPolicy", "shared-public-json-extproc", """  extProc:
    - backendRefs:
        - group: ""
          kind: Service
          name: json-header-mapper
          port: 9000
      processingMode:
        request:
          body: Buffered
      failOpen: false""", comment=ADMIN_COMMENT + "\n# Target only: the external ext_proc service parses JSON and adds request headers via mutations."),
    "Plaintext-to-header mapping": policy("EnvoyExtensionPolicy", "shared-public-text-extproc", """  extProc:
    - backendRefs:
        - group: ""
          kind: Service
          name: text-header-mapper
          port: 9000
      processingMode:
        request:
          body: Buffered
      failOpen: false""", comment=ADMIN_COMMENT + "\n# Target only: external ext_proc service maps plaintext fields to headers."),
    "Multiple parallel enrichment calls": policy("EnvoyExtensionPolicy", "shared-public-multi-extproc", """  extProc:
    - backendRefs:
        - group: ""
          kind: Service
          name: enrichment-a
          port: 9000
      failOpen: false
    - backendRefs:
        - group: ""
          kind: Service
          name: enrichment-b
          port: 9000
      failOpen: false""", comment=ADMIN_COMMENT + "\n# Target only: Envoy runs ext_proc filters in order; parallel fan-out needs an external orchestrator."),
    "Customer segment discovery": policy("EnvoyExtensionPolicy", "shared-public-segment-extproc", """  extProc:
    - backendRefs:
        - group: ""
          kind: Service
          name: customer-segment-service
          port: 9000
      metadata:
        writableNamespaces:
          - edge.enrichment
      failOpen: false""", comment=ADMIN_COMMENT + "\n# Target only: external service discovers segment and writes metadata/headers."),
    "GeoIP enrichment": no_manifest("GeoIP enrichment", "GeoIP extension", "No GeoIP database/provider extension is deployed. Envoy Gateway's clientIPGeoLocations authorization requires platform GeoIP data; header enrichment would need a custom extension."),
    "Conditional header enrichment": policy("EnvoyExtensionPolicy", "shared-public-conditional-extproc", EXT_PROC, comment=ADMIN_COMMENT + "\n# Target only: conditional logic lives in an external ext_proc/WASM service or Envoy Lua filter."),
    "AWS SigV4 signing": no_manifest("AWS SigV4 signing", "Envoy signing filter", "No SigV4 signing filter/extension is configured or deployed in this repository; an Envoy HTTP filter/WASM module must be installed by the platform."),
    "OAuth token exchange": no_manifest("OAuth token exchange", "External token service", "No token-exchange service or filter is deployed; integrate an external token service via ext_proc/ext_authz as a platform change."),
    "Programmable Lua filters": policy("EnvoyExtensionPolicy", "shared-public-lua", """  lua:
    - type: Inline
      inline: |
        function envoy_on_request(request_handle)
          request_handle:headers():add("x-edge-region", "paris")
        end""", comment=ADMIN_COMMENT),
    "Programmable WASM filters": policy("EnvoyExtensionPolicy", "shared-public-wasm", """  wasm:
    - name: edge-custom-filter
      code:
        type: Image
        image:
          url: registry.example.com/edge/custom-filter:1.0.0
          sha256: "0000000000000000000000000000000000000000000000000000000000000000"
      failOpen: false""", comment=ADMIN_COMMENT + "\n# Target only: replace the image URL/SHA with a platform-approved Wasm module."),
    "Native custom modules": policy("EnvoyExtensionPolicy", "shared-public-dynamic-module", """  dynamicModule:
    - name: custom-module
      filterName: custom-filter
      config:
        mode: enforce""", comment=ADMIN_COMMENT + "\n# Target only: the EnvoyProxy must register the matching dynamic module under wasmModules/dynamicModules."),
}

# ---------------------------------------------------------------------------
# Category 14 - Connection management and performance
# ---------------------------------------------------------------------------
CATEGORY_14 = {
    "Client idle timeout": policy("ClientTrafficPolicy", "shared-public-client-idle", """  timeout:
    http:
      idleTimeout: 60s
    tcp:
      idleTimeout: 5m"""),
    "Client keep-alive duration": policy("ClientTrafficPolicy", "shared-public-keepalive", """  connection:
    connectionLimit:
      value: 1000
      maxConnectionDuration: 5m
      closeDelay: 5s
  tcpKeepalive:
    probes: 3
    idleTime: 60s
    interval: 15s"""),
    "Backend connection timeout": policy("BackendTrafficPolicy", "shared-public-connect-timeout", """  timeout:
    tcp:
      connectTimeout: 5s"""),
    "Per-request timeout": httproute("shared-main", "portal.example.com", """    - matches:
        - path:
            type: PathPrefix
            value: /
      timeouts:
        request: 15s
      backendRefs:
        - group: gateway.envoyproxy.io
          kind: Backend
          name: portal-origin
          weight: 100""", comment="Tenant policy allows request timeout 1s-60s and forbids backendRequest."),
    "Backend request timeout": policy("BackendTrafficPolicy", "shared-public-request-timeout", """  timeout:
    http:
      requestTimeout: 30s"""),
    "TCP keep-alive tuning": policy("BackendTrafficPolicy", "shared-public-tcp-keepalive", """  tcpKeepalive:
    probes: 3
    idleTime: 60s
    interval: 10s"""),
    "Connection pooling": bash_block("""# No Tenant manifest is required: Envoy pools upstream connections by default.
# Platform-admin inspection of the shared proxy pods:
kubectl get pods -n edge-public-system -l gateway.envoyproxy.io/owning-gateway-name=shared-public""", "Read-only inspection is for platform operators; Tenant users rely on default pooling."),
    "Upstream HTTP/2 multiplexing": policy("BackendTrafficPolicy", "shared-public-upstream-http2", """  http2:
    maxConcurrentStreams: 100
    connectionKeepalive:
      interval: 30s
      timeout: 5s""", comment=ADMIN_COMMENT + "\n# Origin must negotiate HTTP/2; Tenant policy denies Backend appProtocols/BackendTrafficPolicy."),
    "Maximum connection lifetime": policy("ClientTrafficPolicy", "shared-public-connection-lifetime", """  connection:
    connectionLimit:
      value: 1000
      maxConnectionDuration: 10m
      closeDelay: 5s"""),
    "Maximum requests per connection": policy("BackendTrafficPolicy", "shared-public-max-requests", """  circuitBreaker:
    maxRequestsPerConnection: 100"""),
    "HTTP/2 stream limits": policy("ClientTrafficPolicy", "shared-public-http2-limits", """  http2:
    maxConcurrentStreams: 100
    connectionKeepalive:
      interval: 30s
      timeout: 5s"""),
    "Request streaming": text_block("""**Default behavior:** HTTP requests and responses stream through Envoy without whole-body buffering unless a BackendTrafficPolicy `requestBuffer.mode: BufferAndLimit` is configured. Keep the route free of `requestBuffer` and avoid SSE/streaming-hostile buffering: use the normal allowed HTTPRoute with path `/stream` and no short request timeout."""),
    "Request buffering": policy("BackendTrafficPolicy", "shared-public-request-buffer", """  requestBuffer:
    limit: 10Mi
    mode: BufferAndLimit""", comment=ADMIN_COMMENT + "\n# BufferAndLimit disables protocol upgrades/streaming on the targeted route."),
    "SSE-specific configuration": policy("ClientTrafficPolicy", "shared-public-sse-timeout", """  timeout:
    http:
      streamIdleTimeout: 1h
      idleTimeout: 1h""", comment=ADMIN_COMMENT + "\n# Pair with an HTTPRoute without timeouts.request; long-lived SSE needs platform qualification."),
    "Adaptive concurrency": policy("BackendTrafficPolicy", "shared-public-adaptive-concurrency", """  admissionControl:
    samplingWindow: 10s
    minSuccessRate: 80
    rejectionAggression: 2
    minRequestRate: 10
    maxRejectionPercent: 50
    successCriteria:
      http:
        statusCodes:
          - 200
          - 201
          - 204"""),
    "Connection overload protection": no_manifest("Connection overload protection", "Envoy overload manager", "Envoy Gateway does not expose the Envoy overload-manager thresholds as a Tenant or BackendTrafficPolicy field. Platform admins can tune bootstrap/overload settings through EnvoyProxy/EnvoyPatchPolicy after qualification; no manifest is deployed here."),
}

# ---------------------------------------------------------------------------
# Category 15 - Global server load balancing
# ---------------------------------------------------------------------------
GSLB_TARGETS = {
    "Multi-region load balancing": "GSLB controller publishing regional Gateway endpoints and health-aware DNS/anycast answers; only one regional cluster exists in this repository.",
    "Active-active regions": "DNS/anycast layer distributing traffic across regional Envoy Gateway deployments; no multi-region controller is deployed.",
    "Active-passive regions": "DNS failover from primary to standby regional Gateway using health probes; no probe/failover controller is deployed.",
    "Geographic routing": "DNS provider geolocation records selecting the nearest regional Gateway; no DNS provider integration exists.",
    "Latency-based routing": "DNS/anycast latency routing across regions; no global latency probes are deployed.",
    "Weighted DNS routing": "Weighted DNS records/health checks across regional endpoints; the platform does not manage DNS.",
    "Regional health checks": "Global probe service checking regional Gateway endpoints and updating DNS; no synthetic probe service is deployed.",
    "Regional failover": "GSLB controller moving DNS traffic to a healthy region; not implemented in this regional repository.",
    "Regional traffic evacuation": "Platform controller shifting traffic and capacity out of a region; not implemented.",
    "Multi-cloud load balancing": "Cloud-independent GSLB/DNS layer over multiple clusters/clouds; not implemented.",
    "Disaster recovery policies": "Runbook/controller for regional disaster recovery and DNS cutover; not implemented.",
    "Regional capacity weighting": "Traffic-dial weights per region coordinated with DNS and capacity; not implemented.",
}
CATEGORY_15 = {
    title: no_manifest(title, "GSLB controller", f"{detail} Today teams point DNS at their regional Gateway `status.addresses`; see **Custom domain**.")
    for title, detail in GSLB_TARGETS.items()
}

# ---------------------------------------------------------------------------
# Category 16 - Observability
# ---------------------------------------------------------------------------
OBS_OVERLAY = bash_block("""# Optional overlay; requires Prometheus Operator CRDs (not installed in the sandbox).
kubectl get crd prometheusrules.monitoring.coreos.com
kubectl apply -k observability/paris""")

CATEGORY_16 = {
    "Request count": no_manifest("Request count", "Prometheus", "No Prometheus/Envoy metrics scraping is deployed in the sandbox. Target metric: Envoy HTTP downstream request counters (for example `envoy_http_downstream_rq_total`); target PromQL: `sum(rate(envoy_http_downstream_rq_total[5m])) by (envoy_http_conn_manager_prefix)`."),
    "HTTP status distribution": no_manifest("HTTP status distribution", "Prometheus", "No Prometheus/Envoy metrics scraping is deployed. Target PromQL: `sum(rate(envoy_http_downstream_rq_xx[5m])) by (envoy_response_code_class)`."),
    "Gateway-generated error metrics": no_manifest("Gateway-generated error metrics", "Envoy metrics", "No metrics pipeline is deployed. Target Envoy metric family: `envoy_http_downstream_rq_xx` / `envoy_http_downstream_rq_completed`; Gateway events are visible in the Portal Events tab."),
    "Backend-generated error metrics": no_manifest("Backend-generated error metrics", "Envoy metrics", "No metrics pipeline is deployed. Target Envoy metric family: `envoy_cluster_upstream_rq_xx` labeled by cluster."),
    "Backend response time": no_manifest("Backend response time", "Histograms", "No metrics pipeline is deployed. Target Envoy histogram: `envoy_cluster_upstream_rq_time_bucket` (histogram_quantile over rate)."),
    "Latency percentiles": no_manifest("Latency percentiles", "Prometheus", "No metrics pipeline is deployed. Target PromQL: `histogram_quantile(0.95, sum(rate(envoy_cluster_upstream_rq_time_bucket[5m])) by (le, cluster_name))`."),
    "Active connections": no_manifest("Active connections", "Envoy metrics", "No metrics pipeline is deployed. Target Envoy gauge: `envoy_http_downstream_cx_active` / `envoy_cluster_upstream_cx_active`."),
    "New connections": no_manifest("New connections", "Envoy metrics", "No metrics pipeline is deployed. Target Envoy counter: `envoy_http_downstream_cx_total`."),
    "Bytes transferred": no_manifest("Bytes transferred", "Envoy metrics", "No metrics pipeline is deployed. Target Envoy counters: `envoy_http_downstream_cx_rx_bytes_total` and `envoy_http_downstream_cx_tx_bytes_total`."),
    "Healthy/unhealthy targets": bash_block("""# Envoy health/outlier metrics are not scraped in the sandbox; inspect Backend
# status and Kubernetes Events in the Portal Events tab.
kubectl get backend -n retail-prod -o custom-columns='NAME:.metadata.name,ACCEPTED:.status.conditions[?(@.type=="Accepted")].status'
kubectl get events -n retail-prod --sort-by=.lastTimestamp"""),
    "Access logs": no_manifest("Access logs", "Loki", "No Loki/Envoy access-log sink is deployed. The target is an EnvoyProxy telemetry accessLog sink forwarding to Loki with credentials/cookies redacted; the Portal Events tab shows Kubernetes Events, not HTTP access logs."),
    "TLS connection logs": no_manifest("TLS connection logs", "Envoy / Loki", "No TLS access-log/telemetry pipeline is deployed; configure EnvoyProxy telemetry and redact sensitive fields at the platform layer."),
    "Health check logs": no_manifest("Health check logs", "Loki", "No Loki log pipeline is deployed; Envoy ActiveHealthCheck.healthCheckLog can be enabled only after a platform logging sink exists."),
    "Request trace ID": no_manifest("Request trace ID", "W3C Trace Context", "Envoy generates/propagates X-Request-ID by default (ClientTrafficPolicy RequestID defaults to Generate); distributed trace export is not configured. Inspect the response header with `curl -sSI https://portal.example.com/` once you can resolve the Gateway."),
    "Distributed tracing": no_manifest("Distributed tracing", "OpenTelemetry / Tempo", "No Tempo/OpenTelemetry collector is deployed; EnvoyProxy telemetry.tracing must be configured by the platform."),
    "Per-route metrics": no_manifest("Per-route metrics", "Route metadata", "No per-route telemetry configuration is deployed. BackendTrafficPolicy.telemetry.metrics.routeStatName exists in Envoy Gateway v1.10.1 but is platform-admin managed and not enabled here."),
    "Per-tenant metrics": no_manifest("Per-tenant metrics", "Metadata enrichment", "No tenant-enriched metrics pipeline is deployed; attach tenant labels in the platform telemetry layer."),
    "Per-security-policy metrics": no_manifest("Per-security-policy metrics", "Envoy filter metrics", "No security-policy metrics pipeline is deployed."),
    "Enrichment service latency": no_manifest("Enrichment service latency", "OpenTelemetry", "No enrichment service or OpenTelemetry pipeline is deployed."),
    "WAF rule statistics": no_manifest("WAF rule statistics", "Coraza metrics/logs", "No Coraza WAF is deployed."),
    "Real-time request inspection": no_manifest("Real-time request inspection", "Live access log stream", "No live access-log stream/telemetry service is deployed."),
    "Service dependency topology": no_manifest("Service dependency topology", "Tempo service graphs", "No Tempo/OpenTelemetry service-graph pipeline is deployed."),
    "SLO and error budgets": no_manifest("SLO and error budgets", "Sloth / Pyrra", "No SLO controller or metrics pipeline is deployed."),
    "Burn-rate alerting": no_manifest("Burn-rate alerting", "Prometheus", "No Prometheus alerting stack is deployed; optional observability/paris rules cover certificate/control-plane alerts only."),
    "Synthetic availability checks": no_manifest("Synthetic availability checks", "Blackbox Exporter / k6", "No synthetic probe/blackbox exporter is deployed."),
    "Custom dashboards": no_manifest("Custom dashboards", "Grafana", "No Grafana instance is deployed for this platform in the sandbox; platform operators can apply the optional Prometheus rules in observability/paris once Prometheus Operator CRDs exist. ") + "\n\n" + OBS_OVERLAY,
}

# ---------------------------------------------------------------------------
# Category 17 - Multi-tenancy and governance
# ---------------------------------------------------------------------------
TENANT_SAMPLE = """apiVersion: capsule.clastix.io/v1beta2
kind: Tenant
metadata:
  name: sandbox-demo
  labels:
    edge.example.com/region: paris
  annotations:
    edge.example.com/entitlements: "shared-public,dedicated-public"
    edge.example.com/classes: "edge-public"
    edge.example.com/zones: "example.com"
    edge.example.com/features: "shared-public,dedicated-public,weighted-backends,request-timeouts"
spec:
  namespaceOptions:
    quota: 5
  permissions:
    allowOwnerPromotion: false
  owners:
    - kind: Group
      name: oidc:sandbox-portal-editors
      clusterRoles:
        - edge-editor
    - kind: Group
      name: oidc:sandbox-dedicated-editors
      clusterRoles:
        - dedicated-gateway-editor
  additionalRoleBindings:
    - clusterRoleName: edge-viewer
      subjects:
        - kind: Group
          name: oidc:sandbox-portal-viewers
          apiGroup: rbac.authorization.k8s.io"""

QUOTA_CHECK = bash_block("""kubectl get resourcequota edge-objects -n retail-prod -o yaml""")

CATEGORY_17 = {
    "Project creation": yaml_block(TENANT_SAMPLE, "Platform-admin Tenant manifest (also creatable through /admin or the admin API)."),
    "Project namespace": yaml_block("""apiVersion: v1
kind: Namespace
metadata:
  name: retail-staging
  labels:
    capsule.clastix.io/tenant: retail""", "Tenant owner creates a Namespace through Capsule with only the Tenant label.") + "\n\nWait for `metadata-ready=true` with `kubectl wait --for=jsonpath='{.metadata.annotations.edge\\.example\\.com/metadata-ready}'=true namespace/retail-staging --timeout=2m`.",
    "User and team management": bash_block("""# Platform-admin read of Tenant owner roles; teams read their groups in the Portal.
kubectl get tenant retail -o jsonpath='{range .spec.owners[*]}{.name}{" -> "}{.clusterRoles}{"\\n"}{end}'
# Update owners/additionalRoleBindings through /admin, the admin API or reviewed GitOps.""", "Tenant users cannot read cluster-scoped Tenant objects."),
    "Role-based access": bash_block("""# Verify effective roles in the Namespace (for your own kubeconfig identity).
kubectl auth can-i create listenersets.gateway.networking.k8s.io -n retail-prod  # edge-editor
kubectl auth can-i create backends.gateway.envoyproxy.io -n retail-prod       # edge-editor
kubectl auth can-i create gateways.gateway.networking.k8s.io -n retail-prod   # dedicated-gateway-editor only"""),
    "Shared listener attachment": listenerset("portal", "portal.example.com", "retail-prod-portal-tls"),
    "Cross-namespace references": yaml_block("""# Platform-admin target ReferenceGrant in the target namespace. Current Kyverno
# policy 17 denies ReferenceGrant in Tenant Namespaces.
apiVersion: gateway.networking.k8s.io/v1
kind: ReferenceGrant
metadata:
  name: allow-retail-backends
  namespace: edge-public-system
spec:
  from:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      namespace: retail-prod
  to:
    - group: gateway.envoyproxy.io
      kind: Backend""", "# Platform-admin target only; qualify before enabling cross-namespace references for tenants."),
    "Domain quotas": bash_block("""# No Domain CRD or per-domain count quota exists. Zones are an allowlist, not a quota.
kubectl get namespace retail-prod -o jsonpath='{.metadata.annotations.edge\\.example\\.com/zones}{"\\n"}'
kubectl get resourcequota edge-objects -n retail-prod -o jsonpath='{.status.hard}{"\\n"}'"""),
    "Listener quotas": QUOTA_CHECK + "\n\nInitializer sets `count/listenersets.gateway.networking.k8s.io` to 10 when a shared entitlement is present (0 otherwise).",
    "Route quotas": QUOTA_CHECK + "\n\nInitializer sets `count/httproutes.gateway.networking.k8s.io` to 50.",
    "Backend quotas": QUOTA_CHECK + "\n\nInitializer sets `count/backends.gateway.envoyproxy.io` to 20.",
    "Tenant-specific traffic quotas": no_manifest("Tenant-specific traffic quotas", "Global rate limiting", "No global rate-limit service/Redis is deployed; use platform-admin local BackendTrafficPolicy limits or integrate the Envoy Gateway global rate-limit service."),
    "Secret isolation": bash_block("""# Namespace-scoped Secrets; Portal API never returns Secrets.
kubectl create secret generic issuer-credentials \\
  --from-literal=username=demo --from-literal=password=replace-me -n retail-prod
kubectl auth can-i get secrets -n finance-prod   # expected: no"""),
    "Network isolation": yaml_block("""# Baseline NetworkPolicy/default-deny-all exists in every Tenant Namespace.
# Dedicated Gateway proxies select egress via CiliumNetworkPolicy; example allow rules:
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
            - port: "53"
              protocol: UDP
            - port: "53"
              protocol: TCP
    - toServices:
        - k8sService:
            namespace: envoy-gateway-system
            serviceName: envoy-gateway
      toPorts:
        - ports:
            - port: "18000"
              protocol: TCP
    - toFQDNs:
        - matchName: dedicated.origin.example.net
      toPorts:
        - ports:
            - port: "443"
              protocol: TCP"""),
    "Backend destination allowlists": backend("portal-origin", "portal.origin.example.net") + "\n\nKyverno admits only static FQDN Backends; actual reachability is restricted by administrator shared-pool egress policy/firewall or team CNP for a dedicated Gateway.",
    "Mandatory security policies": bash_block("""# Admission is enforced by Kyverno ValidatingPolicies; team workloads/RBAC/unsafe resources are denied.
kubectl get validatingpolicy edge-backend-origin edge-httproute-rules edge-httproute-parent -o custom-columns=NAME:.metadata.name,ACTION:.spec.validationActions
kubectl auth can-i create pods -n retail-prod   # expected: no"""),
    "Policy exceptions": no_manifest("Policy exceptions", "PolicyException", "Tenant Namespaces are denied policy objects; exceptions are handled as reviewed platform/GitOps changes. No tenant-applyable PolicyException example exists."),
    "Resource configuration audit": bash_block("""# Kubernetes audit logs are a cluster/control-plane integration; inspect current state via Events and resources.
kubectl get events -n retail-prod --sort-by=.lastTimestamp
kubectl get listenerset,httproute,backend,certificate,issuer -n retail-prod"""),
    "Compliance reports": bash_block("""# Kyverno PolicyReports are available when the reports controller is enabled.
kubectl get policyreport -n retail-prod
kubectl get clusterpolicyreport"""),
    "Policy templates": no_manifest("Policy templates", "Platform profiles", "No custom policy-template CRD is implemented; Tenant entitlements/classes/features annotations and repository GitOps profiles are the available templates."),
    "Security configuration locking": bash_block("""# Protected metadata and baselines are read-only to Tenant users; writes are denied by RBAC/Kyverno.
kubectl auth can-i patch namespace retail-prod
kubectl delete ciliumnetworkpolicy edge-default-deny-egress -n retail-prod --dry-run=server""", "Run as the Tenant identity; the dry-run deletion should be denied."),
}

# ---------------------------------------------------------------------------
# Category 18 - Developer experience and service management
# ---------------------------------------------------------------------------
EDITOR_TOKEN = """TOKEN="$(curl -sk -X POST https://localhost:8085/realms/edge/protocol/openid-connect/token \\
  -H 'Content-Type: application/x-www-form-urlencoded' \\
  -d grant_type=password -d client_id=edge-portal -d client_secret=sandbox-secret \\
  -d username=editor -d password=editor | jq -r .access_token)"
export EDGE="${EDGE:-http://localhost:3000}\""""

CATEGORY_18 = {
    "Self-service web console": bash_block("""EDGE="${EDGE:-http://localhost:3000}"
curl -sS -o /dev/null -w 'Portal HTTP %{http_code}\\n' "$EDGE"
# Open $EDGE in a browser, sign in with OIDC or a bearer token, then load retail-prod."""),
    "REST API": bash_block(EDITOR_TOKEN + """
curl -sS -H "Authorization: Bearer $TOKEN" "$EDGE/api/v1/me" | jq .
curl -sS -H "Authorization: Bearer $TOKEN" \\
  "$EDGE/api/v1/namespaces/retail-prod/overview" | jq 'keys'""", "Set EDGE to your Portal URL if it is not http://localhost:3000 (for example http://localhost:3001)."),
    "CLI": bash_block("""# No dedicated platform CLI is shipped; use kubectl and curl against the Portal API.
kubectl get namespaces -l capsule.clastix.io/tenant=retail
kubectl get listenerset,httproute,backend -n retail-prod"""),
    "Kubernetes API": bash_block("""kubectl apply --dry-run=server -f examples/team/retail-prod/shared/backend.yaml
kubectl get listenerset portal -n retail-prod -o yaml"""),
    "Infrastructure as Code": bash_block("""kubectl apply --server-side --field-manager=portal-team -n retail-prod \\
  -f examples/team/retail-prod/shared/backend.yaml
kubectl apply --server-side --field-manager=portal-team -n retail-prod \\
  -f examples/team/retail-prod/shared/listenerset.yaml"""),
    "GitOps": bash_block("""# Platform-admin GitOps manifests live in argocd/; Argo CD is not deployed in the sandbox.
# Install Argo CD first, then:
kubectl apply -k argocd""", "Target/operator example; teams do not run Argo CD controllers in this repo."),
    "Configuration dry-run": bash_block("""kubectl apply --dry-run=server -f examples/team/retail-prod/shared/backend.yaml
kubectl apply --dry-run=server -f examples/team/retail-prod/shared/listenerset.yaml"""),
    "Configuration diff": bash_block("""kubectl diff -f examples/team/retail-prod/shared/backend.yaml || true"""),
    "Configuration history": bash_block("""# Resource history is Git history for manifests plus Kubernetes Events in-cluster.
git log --oneline -- examples/team/retail-prod/shared/backend.yaml
kubectl get events -n retail-prod --sort-by=.lastTimestamp""", "Run in the repository root for git history."),
    "Rollback": bash_block("""# Roll back by re-applying the previous approved manifest revision from Git.
git checkout HEAD~1 -- examples/team/retail-prod/shared/backend.yaml
kubectl apply --server-side --field-manager=portal-team -n retail-prod \\
  -f examples/team/retail-prod/shared/backend.yaml""", "Example only; review `git diff` and restore the file afterwards."),
    "Application onboarding wizard": text_block("""**No multi-stage wizard exists.** Use the Portal **New** dialogs and **Apply YAML** assistant in the Namespace workspace. The current onboarding sequence is documented in the [Tenant editor flows](/guide/tenant-editor): create TLS Issuer/Certificate, Backend, ListenerSet/Gateway, then HTTPRoute."""),
    "Backend connectivity testing": bash_block("""# No network-probe service is deployed. Verify Backend admission and Gateway responses from your client.
kubectl get backend portal-origin -n retail-prod -o jsonpath='{.status.conditions}{"\\n"}'
# See examples/team/retail-prod/shared/route.yaml for the Gateway test URL."""),
    "Route conflict detection": bash_block("""kubectl apply --dry-run=server -f examples/team/retail-prod/shared/route.yaml
kubectl get httproute -n retail-prod -o custom-columns='NAME:.metadata.name,HOSTS:.spec.hostnames[*],PARENTS:.spec.parentRefs[*].name'
kubectl get events -n retail-prod --field-selector type=Warning --sort-by=.lastTimestamp"""),
    "Certificate diagnostics": bash_block("""kubectl describe certificate portal-tls -n retail-prod
kubectl describe issuer portal-issuer -n retail-prod
kubectl get events -n retail-prod --field-selector reason!=Scheduled --sort-by=.lastTimestamp"""),
    "Live backend health": bash_block("""# Live Envoy health checks are not enabled in the sandbox; review Backend status and Events.
kubectl get backend portal-origin -n retail-prod -o jsonpath='{.status.conditions}{"\\n"}'
kubectl get events -n retail-prod --sort-by=.lastTimestamp"""),
    "Change approval workflow": text_block("""**No platform approval workflow UI exists.** Platform changes go through reviewed GitOps/Argo CD (see `argocd/`); Tenant changes are applied by the caller and rejected by RBAC/Kyverno when not allowed. Use Git pull requests and the admin API for reviewable changes."""),
    "Environment promotion": text_block("""**No promotion controller exists.** Reuse the same manifest set in separate Tenant Namespaces (for example `retail-staging` and `retail-prod`) and apply with `kubectl`/GitOps, updating hostnames and references per environment."""),
    "Maintenance schedules": no_manifest("Maintenance schedules", "Platform controller", "No maintenance-window controller is deployed. Use GitOps-driven changes or an HTTPRouteFilter DirectResponse maintenance page during a planned window."),
    "API documentation": text_block("""**No generated OpenAPI document exists.** The repository references are [docs/portal-api.md](/guide/api-automation) and [CLI and API automation](/guide/api-automation); the in-product feature catalogue is at [Feature catalogue docs](/guide/features)."""),
}

# ---------------------------------------------------------------------------
# Category 19 - Metering, billing and capacity management
# ---------------------------------------------------------------------------
CATEGORY_19 = {
    "Load balancer running hours": bash_block("""# No billing/metering controller exists. Inspect Gateway age/status for capacity review.
kubectl get gateway -n retail-prod web -o jsonpath='{.metadata.creationTimestamp}{"\\n"}'
kubectl get gateway -n retail-prod web -o jsonpath='{.status.conditions}{"\\n"}'"""),
    "New connections per second": no_manifest("New connections per second", "Envoy metrics", "No metering/Envoy metrics pipeline is deployed. Target Envoy counter: `envoy_http_downstream_cx_total` per second."),
    "Active connections": no_manifest("Active connections", "Envoy metrics", "No metering/Envoy metrics pipeline is deployed. Target Envoy gauge: `envoy_http_downstream_cx_active`."),
    "Processed bytes": no_manifest("Processed bytes", "Envoy metrics", "No metering/Envoy metrics pipeline is deployed. Target Envoy counters: `envoy_http_downstream_cx_rx_bytes_total` and `envoy_http_downstream_cx_tx_bytes_total`."),
    "Rule evaluations": no_manifest("Rule evaluations", "Estimated/instrumented route evaluation", "No route-evaluation metering or LCU-equivalent controller exists."),
    "Request count per project": no_manifest("Request count per project", "Tenant metrics", "No per-project metering API exists. The Namespace Portal overview shows object counts and quota usage; request metrics require a platform Prometheus pipeline with tenant labels."),
    "Egress traffic per project": no_manifest("Egress traffic per project", "Envoy metrics", "No egress metering controller exists. Target Envoy/Cilium flow metrics joined to Tenant/Namespace labels in the platform telemetry layer."),
    "CPU and memory consumption": bash_block("""# Cluster resource usage is not queried by the Portal. Tenant members can inspect
# their quota; platform operators can inspect proxy pods with kubectl top if metrics-server is installed.
kubectl get resourcequota edge-objects -n retail-prod -o yaml
kubectl get pods -n retail-prod -l gateway.envoyproxy.io/owning-gateway-name   # platform-admin/operator"""),
    "Reserved capacity": bash_block("""# Platform-admin inspection of reserved proxy replicas and capacity profiles.
kubectl get envoyproxy public-profile private-profile -n envoy-gateway-system -o yaml
kubectl get gateway web -n retail-prod -o jsonpath='{.status.conditions}{"\\n"}'""", "The first command is platform-admin only; Tenant users can read their dedicated Gateway status."),
    "Security inspection usage": no_manifest("Security inspection usage", "WAF metrics", "No WAF/security inspection engine is deployed."),
    "Cost allocation": no_manifest("Cost allocation", "OpenCost", "No OpenCost/cost-allocation controller is deployed."),
    "Project chargeback/showback": no_manifest("Project chargeback/showback", "Platform metering", "No billing or chargeback/showback pipeline is implemented."),
    "Usage alerts": no_manifest("Usage alerts", "Prometheus alerts", "No usage-budget alerting or Prometheus stack is deployed."),
}

EXAMPLES: dict[tuple[int, str], str] = {}
for _num, _mapping in [
    (1, CATEGORY_1), (2, CATEGORY_2), (3, CATEGORY_3), (4, CATEGORY_4),
    (5, CATEGORY_5), (6, CATEGORY_6), (7, CATEGORY_7), (8, CATEGORY_8),
    (9, CATEGORY_9), (10, CATEGORY_10), (11, CATEGORY_11), (12, CATEGORY_12),
    (13, CATEGORY_13), (14, CATEGORY_14), (15, CATEGORY_15), (16, CATEGORY_16),
    (17, CATEGORY_17), (18, CATEGORY_18), (19, CATEGORY_19),
]:
    for _title, _body in _mapping.items():
        EXAMPLES[(_num, _title)] = _body


def example_for(cat_num: int, title: str) -> str:
    key = (cat_num, title)
    if key not in EXAMPLES:
        raise KeyError(f"missing feature example for {key}")
    return EXAMPLES[key]
