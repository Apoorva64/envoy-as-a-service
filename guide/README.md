# Edge Platform Guide

This guide is the task-oriented companion to the reference documentation in `docs/`.
It explains **who** can do **what**, then gives step-by-step tutorials for each flow
in the Portal, the Admin console, `kubectl` and the HTTP API.

Every action runs with the signed-in user's own short-lived Kubernetes credential.
The Portal never uses a shared administrator credential: Kubernetes RBAC and Kyverno
admission remain the authority for every read and write. Writes use Kubernetes
server-side apply with field manager `edge-portal` and `force=false`, so field-ownership
conflicts are returned as errors instead of silently overriding another manager.

## Role and permission map

| User type | Typical identity / Kubernetes role | Main Portal views | What they can do |
|---|---|---|---|
| Platform administrator | IdP group mapped to `edge-platform-admin`; `edge-platform-operators` for Kyverno platform checks | `/admin` and every `/namespace` view | Onboard and manage Capsule Tenants, manage origin CA sources, inspect shared Gateways, GatewayClasses, shared-pool egress and Tenant Namespaces. Shared Gateways, GatewayClasses and reserved hostnames are GitOps-administered. |
| Tenant owner | Capsule Tenant owner group (for example `oidc:retail-portal-editors`) with `edge-editor` and optionally `oidc:retail-dedicated-editors` with `dedicated-gateway-editor` | `/namespace` and `/tenant` | Create Tenant Namespaces through Capsule, then manage TLS Issuers/Certificates, listener sets, Backends, HTTPRoutes, egress policy and (if entitled) dedicated Gateways. |
| Tenant editor | Team group bound to `edge-editor` inside a Tenant Namespace | `/namespace` and `/tenant` | Manage shared ListenerSets, HTTPRoutes, Backends, cert-manager Issuers/Certificates, Namespace Secrets and CiliumNetworkPolicy allow rules. Cannot create Namespaces, use dedicated Gateway classes without the dedicated role, or edit Tenant metadata. |
| Dedicated Gateway editor | Team group bound to `dedicated-gateway-editor` | `/namespace` | Create and manage dedicated Gateways in the Tenant Namespace, attach routes and author team-owned egress policy for the dedicated proxy. |
| Tenant viewer | Team group bound to `edge-viewer` via `additionalRoleBindings` | `/namespace` and `/tenant` | Read overview, quotas, protected metadata, resources, topology and Kubernetes Events. Writes are rejected by RBAC/Kyverno. |
| API / automation client | Short-lived OIDC access token sent as `Authorization: Bearer ...` or another Kubernetes bearer token for the same identity | `/api/v1/*` | Read overviews (including Events), apply/update/delete supported Namespace resources and run admin API flows. Cookie-only CSRF rules do not apply to bearer requests. |

The same person can hold several roles. For example, an administrator can also open
the Tenant Portal to inspect a Namespace, while a Tenant owner can hold both
`edge-editor` and `dedicated-gateway-editor`.

## What is intentionally not in the UI

- **Secrets** are not exposed by the generic Portal API. Create Issuer credentials,
  custom CA keys or a manual TLS Secret with `kubectl`.
- **RBAC, workloads, ClusterIssuers and EnvoyProxy/GatewayClass internals** are not
  exposed by the Portal API.
- **Shared Gateways, GatewayClasses, reserved hostnames and shared-pool egress** are
  administrator/GitOps-owned. The Admin console shows them read-only.
- **DNS** is team-managed: point your DNS records at the Gateway `status.addresses`
  shown in the Portal.
- **Namespace creation** is done by a Capsule Tenant owner through Capsule (for
  example with `kubectl apply`), not by the Portal. After initialization the
  Namespace appears in the Portal and Tenant views.

## Safe editing behavior in the UI

- **Apply YAML** tells you whether the name already exists in the Namespace:
  - it warns **“This will update an existing …”** when applying would replace an
    existing resource;
  - it warns **“This will create a new …”** when the name is new.
- **Edit YAML** keeps `metadata.name` and `metadata.namespace` fixed. If you change
  the name, the dialog explains that this would create a different resource and
  disables **Apply changes**. Renaming is not an in-place operation: create the new
  object, switch references, then delete the old one.
- **New** forms warn and disable **Create** when the chosen name already exists, so a
  “create” does not accidentally overwrite an existing object.
- **Events** shows Kubernetes Events in the Namespace, including Warning filtering.
  Warning Events are also summarised at the top of the Namespace overview.

## Choose your path

- **Platform administrator:** [Platform administrator flows](/guide/platform-admin)
- **Tenant owner / team lead:** [Tenant owner flows](/guide/tenant-owner)
- **Tenant editor:** [Tenant editor flows](/guide/tenant-editor)
- **Dedicated Gateway operator:** [Dedicated Gateway editor flows](/guide/dedicated-gateway-editor)
- **Read-only team member:** [Tenant viewer flows](/guide/tenant-viewer)
- **Scripts and CI:** [CLI and API automation](/guide/api-automation)
- **Try everything locally:** [Sandbox end-to-end tutorial](/guide/sandbox-tutorial)
- **Debug a failure:** [Troubleshooting with Events](/guide/troubleshooting)
- **Look up an ALB feature:** [Feature catalogue docs](/guide/features) — one page per
  capability in `alb-featires.md`, with AWS/ALB equivalent, platform implementation,
  current status and configuration example or target design

## Related documentation

- `docs/user-guide.md` — full Tenant rules, examples and reference YAML
- `docs/installation.md` — installing and qualifying the platform
- `docs/operations.md` — day-two operations, restore and migration
- `docs/kyverno-policies.md` — every admission policy and its constraints
- `docs/network-enforcement.md` — origin approval layers and egress model
- `docs/portal-api.md` — Portal API endpoints and authentication details
