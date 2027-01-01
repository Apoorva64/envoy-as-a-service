# Multiple certificates per listener

**Category:** [TLS and certificate management](/guide/features#tls-and-certificate-management)  
**AWS / ALB equivalent:** ALB  SNI certificates  
**Platform implementation:** CertificateRefs  
**Status:** **Limited / constrained**

This capability works today but is constrained by the current platform policy, UI or Orphan/scope rules; review the limitations below before relying on it.

## How this maps to this platform

TLS termination uses Gateway API listeners with a local Kubernetes Secret. Teams own a namespaced cert-manager `Issuer` and `Certificate` (or a manually created TLS Secret); `ClusterIssuer` references are forbidden for team Certificates. Envoy Gateway connects to external Backends with TLS validation using the Backend CRD trust settings.

The catalogue maps **Multiple certificates per listener** to **CertificateRefs** (AWS/ALB equivalent: **ALB  SNI certificates**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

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

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
