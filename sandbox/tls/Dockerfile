# syntax=docker/dockerfile:1
# Generates the sandbox-only self-signed TLS certificate for Keycloak so k3s
# kube-apiserver can use a native HTTPS OIDC issuer (Kubernetes requires https).
FROM alpine:3.20
RUN apk add --no-cache openssl
COPY generate.sh /generate.sh
RUN chmod +x /generate.sh
ENTRYPOINT ["sh", "/generate.sh"]
