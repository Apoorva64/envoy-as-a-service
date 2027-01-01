# Deletion protection

**Category:** [Load balancer lifecycle](/guide/features#load-balancer-lifecycle)  
**AWS / ALB equivalent:** ALB  Deletion protection  
**Platform implementation:** Admission policy  
**Status:** **Not implemented (roadmap)**

This is a target capability from the ALB feature catalogue. It is not implemented in this repository yet and requires a platform controller, extension, infrastructure integration or roadmap work.

## How this maps to this platform

A load balancer is represented by a Gateway API `Gateway`. Shared Gateways (`shared-public`, `shared-private`) live in platform namespaces and use ListenerSets delegated to Tenant Namespaces; dedicated Gateways live in the Tenant Namespace and get their own Envoy proxy Deployment/Service through Envoy Gateway `GatewayNamespace` mode.

The catalogue maps **Deletion protection** to **Admission policy** (AWS/ALB equivalent: **ALB  Deletion protection**).

This capability is not implemented in this repository yet; it is a roadmap/target extension.

## Target configuration / design

**No applyable manifest exists in this repository for Deletion protection.** The target implementation is **Admission policy**. No finalizer or admission deletion guard is implemented; platform administrators can still delete dedicated Gateways. Remove routes and DNS before deleting a Gateway.

## Guardrails and enablement

Not present in the current repository deploy manifests. Add it through a reviewed platform change with tests, documentation and RBAC/Kyverno qualification before exposing it to tenants.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
