# Optional Portal backend deployment (session + API)

```bash
# 1. Replace placeholders in session-service.yaml (OIDC issuer/client/redirect,
#    Kubernetes API URL/token audience) and pin the built image by digest.
# 2. Create the client secret and API CA ConfigMap out-of-band. The pod does
#    not automount a service-account token; it needs only the API server CA.
kubectl create namespace edge-portal-system --dry-run=client -o yaml | kubectl apply -f -
kubectl -n edge-portal-system create secret generic edge-session-service-oidc \
  --from-literal=OIDC_CLIENT_SECRET='...'
kubectl -n edge-portal-system create configmap edge-session-service-kube-ca \
  --from-file=ca.crt=/path/to/regional-api-ca.crt
# 3. Apply:
kubectl apply -k optional/session-service
```

This Deployment disables service-account token automounting: the proxy forwards
the user's short-lived OIDC credential, not a shared service-account token. It
mounts only the regional API server CA from the `edge-session-service-kube-ca`
ConfigMap at `/etc/edge/kube-ca/ca.crt`.

The same binary serves the Portal JSON API at `/api/v1/*`. The web GUI is the
separate Next.js app in [`portal/`](../../portal/README.md), deployed at the same
portal origin; it proxies `/api/*` and `/auth/*` here (or the ingress routes them
directly) while preserving `Host`/`Origin`. Configure `KUBE_API_URL` and
`KUBE_CA_FILE` for API/GUI Kubernetes access. A same-origin ingress/reverse proxy
must terminate TLS for the portal hostname and preserve `Host`/`Origin`. Do not
add impersonation headers or a shared administrator credential at the ingress.
The service is optional; CLI access is independent. The reference session store
is in-memory, so this manifest uses one replica; use a shared store and session
affinity before scaling out. See
[`../../docs/session-service.md`](../../docs/session-service.md) and
[`../../docs/portal-api.md`](../../docs/portal-api.md).
