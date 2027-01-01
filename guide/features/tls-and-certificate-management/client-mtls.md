# Client mTLS

**Category:** [TLS and certificate management](/guide/features#tls-and-certificate-management)  
**AWS / ALB equivalent:** ALB  Mutual authentication  
**Platform implementation:** ClientTrafficPolicy  
**Status:** **Envoy Gateway / admin-managed**

Envoy Gateway or Kubernetes supports this capability, but it is not exposed to Tenant self-service in this repository. Current Kyverno admission and/or team RBAC restrict or require platform-admin ownership; a reviewed platform change is needed to enable it for tenants.

## How this maps to this platform

TLS termination uses Gateway API listeners with a local Kubernetes Secret. Teams own a namespaced cert-manager `Issuer` and `Certificate` (or a manually created TLS Secret); `ClusterIssuer` references are forbidden for team Certificates. Envoy Gateway connects to external Backends with TLS validation using the Backend CRD trust settings.

Client mTLS is an Envoy Gateway `ClientTrafficPolicy` TLS
feature (client CA validation, optional client-certificate forwarding). In this
repository Tenant Namespaces cannot create ClientTrafficPolicy (Kyverno denies it),
so mTLS requires platform-admin configuration and certificate trust-store management.

## Target configuration / design

```yaml
# Platform-admin target configuration (shared Gateway / platform namespace).
# Current Kyverno policy denies this resource kind in Tenant Namespaces; a
# platform administrator must qualify and apply it through reviewed GitOps.
# Platform-admin target in edge-public-system. Upload the client CA bundle as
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
          name: client-ca
```

## Guardrails and enablement

Current `edge-editor`/`edge-viewer` RBAC and Kyverno `edge-disable-unreviewed-extensions`/`edge-httproute-rules` restrict Tenant self-service from creating Gateway policies, extension objects, filters and route kinds beyond the qualified core. Platform administrators manage these through reviewed GitOps manifests; see [Platform administrator flows](/guide/platform-admin) and the reference `docs/kyverno-policies.md`.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
