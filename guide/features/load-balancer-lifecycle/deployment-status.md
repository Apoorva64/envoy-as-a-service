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

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: web
  namespace: retail-prod
spec:
  gatewayClassName: edge-public
  listeners:
    - name: web
      hostname: dedicated.example.com
      port: 443
      protocol: HTTPS
      tls:
        mode: Terminate
        certificateRefs:
          - kind: Secret
            name: web-tls
      allowedRoutes:
        namespaces:
          from: Same
        kinds:
          - kind: HTTPRoute
```

Verify with `kubectl get gateway -n retail-prod web -o yaml` or the Portal Gateways tab; status conditions show `Accepted`/`Programmed` and addresses.

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
