# Network isolation

**Category:** [Multi-tenancy and governance](/guide/features#multi-tenancy-and-governance)  
**AWS / ALB equivalent:** AWS  VPC / security groups  
**Platform implementation:** Cilium / NetworkPolicy  
**Status:** **Available**

This capability is implemented in the repository and can be used through the Portal/API or Kubernetes resources as described below.

## How this maps to this platform

Capsule Tenants, Kubernetes Namespaces, Keycloak/OIDC, Kubernetes RBAC, Gateway API ListenerSets and Kyverno admission implement multi-tenant isolation. Tenant annotations control entitlements/zones; the Namespace initializer creates protected metadata, quotas, default-deny policy and CA copies. Platform-only controls remain read-only/GitOps-administered.

The catalogue maps **Network isolation** to **Cilium / NetworkPolicy** (AWS/ALB equivalent: **AWS  VPC / security groups**).

This is available through the team-facing Portal/API and Kubernetes resources described in the linked guides.

## Configuration example

```yaml
# Baseline NetworkPolicy/default-deny-all exists in every Tenant Namespace.
# Dedicated Gateway proxies select egress via CiliumNetworkPolicy; example allow rules:
apiVersion: cilium.io/v2
kind: CiliumNetworkPolicy
metadata:
  name: web-egress
  namespace: retail-prod
spec:
  endpointSelector:
    matchLabels:
      gateway.envoyproxy.io/owning-gateway-name: web
  egress:
    - toEndpoints:
        - matchLabels:
            k8s:io.kubernetes.pod.namespace: kube-system
            k8s-app: kube-dns
      toPorts:
        - ports:
            - port: "53"
              protocol: UDP
            - port: "53"
              protocol: TCP
    - toServices:
        - k8sService:
            namespace: envoy-gateway-system
            serviceName: envoy-gateway
      toPorts:
        - ports:
            - port: "18000"
              protocol: TCP
    - toFQDNs:
        - matchName: dedicated.origin.example.net
      toPorts:
        - ports:
            - port: "443"
              protocol: TCP
```

## Guardrails and enablement

Use the Portal or Kubernetes API as your signed-in identity; writes use server-side apply with `fieldManager=edge-portal` and `force=false`. Check **Events** and resource status in the Portal if something does not become ready.

## Related

- [Feature catalogue index](/guide/features)
- [Platform administrator flows](/guide/platform-admin)
- [Tenant owner flows](/guide/tenant-owner)
- [Tenant editor flows](/guide/tenant-editor)
- [Troubleshooting with Events](/guide/troubleshooting)
