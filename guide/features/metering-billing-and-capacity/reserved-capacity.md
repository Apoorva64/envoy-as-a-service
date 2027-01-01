# Reserved capacity

**Category:** [Metering, billing and capacity management](/guide/features#metering-billing-and-capacity)  
**AWS / ALB equivalent:** LCU reservation  
**Platform implementation:** Dedicated replicas  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

The repository does not implement billing, chargeback or a metering controller. Envoy and Kubernetes metrics can be wired into Prometheus/OpenCost for usage analysis, but project-level allocation, chargeback/showback, budget alerts and security inspection usage require a platform metering pipeline (roadmap).

The catalogue maps **Reserved capacity** to **Dedicated replicas** (AWS/ALB equivalent: **LCU reservation**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Target configuration / design

```bash
# The first command is platform-admin only; Tenant users can read their dedicated Gateway status.
# Platform-admin inspection of reserved proxy replicas and capacity profiles.
kubectl get envoyproxy public-profile private-profile -n envoy-gateway-system -o yaml
kubectl get gateway web -n retail-prod -o jsonpath='{.status.conditions}{"\n"}'
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
