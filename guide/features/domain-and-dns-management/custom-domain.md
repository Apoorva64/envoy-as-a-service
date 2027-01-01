# Custom domain

**Category:** [Domain and DNS management](/guide/features#domain-and-dns-management)  
**AWS / ALB equivalent:** AWS  Route 53  
**Platform implementation:** ExternalDNS  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

The platform does not own or write DNS records. Tenant members supply listener hostnames inside the Tenant's allowed zones (validated by Kyverno) and point their own DNS records at the Gateway `status.addresses` reported by the Portal or kubectl. There is no Domain CRD or platform DNS controller.

Custom domains are supported through listener hostnames and
team-managed DNS: the hostname must be inside the Tenant's allowed zones and not
platform-reserved; point its DNS record at the Gateway `status.addresses`. The
platform does not create or update DNS records.

## Configuration example

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: ListenerSet
metadata:
  name: portal
  namespace: retail-prod
spec:
  parentRef:
    group: gateway.networking.k8s.io
    kind: Gateway
    name: shared-public
    namespace: edge-public-system
  listeners:
    - name: retail-prod-portal
      hostname: portal.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: retail-prod-portal-tls
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute
```

```bash
# Shared Gateway addresses are platform-admin read-only for Tenant users:
# inspect Admin console -> Gateways & egress, or ask a platform administrator.
# In the sandbox shared-public is 172.30.0.200 (replace with your cluster value).
SHARED_ADDR=172.30.0.200
curl -vk --resolve "portal.example.com:443:${SHARED_ADDR}" https://portal.example.com/
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
