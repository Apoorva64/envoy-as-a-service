#!/bin/sh
# Sandbox-only self-signed cert trusted by k3s kube-apiserver (oidc-ca-file) and
# edge-session-service (SSL_CERT_FILE). Browsers will show a self-signed warning
# for https://localhost:8085; accept it for local development.
set -eu
DIR="${TLS_DIR:-/tls}"
mkdir -p "$DIR"
if [ ! -s "$DIR/tls.crt" ] || [ ! -s "$DIR/tls.key" ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 825 \
    -keyout "$DIR/tls.key" -out "$DIR/tls.crt" \
    -subj "/CN=localhost/O=Edge Platform Sandbox" \
    -addext "subjectAltName=DNS:localhost,DNS:keycloak,IP:127.0.0.1" \
    -addext "keyUsage=digitalSignature,keyEncipherment" \
    -addext "extendedKeyUsage=serverAuth" >/dev/null 2>&1
fi
cp "$DIR/tls.crt" "$DIR/ca.crt"
chmod 644 "$DIR/tls.crt" "$DIR/tls.key" "$DIR/ca.crt"
echo "sandbox TLS certificate ready for localhost/keycloak"
