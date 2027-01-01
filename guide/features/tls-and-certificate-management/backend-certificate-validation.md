# Backend certificate validation

**Category:** [TLS and certificate management](/guide/features#tls-and-certificate-management)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** BackendTLSPolicy  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

TLS termination uses Gateway API listeners with a local Kubernetes Secret. Teams own a namespaced cert-manager `Issuer` and `Certificate` (or a manually created TLS Secret); `ClusterIssuer` references are forbidden for team Certificates. Envoy Gateway connects to external Backends with TLS validation using the Backend CRD trust settings.

The `Backend` CRD enables upstream TLS
verification: Kyverno requires `tls.sni` equal to the origin FQDN, verification
enabled, and exactly one trust source — `wellKnownCACertificates: System` or one
local CA ConfigMap labelled `edge.example.com/origin-ca=true` (admin-replicated).
This is stricter than ALB's target-group default and catches wrong-name/expired
origin certificates without plaintext fallback. Current Backend destination/TLS
settings are immutable; replace with a new Backend name and update routes.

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
