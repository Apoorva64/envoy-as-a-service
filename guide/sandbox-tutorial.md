# Sandbox end-to-end tutorial

This tutorial walks through every user type in the local Docker Compose sandbox:
single-node k3s in Docker, native kube-apiserver OIDC backed by Keycloak, Cilium,
Gateway API, Envoy Gateway, cert-manager, Kyverno, Capsule, the real
`edge-session-service`, the Next.js Portal/Admin console and Headlamp.

## 1. Start the sandbox

From the repository root:

```bash
docker compose up --build
# first run pulls/installs images and takes a few minutes
docker compose logs -f k3s-bootstrap sandbox-seed
```

If host port `3000` is already used by another process, expose the Portal on
another port and matching OIDC redirect URL (Keycloak accepts both 3000 and 3001):

```bash
PORTAL_PORT=3001 PORTAL_URL=http://localhost:3001 docker compose up -d
```

Once `k3s-bootstrap` and `sandbox-seed` complete, open:

| URL | Purpose |
|---|---|
| `http://localhost:3000` (or your `PORTAL_PORT`) | Tenant Portal |
| `http://localhost:3000/admin` | Platform admin console |
| `http://localhost:4466` | Headlamp Kubernetes view (read-only ServiceAccount) |
| `https://localhost:8085` | Keycloak `edge` realm (self-signed certificate warning is expected) |

Demo identities:

| Username / password | Keycloak groups | Role |
|---|---|---|
| `admin` / `admin` | `oidc:edge-platform-admins`, `edge-platform-operators` | Platform administrator + every Tenant Namespace |
| `editor` / `editor` | `oidc:retail-portal-editors`, `oidc:retail-dedicated-editors` | Tenant owner/editor for `retail-prod` (including dedicated Gateway role) |
| `viewer` / `viewer` | `oidc:retail-portal-viewers` | Read-only viewer for `retail-prod` |

Seeded Tenants are `retail` and `finance`; their initialized Tenant Namespaces are
**`retail-prod`** and **`finance-prod`**. `finance` has no demo user; `admin` can
inspect it through the Admin console/Tenant Portal.

## 2. Platform administrator flow (`admin`)

1. Open `/admin` and choose **Sign in with OIDC**; sign in as `admin` / `admin`.
2. Review the overview cards and the platform resource graph. Open the tabs:
   - **Tenants** shows `finance` and `retail` with owners, entitlements and zones;
   - **Namespaces** shows `finance-prod` and `retail-prod`;
   - **Gateways & egress** shows `shared-public`/`shared-private`,
     `edge-public`/`edge-private` GatewayClasses and shared-pool egress policies;
   - **Origin CAs** shows `staff-origin-ca`.
3. **Create a Tenant:** **Tenants → New Tenant**. Enter name `sandbox-demo`,
   quota `5`, region `paris`, an owner group such as
   `oidc:sandbox-portal-editors` with `edge-editor`, zones `example.com`, and pick
   the offered entitlements. Choose **Create Tenant** and confirm the row appears.
   Try typing an existing name (for example `retail`) to see the duplicate warning
   and disabled **Create Tenant**.
4. **Edit YAML safely:** click **Edit YAML** on `sandbox-demo`. Change
   `metadata.name`; observe the destructive warning and disabled **Apply changes**.
   Restore the name, change a quota or annotation, and apply. Then delete
   `sandbox-demo` with **Delete**.
5. **Apply YAML warning:** choose **Apply YAML** in Tenants. The template name
   already exists, so the dialog warns **“This will update an existing Tenant”**.
   Change `metadata.name` to a new name and observe **“This will create a new
   Tenant”**. Cancel without applying.
6. **Origin CA:** open **Origin CAs → New Origin CA**, enter a name such as
   `sandbox-demo-ca`, select `retail`, paste the certificate PEM from
   `tenants/paris/retail/origin-ca-staff.yaml`, and create it. Verify the row is
   listed, then delete it. Watch the Namespace initializer replicate/remove copies
   in Tenant Namespaces.
7. **Open a Tenant Namespace:** **Namespaces → retail-prod → Open in Portal**.
   Review overview, graph, resource tabs and the **Events** tab. Filter
   **Warnings** to see controller Events such as certificate configuration warnings
   or listener issues. Notice an Edit YAML dialog blocks renaming an object.

## 3. Tenant owner / editor flow (`editor`)

1. Open `/` and sign in as `editor` / `editor`.
2. In the header **Tenant Namespace** field enter `retail-prod` and choose **Load**.
   Review the overview, quota bars, protected metadata/rights, topology graph and
   Events.
3. Open **Backends → New**. Enter name `ui-demo-origin`, FQDN
   `ui-demo.origin.example.net`, port `443`, trust `System roots`; choose **Create**.
   Confirm the row shows `Accepted`.
4. Click **Edit YAML** on `ui-demo-origin`. Change `metadata.name` to
   `renamed-demo-origin`; see the fixed-name warning and disabled **Apply changes**.
   Restore the original name, add a harmless label in `metadata.labels`, and apply.
   Then delete `ui-demo-origin`.
5. Open **Apply YAML** on the Backends tab. The template targets an existing name
   (`portal-origin`), so the dialog warns this will update an existing Backend;
   change `metadata.name` to a new name and see the new-resource warning. Cancel.
6. Open **Routes**, inspect `shared-main` (90/10 weighted Backends) and
   `web-route`; verify status is `Accepted ✓`. Open **Events** and use **Warnings**.
7. Optional dedicated Gateway flow (you have the dedicated role):
   - **Gateways → New** create `demo-gateway` with class `edge-public`, hostname
     `demo.example.com`, Secret `web-tls` (already present), and listener `demo`.
   - **Routes → New** target parent kind `Gateway`, parent `demo-gateway`, section
     `demo`, hostname `demo.example.com`, Backend `dedicated-origin`; verify status.
   - **Egress → New** create `demo-egress` for Gateway `demo-gateway`, allow DNS,
     FQDN `dedicated.origin.example.net`, port `443`; verify `Valid ✓`.
   - Inspect the graph; delete the route, Gateway, egress policy and any temporary
     resources when done.
8. Delete the `sandbox-demo` Tenant edits you made in the admin flow? Admin deletes
   Tenants; editors can delete only Namespace resources.

## 4. Tenant viewer flow (`viewer`)

1. In a new browser context open `/` and sign in as `viewer` / `viewer`.
2. Load `retail-prod`. Browse overview, graph, all resource tabs and **Events**.
3. Try **New** on Backends (for example name `viewer-should-fail`) and **Create**.
   The dialog shows a Kubernetes 403 error such as
   `User "oidc:viewer" cannot patch resource "backends"`.
4. Open `/admin`; the page shows **Administrator access required** because
   Kubernetes denies cluster-scoped lists for the viewer identity.
5. Verify the CLI equivalent with the sandbox viewer token from
   [CLI and API automation](/guide/api-automation):
   `kubectl auth can-i create backends -n retail-prod` returns `no`.

## 5. API automation flow

In a terminal:

```bash
TOKEN="$(curl -sk -X POST https://localhost:8085/realms/edge/protocol/openid-connect/token \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d grant_type=password -d client_id=edge-portal -d client_secret=sandbox-secret \
  -d username=editor -d password=editor | jq -r .access_token)"

curl -sS -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/api/v1/me | jq '{authMode, username: .user.username, groups: .user.groups}'

curl -sS -H "Authorization: Bearer $TOKEN" \
  http://localhost:3000/api/v1/namespaces/retail-prod/overview \
  | jq '{namespace: .namespace.metadata.name,
         resources: (.resources | map_values(.items | length)),
         warningEvents: [.events[] | select(.type == "Warning") |
           {reason, object: (.involvedObject | "\(.kind)/\(.name)"), message}]}'
```

Use your actual Portal port if it is not `3000`.

## 6. Inspect the read-only Kubernetes view

Open `http://localhost:4466` for Headlamp. Its kubeconfig uses the
`kube-system/headlamp` ServiceAccount bound to `edge-sandbox-headlamp-viewer`
(`get/list/watch` only); it cannot create or delete resources. Use it to inspect
Pods, Events, Gateway API objects and CRDs behind the Portal views.

## 7. Reset

```bash
docker compose down          # stop/remove containers; keep k3s-data and TLS/kubeconfig volumes
docker compose down -v       # full reset: remove k3s-data (state + image cache), kubeconfig and TLS volumes
```

To run the sandbox API/UI tests locally after starting the stack, see
[CLI and API automation](/guide/api-automation) and
[Troubleshooting with Events](/guide/troubleshooting).
