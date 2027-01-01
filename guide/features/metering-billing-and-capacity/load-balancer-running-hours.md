# Load balancer running hours

**Category:** [Metering, billing and capacity management](/guide/features#metering-billing-and-capacity)  
**AWS / ALB equivalent:** ALB hourly charge  
**Platform implementation:** Gateway uptime  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

The repository does not implement billing, chargeback or a metering controller. Envoy and Kubernetes metrics can be wired into Prometheus/OpenCost for usage analysis, but project-level allocation, chargeback/showback, budget alerts and security inspection usage require a platform metering pipeline (roadmap).

The catalogue maps **Load balancer running hours** to **Gateway uptime** (AWS/ALB equivalent: **ALB hourly charge**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

```bash
# No billing/metering controller exists. Inspect Gateway age/status for capacity review.
kubectl get gateway -n retail-prod web -o jsonpath='{.metadata.creationTimestamp}{"\n"}'
kubectl get gateway -n retail-prod web -o jsonpath='{.status.conditions}{"\n"}'
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
