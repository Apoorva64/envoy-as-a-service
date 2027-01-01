# Domain conflict prevention

**Category:** [Domain and DNS management](/guide/features#domain-and-dns-management)  
**AWS / ALB equivalent:** Extended  
**Platform implementation:** Admission controller  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

The platform does not own or write DNS records. Tenant members supply listener hostnames inside the Tenant's allowed zones (validated by Kyverno) and point their own DNS records at the Gateway `status.addresses` reported by the Portal or kubectl. There is no Domain CRD or platform DNS controller.

The catalogue maps **Domain conflict prevention** to **Admission controller** (AWS/ALB equivalent: **Extended**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

```bash
# Audit hostnames in the Namespace; Kyverno enforces allowed zones, reserved
# names and listener/route hostname equality, but there is no cluster-wide DNS ledger.
kubectl get listenerset -n retail-prod -o custom-columns='NAME:.metadata.name,LISTENER_HOST:.spec.listeners[*].hostname'
kubectl get httproute -n retail-prod -o custom-columns='NAME:.metadata.name,HOSTS:.spec.hostnames[*],PARENTS:.spec.parentRefs[*].name'
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
