# CPU and memory consumption

**Category:** [Metering, billing and capacity management](/guide/features#metering-billing-and-capacity)  
**AWS / ALB equivalent:** Managed service capacity  
**Platform implementation:** Kubernetes metrics  
**Status:** **Limited / constrained**

This capability is partial or constrained in this repository: some parts work through platform-admin primitives, built-in defaults or repository workflows, while full self-service or automation is not provided. Review the limitations below before relying on it.

## How this maps to this platform

The repository does not implement billing, chargeback or a metering controller. Envoy and Kubernetes metrics can be wired into Prometheus/OpenCost for usage analysis, but project-level allocation, chargeback/showback, budget alerts and security inspection usage require a platform metering pipeline (roadmap).

The catalogue maps **CPU and memory consumption** to **Kubernetes metrics** (AWS/ALB equivalent: **Managed service capacity**).

This is available with the constraints described above; review admission policy and Portal behavior before relying on it.

## Configuration example

```bash
# Cluster resource usage is not queried by the Portal. Tenant members can inspect
# their quota; platform operators can inspect proxy pods with kubectl top if metrics-server is installed.
kubectl get resourcequota edge-objects -n retail-prod -o yaml
kubectl get pods -n retail-prod -l gateway.envoyproxy.io/owning-gateway-name   # platform-admin/operator
```

## Guardrails and enablement

Limitations come from current Kyverno admission, Tenant RBAC or the Portal API whitelist. Check `docs/kyverno-policies.md` and the [Troubleshooting guide](/guide/troubleshooting).

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
