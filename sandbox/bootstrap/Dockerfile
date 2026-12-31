# syntax=docker/dockerfile:1
# Sandbox bootstrap/seed image: controller binary, docker CLI (to build and load
# the controller image into the Compose k3s container), kubectl, helm, pinned
# upstream manifests, repository foundation/Tenant manifests and seed scripts.

FROM golang:1.26 AS controller-build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd/edge-platform-controller ./cmd/edge-platform-controller
COPY internal/platform ./internal/platform
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/edge-platform-controller ./cmd/edge-platform-controller

FROM docker:27-cli
ARG TARGETARCH=amd64
RUN apk add --no-cache bash curl tar gzip \
 && case "${TARGETARCH}" in \
      amd64) KUBECTL_ARCH=amd64; HELM_ARCH=amd64 ;; \
      arm64) KUBECTL_ARCH=arm64; HELM_ARCH=arm64 ;; \
      *) echo "unsupported TARGETARCH ${TARGETARCH}" >&2; exit 1 ;; \
    esac \
 && curl -fsSLo /usr/local/bin/kubectl "https://dl.k8s.io/release/v1.34.1/bin/linux/${KUBECTL_ARCH}/kubectl" \
 && chmod +x /usr/local/bin/kubectl \
 && curl -fsSLo /tmp/helm.tgz "https://get.helm.sh/helm-v3.18.4-linux-${HELM_ARCH}.tar.gz" \
 && tar -xzf /tmp/helm.tgz -C /tmp \
 && mv "/tmp/linux-${HELM_ARCH}/helm" /usr/local/bin/helm \
 && chmod +x /usr/local/bin/helm \
 && rm -rf /tmp/helm.tgz "/tmp/linux-${HELM_ARCH}" \
 && mkdir -p /sandbox/upstream /sandbox/repo \
 && curl -fsSLo /sandbox/upstream/gateway-api.yaml "https://github.com/kubernetes-sigs/gateway-api/releases/download/v1.5.1/standard-install.yaml" \
 && curl -fsSLo /sandbox/upstream/envoy-gateway.yaml "https://github.com/envoyproxy/gateway/releases/download/v1.10.1/install.yaml" \
 && curl -fsSLo /sandbox/upstream/kyverno.yaml "https://github.com/kyverno/kyverno/releases/download/v1.20.0/install.yaml" \
 && curl -fsSLo /sandbox/upstream/cert-manager.yaml "https://github.com/cert-manager/cert-manager/releases/download/v1.22.0/cert-manager.yaml" \
 && curl -fsSLo /sandbox/upstream/capsule-0.16.1.tgz "https://projectcapsule.github.io/charts/capsule-0.16.1.tgz" \
 && curl -fsSLo /sandbox/upstream/cilium-1.20.6.tgz "https://helm.cilium.io/cilium-1.20.6.tgz"

COPY --from=controller-build /out/edge-platform-controller /sandbox/edge-platform-controller
COPY sandbox/bootstrap/manifests /sandbox/manifests
COPY sandbox/bootstrap/bootstrap.sh /sandbox/bootstrap.sh
COPY sandbox/bootstrap/seed.sh /sandbox/seed.sh
COPY sandbox/bootstrap/capsule-values.yaml /sandbox/capsule-values.yaml
COPY sandbox/bootstrap/cilium-values.yaml /sandbox/cilium-values.yaml
COPY foundation /sandbox/repo/foundation
COPY config /sandbox/repo/config
COPY tenants /sandbox/repo/tenants
RUN chmod +x /sandbox/bootstrap.sh /sandbox/seed.sh
ENTRYPOINT ["bash", "/sandbox/bootstrap.sh"]
