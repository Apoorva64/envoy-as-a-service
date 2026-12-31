#!/usr/bin/env bash
# Live Kyverno admission smoke tests for a disposable cluster. Applies the
# foundation policies, GatewayClasses, Tenant onboarding and a fixture
# Namespace standing in for the Namespace initializer, then verifies
# representative Namespace/Gateway/TLS/Backend/route allow and deny cases.
# Do not run against a production cluster.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
KUBECTL="${KUBECTL:-kubectl}"
ctx_args=()
if [[ -n "${KUBE_CONTEXT:-}" ]]; then
  ctx_args=(--context "$KUBE_CONTEXT")
fi
k() { "$KUBECTL" "${ctx_args[@]}" "$@"; }

echo "Prerequisites: Gateway API v1.5.1+, cert-manager, Envoy Gateway Backend CRD, Capsule Tenant CRD, Kyverno v1.20+ running with failurePolicy Fail."
k get crd gateways.gateway.networking.k8s.io >/dev/null
k get crd backends.gateway.envoyproxy.io >/dev/null
k get crd certificates.cert-manager.io >/dev/null
k get crd ciliumnetworkpolicies.cilium.io >/dev/null
k get crd tenants.capsule.clastix.io >/dev/null
k apply -f "$ROOT/foundation/paris/namespaces.yaml"
k apply -f "$ROOT/foundation/paris/gatewayclasses.yaml"
k apply -f "$ROOT/foundation/paris/tenant-rbac.yaml"
k apply -f "$ROOT/foundation/paris/kyverno-rbac.yaml"
k apply -k "$ROOT/tenants/paris/retail"
# Fixture Namespace stands in for the Namespace initializer's derived output;
# this smoke cluster does not run the platform controller.
k apply -f "$ROOT/tests/kyverno/fixture-project.yaml"
k apply -k "$ROOT/foundation/paris/kyverno"
k wait -n kyverno --for=condition=Available deploy/kyverno-admission-controller --timeout=120s >/dev/null 2>&1 || true
sleep 5

fail() { echo "FAIL: $*" >&2; exit 1; }
expect_deny() {
  local desc="$1"; shift
  if "$@" >/tmp/edge-kyverno-out 2>&1; then
    cat /tmp/edge-kyverno-out >&2
    fail "$desc was allowed"
  fi
  echo "ok deny: $desc"
}
expect_allow() {
  local desc="$1"; shift
  if ! "$@" >/tmp/edge-kyverno-out 2>&1; then
    cat /tmp/edge-kyverno-out >&2
    fail "$desc was denied"
  fi
  echo "ok allow: $desc"
}

tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
cat >"$tmp/namespace-team.yaml" <<'EOF'
apiVersion: v1
kind: Namespace
metadata:
  name: retail-smoke-new
  labels: {capsule.clastix.io/tenant: retail}
EOF
cat >"$tmp/namespace-team-bad.yaml" <<'EOF'
apiVersion: v1
kind: Namespace
metadata:
  name: retail-smoke-bad
  labels:
    capsule.clastix.io/tenant: retail
    edge.example.com/dedicated-private: "true"
EOF
cat >"$tmp/listenerset-wildcard.yaml" <<'EOF'
apiVersion: gateway.networking.k8s.io/v1
kind: ListenerSet
metadata: {name: wild, namespace: retail-prod}
spec:
  parentRef: {name: shared-public, namespace: edge-public-system}
  listeners:
    - name: retail-prod-wild
      hostname: "*.example.com"
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs: [{kind: Secret, name: wild-tls}]
      allowedRoutes:
        namespaces: {from: Same}
        kinds: [{kind: HTTPRoute}]
EOF
cat >"$tmp/listenerset-reserved.yaml" <<'EOF'
apiVersion: gateway.networking.k8s.io/v1
kind: ListenerSet
metadata: {name: health, namespace: retail-prod}
spec:
  parentRef: {name: shared-public, namespace: edge-public-system}
  listeners:
    - name: retail-prod-health
      hostname: health.edge.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs: [{kind: Secret, name: health-tls}]
      allowedRoutes:
        namespaces: {from: Same}
        kinds: [{kind: HTTPRoute}]
EOF
cat >"$tmp/listenerset-bad-zone.yaml" <<'EOF'
apiVersion: gateway.networking.k8s.io/v1
kind: ListenerSet
metadata: {name: evil, namespace: retail-prod}
spec:
  parentRef: {name: shared-public, namespace: edge-public-system}
  listeners:
    - name: retail-prod-evil
      hostname: portal.evil.example.net
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs: [{kind: Secret, name: evil-tls}]
      allowedRoutes:
        namespaces: {from: Same}
        kinds: [{kind: HTTPRoute}]
EOF
cat >"$tmp/listenerset-wrong-secret-ns.yaml" <<'EOF'
apiVersion: gateway.networking.k8s.io/v1
kind: ListenerSet
metadata: {name: portal, namespace: retail-prod}
spec:
  parentRef: {name: shared-public, namespace: edge-public-system}
  listeners:
    - name: retail-prod-portal
      hostname: portal.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - {kind: Secret, namespace: edge-public-system, name: retail-prod-portal-tls}
      allowedRoutes:
        namespaces: {from: Same}
        kinds: [{kind: HTTPRoute}]
EOF
cat >"$tmp/backend-bad.yaml" <<'EOF'
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: Backend
metadata: {name: portal-origin, namespace: retail-prod}
spec:
  endpoints:
    - ip: {address: 10.0.0.5, port: 443}
  tls: {sni: portal.origin.example.net, wellKnownCACertificates: System}
EOF
cat >"$tmp/certificate-clusterissuer.yaml" <<'EOF'
apiVersion: cert-manager.io/v1
kind: Certificate
metadata: {name: bad-tls, namespace: retail-prod}
spec:
  secretName: bad-tls
  dnsNames: [portal.example.com]
  issuerRef: {group: cert-manager.io, kind: ClusterIssuer, name: edge-public-acme}
EOF
cat >"$tmp/route-missing-section.yaml" <<'EOF'
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: {name: main, namespace: retail-prod}
spec:
  parentRefs:
    - {group: gateway.networking.k8s.io, kind: ListenerSet, name: portal}
  hostnames: [portal.example.com]
  rules:
    - backendRefs: [{group: gateway.envoyproxy.io, kind: Backend, name: portal-origin}]
EOF
cat >"$tmp/route-direct-shared.yaml" <<'EOF'
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: {name: main, namespace: retail-prod}
spec:
  parentRefs:
    - {group: gateway.networking.k8s.io, kind: Gateway, namespace: edge-public-system, name: shared-public, sectionName: platform-public}
  hostnames: [portal.example.com]
  rules:
    - backendRefs: [{group: gateway.envoyproxy.io, kind: Backend, name: portal-origin}]
EOF
cat >"$tmp/service.yaml" <<'EOF'
apiVersion: v1
kind: Service
metadata: {name: bad, namespace: retail-prod}
spec:
  ports: [{port: 80}]
EOF

expect_allow "minimal Tenant Namespace" k apply --dry-run=server -f "$tmp/namespace-team.yaml"
expect_deny "team self-granted Namespace label" k apply --dry-run=server -f "$tmp/namespace-team-bad.yaml"
expect_allow "approved Backend" k apply --dry-run=server -f "$ROOT/examples/team/retail-prod/shared/backend.yaml"
k apply -f "$ROOT/examples/team/retail-prod/shared/backend.yaml" >/dev/null
expect_allow "custom CA Backend" k apply --dry-run=server -f "$ROOT/examples/team/retail-prod/private/backend.yaml"
expect_deny "raw IP Backend" k apply --dry-run=server -f "$tmp/backend-bad.yaml"
expect_allow "team Issuer and local Certificate" k apply --dry-run=server -f "$ROOT/examples/team/retail-prod/shared/issuer-certificate.yaml"
expect_deny "Certificate using ClusterIssuer" k apply --dry-run=server -f "$tmp/certificate-clusterissuer.yaml"
expect_allow "valid shared ListenerSet" k apply --dry-run=server -f "$ROOT/examples/team/retail-prod/shared/listenerset.yaml"
expect_deny "wildcard ListenerSet hostname" k apply --dry-run=server -f "$tmp/listenerset-wildcard.yaml"
expect_deny "reserved ListenerSet hostname" k apply --dry-run=server -f "$tmp/listenerset-reserved.yaml"
expect_deny "ListenerSet outside Tenant zones" k apply --dry-run=server -f "$tmp/listenerset-bad-zone.yaml"
expect_deny "ListenerSet cross-namespace Secret" k apply --dry-run=server -f "$tmp/listenerset-wrong-secret-ns.yaml"
expect_allow "valid dedicated Gateway" k apply --dry-run=server -f "$ROOT/examples/team/retail-prod/dedicated/gateway.yaml"
expect_allow "team Cilium egress policy" k apply --dry-run=server -f "$ROOT/examples/team/retail-prod/dedicated/egress-policy.yaml"
expect_deny "team changing baseline default-deny egress" k delete --dry-run=server ciliumnetworkpolicy edge-default-deny-egress -n retail-prod
# Route parent validation looks up the live local ListenerSet/Gateway, so apply
# the sample ListenerSet in this disposable cluster before route checks.
k apply -f "$ROOT/examples/team/retail-prod/shared/listenerset.yaml"
expect_allow "valid shared HTTPRoute" k apply --dry-run=server -f "$ROOT/examples/team/retail-prod/shared/route.yaml"
expect_deny "HTTPRoute missing sectionName" k apply --dry-run=server -f "$tmp/route-missing-section.yaml"
expect_deny "HTTPRoute direct shared Gateway parent" k apply --dry-run=server -f "$tmp/route-direct-shared.yaml"
expect_deny "team Service" k apply --dry-run=server -f "$tmp/service.yaml"
expect_deny "origin CA direct write" k patch configmap staff-origin-ca -n retail-prod --type=merge -p '{"data":{"ca.crt":"evil"}}' --dry-run=server
expect_deny "reserved namespace label change" k label namespace retail-prod edge.example.com/shared-public=false --overwrite --dry-run=server

echo "Kyverno admission smoke tests passed."
