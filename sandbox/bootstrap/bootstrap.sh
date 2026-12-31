#!/usr/bin/env bash
# One-shot setup job for the Compose-run k3s server. It waits for k3s to write
# its kubeconfig, publishes a Compose-network kubeconfig/CA, loads the
# controller image into the k3s containerd store, installs the pinned platform
# components/foundation and creates the sandbox Tenants/Namespace requests.
set -euo pipefail

K3S_CONTAINER="${K3S_CONTAINER:-edge-platform-sandbox-k3s-1}"
K3S_IMPORT_CONTAINERS="${K3S_IMPORT_CONTAINERS:-${K3S_CONTAINER}}"
KUBECONFIG_DIR="${KUBECONFIG_DIR:-/kubeconfig}"
RAW_KUBECONFIG="${KUBECONFIG_DIR}/kubeconfig.yaml"
KUBECONFIG_FILE="${KUBECONFIG_DIR}/config"
API_SERVER="https://keycloak:6443"
CONTROLLER_IMAGE="edge-platform-controller:sandbox"
REPO="/sandbox/repo"

log() { printf '[sandbox-bootstrap] %s\n' "$*"; }

wait_for_core_controllers() {
  log "waiting for Cilium, CoreDNS, cert-manager, Envoy Gateway, Kyverno and Capsule"
  kubectl -n kube-system rollout status ds/cilium --timeout=300s >/dev/null
  kubectl -n kube-system rollout status deployment/coredns --timeout=300s >/dev/null
  for dep in cert-manager cert-manager-webhook cert-manager-cainjector; do
    kubectl -n cert-manager rollout status "deployment/${dep}" --timeout=300s >/dev/null
  done
  kubectl -n envoy-gateway-system rollout status deployment/envoy-gateway --timeout=300s >/dev/null
  for dep in $(kubectl -n kyverno get deployments -o name); do
    kubectl -n kyverno rollout status "${dep}" --timeout=300s >/dev/null
  done
  for dep in $(kubectl -n capsule-system get deployments -o name); do
    kubectl -n capsule-system rollout status "${dep}" --timeout=300s >/dev/null
  done
}

# With the persistent k3s-data volume, a second `docker compose up` reuses the
# existing cluster. Skip re-installation once bootstrap has completed once, but
# wait for the control plane/data plane pods to be ready again after the k3s
# container restart so sandbox-seed does not hit unavailable webhooks.
if [ -f "${KUBECONFIG_DIR}/.bootstrap-complete" ] && [ -s "${KUBECONFIG_FILE}" ]; then
  export KUBECONFIG="${KUBECONFIG_FILE}"
  log "existing sandbox cluster found; waiting for Kubernetes API"
  for i in $(seq 1 180); do
    if kubectl get --raw=/readyz >/dev/null 2>&1; then break; fi
    if [ "${i}" = "180" ]; then log "existing Kubernetes API did not become ready"; exit 1; fi
    sleep 1
  done
  EXPECTED_NODES="${EXPECTED_NODES:-1}"
  for i in $(seq 1 180); do
    if kubectl get nodes --no-headers 2>/dev/null | awk -v want="${EXPECTED_NODES}" '$2 == "Ready" { ready++ } END { exit !(ready >= want) }'; then break; fi
    if [ "${i}" = "180" ]; then log "expected ${EXPECTED_NODES} Ready nodes"; kubectl get nodes || true; exit 1; fi
    sleep 1
  done
  wait_for_core_controllers
  log "existing sandbox cluster is ready; skipping installation"
  exit 0
fi

log "waiting for k3s to write its kubeconfig"
for i in $(seq 1 180); do
  if [ -s "${RAW_KUBECONFIG}" ]; then break; fi
  if [ "${i}" = "180" ]; then log "k3s kubeconfig did not appear"; exit 1; fi
  sleep 1
done

export KUBECONFIG=/tmp/sandbox-kubeconfig
cp "${RAW_KUBECONFIG}" "${KUBECONFIG}"
CONTEXT="$(kubectl config current-context)"
CLUSTER_NAME="$(kubectl config view -o jsonpath="{.contexts[?(@.name==\"${CONTEXT}\")].context.cluster}")"
# k3s writes https://127.0.0.1:6443 for in-container use. Compose clients and
# in-cluster pods use https://keycloak:6443 (the k3s container shares
# Keycloak's network namespace; --tls-san=keycloak is set on the k3s service).
kubectl config set-cluster "${CLUSTER_NAME}" --server="${API_SERVER}" >/dev/null
cp "${KUBECONFIG}" "${KUBECONFIG_FILE}"
chmod 600 "${KUBECONFIG_FILE}"
kubectl config view --raw --minify --flatten -o jsonpath='{.clusters[0].cluster.certificate-authority-data}' | base64 -d > "${KUBECONFIG_DIR}/ca.crt"

log "waiting for Kubernetes API"
for i in $(seq 1 180); do
  if kubectl get --raw=/readyz >/dev/null 2>&1; then break; fi
  if [ "${i}" = "180" ]; then log "Kubernetes API did not become ready"; kubectl get --raw=/readyz || true; exit 1; fi
  sleep 1
done
# Headlamp (Compose service) gets a read-only cluster-view kubeconfig backed
# by a dedicated ServiceAccount token. It can list/watch resources but has no
# write verbs.
log "creating read-only Headlamp kubeconfig"
kubectl apply -f - >/dev/null <<'YAML'
apiVersion: v1
kind: ServiceAccount
metadata:
  name: headlamp
  namespace: kube-system
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: edge-sandbox-headlamp-viewer
rules:
  - apiGroups: ["*"]
    resources: ["*"]
    verbs: ["get", "list", "watch"]
  - nonResourceURLs: ["/api", "/api/*", "/apis", "/apis/*", "/version", "/openapi/*", "/healthz"]
    verbs: ["get"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: edge-sandbox-headlamp-viewer
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: edge-sandbox-headlamp-viewer
subjects:
  - kind: ServiceAccount
    name: headlamp
    namespace: kube-system
YAML
HEADLAMP_TOKEN="$(kubectl -n kube-system create token headlamp --duration=8760h)"
CA_DATA="$(kubectl config view --raw --minify --flatten -o jsonpath='{.clusters[0].cluster.certificate-authority-data}')"
cat > "${KUBECONFIG_DIR}/headlamp-config" <<HEADLAMP
apiVersion: v1
kind: Config
clusters:
  - name: edge-sandbox
    cluster:
      server: ${API_SERVER}
      certificate-authority-data: ${CA_DATA}
users:
  - name: headlamp-viewer
    user:
      token: ${HEADLAMP_TOKEN}
contexts:
  - name: edge-sandbox
    context:
      cluster: edge-sandbox
      user: headlamp-viewer
current-context: edge-sandbox
HEADLAMP
chmod 644 "${KUBECONFIG_DIR}/headlamp-config"

# Build the real Namespace initializer controller image on the Docker daemon and
# load it directly into the k3s container's containerd image store.
log "building and loading controller image ${CONTROLLER_IMAGE} into ${K3S_CONTAINER}"
CTRL_DIR="$(mktemp -d)"
cp /sandbox/edge-platform-controller "${CTRL_DIR}/edge-platform-controller"
cat > "${CTRL_DIR}/Dockerfile" <<'DOCKERFILE'
FROM gcr.io/distroless/static-debian12:nonroot
COPY edge-platform-controller /edge-platform-controller
USER 65532:65532
ENTRYPOINT ["/edge-platform-controller"]
DOCKERFILE
docker build -q -t "${CONTROLLER_IMAGE}" "${CTRL_DIR}" >/dev/null
docker save "${CONTROLLER_IMAGE}" -o /tmp/controller-image.tar
# Every k3s node has its own containerd image store, and the Deployment may
# schedule controller replicas on any node, so load the image on all of them.
for container in ${K3S_IMPORT_CONTAINERS}; do
  for i in $(seq 1 120); do
    if docker exec "${container}" test -S /run/k3s/containerd/containerd.sock >/dev/null 2>&1; then break; fi
    if [ "${i}" = "120" ]; then log "containerd socket did not appear in ${container}"; exit 1; fi
    sleep 1
  done
  docker cp /tmp/controller-image.tar "${container}:/tmp/controller-image.tar"
  docker exec "${container}" ctr --address /run/k3s/containerd/containerd.sock -n k8s.io images import /tmp/controller-image.tar >/dev/null
  docker exec "${container}" rm -f /tmp/controller-image.tar
done
rm -rf "${CTRL_DIR}" /tmp/controller-image.tar

# Install Cilium immediately: k3s has no CNI (flannel disabled) or kube-proxy,
# so all pods and node readiness depend on Cilium.
log "installing Cilium v1.20.6 (CNI, ClusterIP load balancing, network policy, LB IPAM)"
helm upgrade --install cilium /sandbox/upstream/cilium-1.20.6.tgz \
  --namespace kube-system \
  -f /sandbox/cilium-values.yaml \
  --wait --timeout 10m >/dev/null
# k3s started before a CNI config existed. Wait until Cilium has written its
# CNI config into /etc/cni/net.d, then restart the k3s container once so
# containerd/kubelet load it at startup (containerd does not add the first CNI
# config without a restart) and the node becomes Ready.
log "waiting for Cilium CNI configuration"
for i in $(seq 1 120); do
  if docker exec "${K3S_CONTAINER}" test -f /etc/cni/net.d/05-cilium.conflist >/dev/null 2>&1; then break; fi
  if [ "${i}" = "120" ]; then log "Cilium CNI config did not appear"; exit 1; fi
  sleep 1
done
log "restarting k3s node to load Cilium CNI configuration"
docker restart ${K3S_IMPORT_CONTAINERS} >/dev/null
for i in $(seq 1 180); do
  if kubectl get --raw=/readyz >/dev/null 2>&1; then break; fi
  if [ "${i}" = "180" ]; then log "Kubernetes API did not return after k3s restart"; exit 1; fi
  sleep 1
done
for i in $(seq 1 180); do
  if kubectl get crd ciliumloadbalancerippools.cilium.io >/dev/null 2>&1; then break; fi
  if [ "${i}" = "180" ]; then log "Cilium LB IPAM CRDs did not appear"; exit 1; fi
  sleep 1
done
kubectl wait --for=condition=Established crd/ciliumloadbalancerippools.cilium.io --timeout=120s >/dev/null
kubectl apply -f /sandbox/manifests/01-cilium-lb.yaml >/dev/null

EXPECTED_NODES="${EXPECTED_NODES:-1}"
for i in $(seq 1 180); do
  if kubectl get nodes --no-headers 2>/dev/null | awk -v want="${EXPECTED_NODES}" '$2 == "Ready" { ready++ } END { exit !(ready >= want) }'; then break; fi
  if [ "${i}" = "180" ]; then log "expected ${EXPECTED_NODES} Ready nodes"; kubectl get nodes || true; exit 1; fi
  sleep 1
done

log "installing Gateway API v1.5.1, Envoy Gateway v1.10.1, cert-manager v1.22.0 and Kyverno v1.20.0"
# Apply only the Gateway API CRDs; the release's safe-upgrades
# ValidatingAdmissionPolicy otherwise races the same multi-document apply.
# Envoy Gateway's install manifest also installs experimental Gateway API CRDs
# plus a safe-upgrades ValidatingAdmissionPolicy that blocks reinstalling the
# standard channel CRDs on an existing cluster. Remove it before applying.
kubectl delete validatingadmissionpolicy safe-upgrades.gateway.networking.k8s.io --ignore-not-found >/dev/null 2>&1 || true
kubectl delete validatingadmissionpolicybinding safe-upgrades.gateway.networking.k8s.io --ignore-not-found >/dev/null 2>&1 || true
awk 'BEGIN { RS="---" } /kind: CustomResourceDefinition/ { print $0 "\n---" }' \
  /sandbox/upstream/gateway-api.yaml > /tmp/gateway-api-crds.yaml
kubectl apply --server-side --force-conflicts -f /tmp/gateway-api-crds.yaml >/dev/null
kubectl wait --for=condition=Established crd --all --timeout=180s >/dev/null
kubectl apply --server-side --force-conflicts -f /sandbox/upstream/cert-manager.yaml >/dev/null
kubectl apply --server-side --force-conflicts -f /sandbox/upstream/envoy-gateway.yaml >/dev/null
kubectl apply --server-side --force-conflicts -f /sandbox/upstream/kyverno.yaml >/dev/null
kubectl wait --for=condition=Established crd --all --timeout=180s >/dev/null

log "installing Capsule v0.16.1"
helm upgrade --install capsule /sandbox/upstream/capsule-0.16.1.tgz \
  --namespace capsule-system --create-namespace \
  -f /sandbox/capsule-values.yaml \
  --wait --timeout 5m >/dev/null

wait_for_core_controllers

log "applying platform foundation (namespaces, Envoy profiles/classes, RBAC, shared Gateways, egress baseline, controller)"
# Apply the EnvoyGateway config/RBAC first and restart the controller before any
# Gateway exists, so no proxy Deployment is ever created in envoy-gateway-system
# under the install manifest's default ControllerNamespace mode.
for manifest in \
  foundation/paris/namespaces.yaml \
  foundation/paris/envoy-gateway-config.yaml \
  foundation/paris/envoy-gateway-rbac.yaml; do
  kubectl apply -f "${REPO}/${manifest}" >/dev/null
done
kubectl -n envoy-gateway-system rollout restart deployment/envoy-gateway >/dev/null
kubectl -n envoy-gateway-system rollout status deployment/envoy-gateway --timeout=300s >/dev/null
for manifest in \
  foundation/paris/envoyproxies.yaml \
  foundation/paris/gatewayclasses.yaml \
  foundation/paris/shared-gateways.yaml \
  foundation/paris/components/versions.yaml \
  foundation/paris/tenant-rbac.yaml \
  foundation/paris/platform-admin-rbac.yaml \
  foundation/paris/kyverno-rbac.yaml; do
  kubectl apply -f "${REPO}/${manifest}" >/dev/null
done
# Sandbox substitutes self-signed ClusterIssuers for cloud-specific production issuers.
kubectl apply -f /sandbox/manifests/00-platform-issuers-sandbox.yaml >/dev/null
kubectl apply -f "${REPO}/foundation/paris/platform-certificates.yaml" >/dev/null
kubectl apply -k "${REPO}/config/rbac" >/dev/null
kubectl apply -f "${REPO}/foundation/paris/network/cilium-egress.yaml" >/dev/null
kubectl apply -f "${REPO}/config/manager/deployment.yaml" >/dev/null
kubectl -n edge-system set image deployment/edge-platform-controller manager="${CONTROLLER_IMAGE}" >/dev/null

log "applying Tenants and administrator origin CA source (field manager edge-portal)"
kubectl apply --server-side --field-manager=edge-portal -k "${REPO}/tenants/paris/retail" >/dev/null
kubectl apply --server-side --field-manager=edge-portal -f /sandbox/manifests/07-tenant-finance.yaml >/dev/null

log "applying Kyverno ValidatingPolicies"
kubectl apply -k "${REPO}/foundation/paris/kyverno" >/dev/null
# Give Kyverno a moment to register/compile the new policies before namespace creation.
sleep 3

log "creating Tenant Namespaces through Capsule (Capsule binds custom roles)"
kubectl apply -f /sandbox/manifests/08-team-namespaces.yaml >/dev/null

kubectl -n edge-system rollout status deployment/edge-platform-controller --timeout=300s >/dev/null
touch "${KUBECONFIG_DIR}/.bootstrap-complete"
log "bootstrap complete; sandbox-seed will apply demo resources after Namespace initialization"
