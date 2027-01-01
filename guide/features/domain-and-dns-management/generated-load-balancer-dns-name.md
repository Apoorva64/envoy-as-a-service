# Generated load balancer DNS name

**Category:** [Domain and DNS management](/guide/features#domain-and-dns-management)  
**AWS / ALB equivalent:** ALB  DNS name  
**Platform implementation:** Platform DNS controller  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

The platform does not own or write DNS records. Tenant members supply listener hostnames inside the Tenant's allowed zones (validated by Kyverno) and point their own DNS records at the Gateway `status.addresses` reported by the Portal or kubectl. There is no Domain CRD or platform DNS controller.

The catalogue maps **Generated load balancer DNS name** to **Platform DNS controller** (AWS/ALB equivalent: **ALB  DNS name**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

```bash
# Read the Gateway address reported by Envoy Gateway
kubectl get gateway -n edge-public-system shared-public \
  -o jsonpath='{.status.addresses}'

# Verify your DNS record points at that address
curl -vk --resolve portal.example.com:443:<gateway-address> https://portal.example.com/
```

Listener hostname:
```yaml
spec:
  listeners:
    - name: retail-prod-portal
      hostname: portal.example.com
      port: 443
      protocol: HTTPS
```

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
