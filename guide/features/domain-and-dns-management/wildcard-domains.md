# Wildcard domains

**Category:** [Domain and DNS management](/guide/features#domain-and-dns-management)  
**AWS / ALB equivalent:** ALB  Host conditions  
**Platform implementation:** Gateway / ListenerSet  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

The platform does not own or write DNS records. Tenant members supply listener hostnames inside the Tenant's allowed zones (validated by Kyverno) and point their own DNS records at the Gateway `status.addresses` reported by the Portal or kubectl. There is no Domain CRD or platform DNS controller.

The catalogue maps **Wildcard domains** to **Gateway / ListenerSet** (AWS/ALB equivalent: **ALB  Host conditions**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Target configuration / design

```yaml
# Platform-admin target only; wildcard ListenerSet hostnames are denied for tenants.
# Platform-admin target: current Kyverno policy rejects wildcard listener
# hostnames in Tenant Namespaces; wildcard certificates are supported separately.
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: wildcard-gateway
  namespace: edge-public-system
spec:
  gatewayClassName: edge-public
  listeners:
    - name: wildcard
      hostname: "*.example.com"
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: platform-wildcard-tls
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
