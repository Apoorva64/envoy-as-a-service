# Deployment status

**Category:** [Load balancer lifecycle](/guide/features#load-balancer-lifecycle)  
**AWS / ALB equivalent:** ALB  Provisioning status  
**Platform implementation:** CRD status conditions  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

A load balancer is represented by a Gateway API `Gateway`. Shared Gateways (`shared-public`, `shared-private`) live in platform namespaces and use ListenerSets delegated to Tenant Namespaces; dedicated Gateways live in the Tenant Namespace and get their own Envoy proxy Deployment/Service through Envoy Gateway `GatewayNamespace` mode.

Gateway, ListenerSet, HTTPRoute, Backend and
Certificate status conditions are shown in the Portal tables/topology and the
Portal **Events** tab. CLI equivalents: `kubectl get gateway,listenerset,httproute -n <ns>`
and `kubectl describe ...`. Controller errors appear as Warning Events.

## Configuration example

```bash
kubectl get gateway web -n retail-prod
kubectl get gateway web -n retail-prod -o jsonpath='{.status.conditions[?(@.type=="Accepted")].status}{" "}{.status.conditions[?(@.type=="Programmed")].status}{"\n"}'
kubectl get events -n retail-prod --sort-by=.lastTimestamp
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
