# DNS delegation per project

**Category:** [Domain and DNS management](/guide/features#domain-and-dns-management)  
**AWS / ALB equivalent:** AWS  Hosted zones  
**Platform implementation:** Tenant zone configuration  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

The platform does not own or write DNS records. Tenant members supply listener hostnames inside the Tenant's allowed zones (validated by Kyverno) and point their own DNS records at the Gateway `status.addresses` reported by the Portal or kubectl. There is no Domain CRD or platform DNS controller.

The catalogue maps **DNS delegation per project** to **Tenant zone configuration** (AWS/ALB equivalent: **AWS  Hosted zones**).

This is available through the team-facing Portal/API and Kubernetes resources described in the linked guides.

## Configuration example

```bash
# Read-only for Tenant members; Tenant metadata is admin-managed.
# Administrators configure Tenant zones; Tenant users read the derived values.
kubectl get namespace retail-prod -o jsonpath='{.metadata.annotations.edge\.example\.com/zones}{"\n"}'
kubectl get namespace retail-prod -o jsonpath='{.metadata.labels.edge\.example\.com/region}{"\n"}'
# Ask a platform administrator to change edge.example.com/zones on the Tenant.
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
