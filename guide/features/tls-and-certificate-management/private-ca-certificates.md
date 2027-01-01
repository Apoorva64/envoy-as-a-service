# Private CA certificates

**Category:** [TLS and certificate management](/guide/features#tls-and-certificate-management)  
**AWS / ALB equivalent:** AWS  Private CA  
**Platform implementation:** Issuer / ClusterIssuer  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

TLS termination uses Gateway API listeners with a local Kubernetes Secret. Teams own a namespaced cert-manager `Issuer` and `Certificate` (or a manually created TLS Secret); `ClusterIssuer` references are forbidden for team Certificates. Envoy Gateway connects to external Backends with TLS validation using the Backend CRD trust settings.

The catalogue maps **Private CA certificates** to **Issuer / ClusterIssuer** (AWS/ALB equivalent: **AWS  Private CA**).

This is available through the team-facing Portal/API and Kubernetes resources described in the linked guides.

## Configuration example

```yaml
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

Check `kubectl get certificate -n retail-prod portal-tls` or the Portal Certificates status.

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
