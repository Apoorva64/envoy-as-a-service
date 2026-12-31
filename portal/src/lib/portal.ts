export type JsonObject = Record<string, unknown>;

export interface KubeMetadata {
  name: string;
  namespace?: string;
  uid?: string;
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
  ownerReferences?: unknown[];
  [key: string]: unknown;
}

export interface KubeObject {
  apiVersion?: string;
  kind?: string;
  metadata: KubeMetadata;
  spec?: JsonObject;
  status?: JsonObject;
  [key: string]: unknown;
}

export interface SessionResponse {
  authenticated: boolean;
  subject?: string;
  email?: string;
  name?: string;
  groups?: string[];
  expiresAt?: string;
  tokenExpiresAt?: string;
  csrfToken?: string;
  authMode?: string;
  user?: { username?: string; groups?: string[]; uid?: string };
}

export interface ResourceCollection {
  items: KubeObject[];
  error?: string;
}

export type ResourceKey =
  | "backends"
  | "issuers"
  | "certificates"
  | "listenersets"
  | "gateways"
  | "httproutes"
  | "egresspolicies";

export type WorkspaceTab = ResourceKey | "events";

export interface OverviewResponse {
  namespace: KubeObject;
  quotas: KubeObject[];
  resources: Record<ResourceKey, ResourceCollection>;
  events?: KubeObject[];
  warnings: string[];
}

export interface ResourceTab {
  key: ResourceKey;
  title: string;
  singularTitle: string;
  shortTitle: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
}

export const RESOURCE_TABS: ResourceTab[] = [
  {
    key: "backends",
    title: "Backends",
    singularTitle: "Backend",
    shortTitle: "Backends",
    description: "External HTTPS origins. Each Backend is one static FQDN with fixed SNI and an approved trust source.",
    emptyTitle: "No Backends yet",
    emptyDescription: "Create an external HTTPS origin before adding it to a route.",
  },
  {
    key: "issuers",
    title: "Issuers",
    singularTitle: "Issuer",
    shortTitle: "Issuers",
    description: "Team-owned namespaced cert-manager Issuers. ClusterIssuers are not writable by teams.",
    emptyTitle: "No Issuers yet",
    emptyDescription: "Create a namespaced Issuer (for example ACME or CA) for your Certificates.",
  },
  {
    key: "certificates",
    title: "Certificates",
    singularTitle: "Certificate",
    shortTitle: "Certificates",
    description: "Certificates must reference a local namespaced Issuer and write the TLS Secret used by your listener.",
    emptyTitle: "No Certificates yet",
    emptyDescription: "Create a Certificate and reference its Secret from a ListenerSet or Gateway.",
  },
  {
    key: "listenersets",
    title: "ListenerSets",
    singularTitle: "ListenerSet",
    shortTitle: "ListenerSets",
    description: "Shared Gateway listeners for this Tenant Namespace. Listener names follow <namespace>-<listenerset>.",
    emptyTitle: "No ListenerSets yet",
    emptyDescription: "Attach a shared Gateway listener after creating your TLS Secret.",
  },
  {
    key: "gateways",
    title: "Gateways",
    singularTitle: "Gateway",
    shortTitle: "Gateways",
    description: "Dedicated Gateways in this Namespace. Point your team DNS at the reported Gateway addresses.",
    emptyTitle: "No dedicated Gateways yet",
    emptyDescription: "Create a dedicated Gateway with an entitled GatewayClass and local TLS Secret.",
  },
  {
    key: "httproutes",
    title: "HTTPRoutes",
    singularTitle: "HTTPRoute",
    shortTitle: "Routes",
    description: "Routes need one explicit local parent and sectionName matching a listener hostname, plus local Backends.",
    emptyTitle: "No HTTPRoutes yet",
    emptyDescription: "Create a route after your Backend, TLS Certificate and listener exist.",
  },
  {
    key: "egresspolicies",
    title: "Egress policies",
    singularTitle: "Egress policy",
    shortTitle: "Egress",
    description: "CiliumNetworkPolicy allow rules for dedicated Gateway egress. The default baseline is empty.",
    emptyTitle: "Only the protected default-deny baseline",
    emptyDescription: "Dedicated Gateway egress is empty until you add a CiliumNetworkPolicy allowing DNS and approved origins.",
  },
];

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export interface ApiAuth {
  bearerToken: string;
  csrfToken: string;
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; auth: ApiAuth } = { auth: { bearerToken: "", csrfToken: "" } },
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.auth.bearerToken) {
    headers.Authorization = `Bearer ${options.auth.bearerToken}`;
  } else if (method !== "GET" && options.auth.csrfToken) {
    headers["X-CSRF-Token"] = options.auth.csrfToken;
  }
  const init: RequestInit = { method, headers, credentials: "same-origin" };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(options.body);
  }
  const response = await fetch(path, init);
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!response.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof (data as { error?: unknown }).error === "string"
        ? (data as { error: string }).error
        : `Request failed with HTTP ${response.status}`;
    throw new ApiError(response.status, message);
  }
  return data as T;
}

export async function fetchSession(): Promise<SessionResponse | null> {
  try {
    const response = await fetch("/api/session", { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) return null;
    const data = (await response.json()) as SessionResponse;
    return data.authenticated ? data : null;
  } catch {
    return null;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

export function isConditionTrue(condition: unknown): boolean {
  return Boolean(condition && typeof condition === "object" && (condition as { status?: string }).status === "True");
}

export interface StatusSummary {
  label: string;
  tone: "ok" | "warn" | "error" | "neutral";
  title?: string;
}

export function eventTimestamp(event: KubeObject): string {
  const series = event.series && typeof event.series === "object" ? (event.series as JsonObject) : {};
  for (const candidate of [
    event.lastTimestamp,
    series.lastObservedTime,
    event.eventTime,
    event.firstTimestamp,
    event.metadata?.creationTimestamp,
  ]) {
    if (typeof candidate === "string" && candidate.trim()) return candidate;
  }
  return "";
}

export function eventTimestampMillis(event: KubeObject): number {
  const timestamp = eventTimestamp(event);
  const parsed = timestamp ? Date.parse(timestamp) : NaN;
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function sortKubernetesEvents(events: KubeObject[]): KubeObject[] {
  return [...events].sort((a, b) => eventTimestampMillis(b) - eventTimestampMillis(a));
}

export function eventType(event: KubeObject): string {
  return typeof event.type === "string" && event.type ? event.type : "Normal";
}

export function eventReason(event: KubeObject): string {
  return typeof event.reason === "string" && event.reason ? event.reason : "Event";
}

export function eventMessage(event: KubeObject): string {
  return typeof event.message === "string" ? event.message : "";
}

export function eventCount(event: KubeObject): number {
  const series = event.series && typeof event.series === "object" ? (event.series as JsonObject) : {};
  const raw = event.count ?? series.count ?? 1;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

export function eventInvolvedObject(event: KubeObject): string {
  const involved = event.involvedObject && typeof event.involvedObject === "object" ? (event.involvedObject as JsonObject) : {};
  const kind = typeof involved.kind === "string" ? involved.kind : "";
  const name = typeof involved.name === "string" ? involved.name : "";
  if (!kind && !name) return "—";
  return [kind, name].filter(Boolean).join("/");
}

export function eventSource(event: KubeObject): string {
  const source = event.source && typeof event.source === "object" ? (event.source as JsonObject) : {};
  const component = source.component ?? event.reportingComponent ?? source.host;
  return typeof component === "string" && component ? component : "—";
}

export function statusOf(item: KubeObject): StatusSummary {
  const status = (item.status ?? {}) as JsonObject;
  const topLevelConditions = Array.isArray(status.conditions) ? (status.conditions as JsonObject[]) : [];
  const parentConditions = Array.isArray(status.parents)
    ? (status.parents as JsonObject[]).flatMap((parent) =>
        Array.isArray(parent.conditions) ? (parent.conditions as JsonObject[]) : [],
      )
    : [];
  // Gateway API routes report per-parent conditions under status.parents
  // instead of top-level status.conditions.
  const conditions = topLevelConditions.length ? topLevelConditions : parentConditions;
  for (const condition of parentConditions) {
    if ((condition.type === "Accepted" || condition.type === "ResolvedRefs") && condition.status === "False") {
      return {
        label: `${String(condition.type)}: ${String(condition.reason ?? "False")}`,
        tone: "error",
        title: typeof condition.message === "string" ? condition.message : undefined,
      };
    }
  }
  const priority = ["Ready", "Programmed", "Accepted", "ResolvedRefs", "Certificate"];
  for (const type of priority) {
    const condition = conditions.find((c) => c.type === type);
    if (!condition) continue;
    if (condition.status === "True") {
      const bad = conditions.find(
        (c) =>
          c.type !== type &&
          c.status === "False" &&
          ["Ready", "Programmed", "ResolvedRefs", "Accepted"].includes(String(c.type)),
      );
      if (bad) {
        return {
          label: `${String(bad.type)}: ${String(bad.reason ?? "False")}`,
          tone: "error",
          title: typeof bad.message === "string" ? bad.message : undefined,
        };
      }
      return { label: `${type} ✓`, tone: "ok", title: typeof condition.message === "string" ? condition.message : undefined };
    }
    return {
      label: `${type}: ${String(condition.reason ?? condition.status)}`,
      tone: condition.status === "False" ? "error" : "warn",
      title: typeof condition.message === "string" ? condition.message : undefined,
    };
  }
  if (conditions.length) {
    const condition = conditions[0];
    return {
      label: `${String(condition.type)}: ${condition.status === "True" ? "✓" : String(condition.reason ?? condition.status)}`,
      tone: condition.status === "True" ? "ok" : condition.status === "False" ? "error" : "warn",
      title: typeof condition.message === "string" ? condition.message : undefined,
    };
  }
  if (item.metadata?.labels?.["app.kubernetes.io/managed-by"] === "edge-namespace-initializer") {
    return { label: "Managed", tone: "neutral", title: "Controller-managed policy" };
  }
  return {
    label: item.kind === "CiliumNetworkPolicy" ? "Policy" : "No status yet",
    tone: "neutral",
  };
}

export function cleanForApply(item: KubeObject): KubeObject {
  const copy = JSON.parse(JSON.stringify(item)) as KubeObject;
  delete copy.status;
  if (copy.metadata) {
    for (const key of ["managedFields", "resourceVersion", "uid", "generation", "creationTimestamp", "selfLink"]) {
      delete copy.metadata[key];
    }
  }
  return copy;
}

export function dnsNamesFromText(value: string): string[] {
  return value
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function backendSummary(item: KubeObject): string {
  const endpoints = ((item.spec?.endpoints as JsonObject[] | undefined) ?? []) as JsonObject[];
  return endpoints
    .map((endpoint) => {
      const fqdn = endpoint.fqdn as JsonObject | undefined;
      return fqdn ? `${String(fqdn.hostname)}:${String(fqdn.port)}` : "?";
    })
    .join(", ");
}

export function backendTLSSummary(item: KubeObject): string {
  const tls = (item.spec?.tls ?? {}) as JsonObject;
  const refs = (tls.caCertificateRefs as JsonObject[] | undefined) ?? [];
  const trust = tls.wellKnownCACertificates ?? refs[0]?.name ?? "?";
  return `SNI ${String(tls.sni ?? "—")} · trust ${String(trust)}`;
}

export function issuerType(item: KubeObject): string {
  const spec = (item.spec ?? {}) as JsonObject;
  return ["selfSigned", "acme", "ca", "vault", "venafi", "external"].find((key) => key in spec) ?? "custom";
}

export function certificateSummary(item: KubeObject): string {
  const spec = (item.spec ?? {}) as JsonObject;
  const issuerRef = (spec.issuerRef ?? {}) as JsonObject;
  return `secret ${String(spec.secretName ?? "?")} · ${issuerRef.kind ?? "Issuer"}/${String(issuerRef.name ?? "?")}`;
}

export function listenerSummary(item: KubeObject): string[] {
  const listeners = ((item.spec?.listeners as JsonObject[] | undefined) ?? []) as JsonObject[];
  return listeners.map((listener) => {
    const tls = (listener.tls ?? {}) as JsonObject;
    const refs = ((tls.certificateRefs as JsonObject[] | undefined) ?? []) as JsonObject[];
    return `${String(listener.name)} · ${String(listener.hostname ?? "any")} · secret ${refs.map((ref) => String(ref.name)).join(", ")}`;
  });
}

export function parentSummary(item: KubeObject): string {
  const parent = (item.spec?.parentRef ?? {}) as JsonObject;
  if (!parent.name) return "—";
  return `${String(parent.kind ?? "Gateway")} ${parent.namespace ? `${String(parent.namespace)}/` : ""}${String(parent.name)}`;
}

export function routeParentsSummary(item: KubeObject): string {
  const parents = ((item.spec?.parentRefs as JsonObject[] | undefined) ?? []) as JsonObject[];
  return parents.map((parent) => `${String(parent.kind ?? "Gateway")} ${String(parent.name)}#${String(parent.sectionName ?? "?")}`).join(", ");
}

export function routeBackendsSummary(item: KubeObject): string {
  const rules = ((item.spec?.rules as JsonObject[] | undefined) ?? []) as JsonObject[];
  const refs: string[] = [];
  for (const rule of rules) {
    const backendRefs = ((rule.backendRefs as JsonObject[] | undefined) ?? []) as JsonObject[];
    for (const ref of backendRefs) {
      refs.push(`${String(ref.name)}${ref.weight !== undefined ? `:${String(ref.weight)}` : ""}`);
    }
  }
  return refs.join(", ");
}

export function egressSummary(item: KubeObject): string {
  const egress = ((item.spec?.egress as JsonObject[] | undefined) ?? []) as JsonObject[];
  if (!egress.length || egress.every((rule) => Object.keys(rule).length === 0)) {
    return item.spec?.egress ? "empty default-deny (egress: [{}])" : "empty egress";
  }
  const fqdns: string[] = [];
  for (const rule of egress) {
    const names = ((rule.toFQDNs as JsonObject[] | undefined) ?? []) as JsonObject[];
    for (const entry of names) {
      if (typeof entry.matchName === "string") fqdns.push(entry.matchName);
    }
  }
  return fqdns.length ? `FQDNs: ${fqdns.join(", ")}` : `${egress.length} egress rule(s)`;
}

export function gatewayAddressSummary(item: KubeObject): string {
  const addresses = ((item.status?.addresses as JsonObject[] | undefined) ?? []) as JsonObject[];
  return addresses.map((address) => String(address.value)).join(", ");
}

export function resourceTemplates(namespace: string): Record<ResourceKey, KubeObject> {
  return {
    backends: {
      apiVersion: "gateway.envoyproxy.io/v1alpha1",
      kind: "Backend",
      metadata: { name: "portal-origin", namespace },
      spec: {
        endpoints: [{ fqdn: { hostname: "portal.origin.example.net", port: 443 } }],
        tls: { sni: "portal.origin.example.net", wellKnownCACertificates: "System" },
      },
    },
    issuers: {
      apiVersion: "cert-manager.io/v1",
      kind: "Issuer",
      metadata: { name: "portal-issuer", namespace },
      spec: { selfSigned: {} },
    },
    certificates: {
      apiVersion: "cert-manager.io/v1",
      kind: "Certificate",
      metadata: { name: "portal-tls", namespace },
      spec: {
        secretName: `${namespace}-portal-tls`,
        dnsNames: ["portal.example.com"],
        issuerRef: { group: "cert-manager.io", kind: "Issuer", name: "portal-issuer" },
        privateKey: { algorithm: "ECDSA", size: 256, rotationPolicy: "Always" },
        usages: ["server auth", "digital signature", "key encipherment"],
      },
    },
    listenersets: {
      apiVersion: "gateway.networking.k8s.io/v1",
      kind: "ListenerSet",
      metadata: { name: "portal", namespace },
      spec: {
        parentRef: { name: "shared-public", namespace: "edge-public-system" },
        listeners: [
          {
            name: `${namespace}-portal`,
            hostname: "portal.example.com",
            port: 443,
            protocol: "HTTPS",
            tls: { mode: "Terminate", certificateRefs: [{ kind: "Secret", name: `${namespace}-portal-tls` }] },
            allowedRoutes: { namespaces: { from: "Same" }, kinds: [{ kind: "HTTPRoute" }] },
          },
        ],
      },
    },
    gateways: {
      apiVersion: "gateway.networking.k8s.io/v1",
      kind: "Gateway",
      metadata: { name: "web", namespace },
      spec: {
        gatewayClassName: "edge-public",
        listeners: [
          {
            name: "web",
            hostname: "dedicated.example.com",
            port: 443,
            protocol: "HTTPS",
            tls: { mode: "Terminate", certificateRefs: [{ kind: "Secret", name: "web-tls" }] },
            allowedRoutes: { namespaces: { from: "Same" }, kinds: [{ kind: "HTTPRoute" }] },
          },
        ],
      },
    },
    httproutes: {
      apiVersion: "gateway.networking.k8s.io/v1",
      kind: "HTTPRoute",
      metadata: { name: "main", namespace },
      spec: {
        parentRefs: [
          {
            group: "gateway.networking.k8s.io",
            kind: "ListenerSet",
            name: "portal",
            sectionName: `${namespace}-portal`,
          },
        ],
        hostnames: ["portal.example.com"],
        rules: [
          {
            matches: [{ path: { type: "PathPrefix", value: "/" } }],
            timeouts: { request: "15s" },
            backendRefs: [{ group: "gateway.envoyproxy.io", kind: "Backend", name: "portal-origin", weight: 100 }],
          },
        ],
      },
    },
    egresspolicies: {
      apiVersion: "cilium.io/v2",
      kind: "CiliumNetworkPolicy",
      metadata: { name: "web-egress", namespace },
      spec: {
        endpointSelector: { matchLabels: { "gateway.envoyproxy.io/owning-gateway-name": "web" } },
        egress: [
          {
            toEndpoints: [{ matchLabels: { "k8s:io.kubernetes.pod.namespace": "kube-system", "k8s-app": "kube-dns" } }],
            toPorts: [{ ports: [{ port: "53", protocol: "UDP" }, { port: "53", protocol: "TCP" }] }],
          },
          {
            toFQDNs: [{ matchName: "dedicated.origin.example.net" }],
            toPorts: [{ ports: [{ port: "443", protocol: "TCP" }] }],
          },
        ],
      },
    },
  };
}

export function validNamespaceName(name: string): boolean {
  return name.length > 0 && name.length <= 63 && /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(name);
}

export async function fetchMe(auth: ApiAuth): Promise<SessionResponse> {
  return apiRequest<SessionResponse>("/api/v1/me", { auth });
}

export async function fetchOverview(namespace: string, auth: ApiAuth): Promise<OverviewResponse> {
  return apiRequest<OverviewResponse>(`/api/v1/namespaces/${encodeURIComponent(namespace)}/overview`, { auth });
}

export async function applyPortalResource(
  namespace: string,
  resourceKey: ResourceKey,
  object: KubeObject,
  auth: ApiAuth,
): Promise<KubeObject> {
  return apiRequest<KubeObject>(`/api/v1/namespaces/${encodeURIComponent(namespace)}/resources/${encodeURIComponent(resourceKey)}`, {
    method: "POST",
    body: object,
    auth,
  });
}

export async function deletePortalResource(
  namespace: string,
  resourceKey: ResourceKey,
  name: string,
  auth: ApiAuth,
): Promise<{ deleted: boolean }> {
  return apiRequest<{ deleted: boolean }>(
    `/api/v1/namespaces/${encodeURIComponent(namespace)}/resources/${encodeURIComponent(resourceKey)}/${encodeURIComponent(name)}`,
    { method: "DELETE", auth },
  );
}

export async function refreshPortalSession(auth: ApiAuth): Promise<SessionResponse> {
  return apiRequest<SessionResponse>("/api/session/refresh", { method: "POST", auth });
}

export async function logoutPortal(auth: ApiAuth): Promise<{ loggedOut: boolean }> {
  return apiRequest<{ loggedOut: boolean }>("/auth/logout", { method: "POST", auth });
}

export function bearerIdentity(me: SessionResponse | null): { name: string; detail: string } {
  if (!me) return { name: "Bearer token", detail: "Not verified" };
  const user = me.user;
  if (user?.username) {
    return {
      name: user.username,
      detail: user.groups?.length ? user.groups.join(", ") : "Authenticated via Kubernetes",
    };
  }
  return { name: "Bearer token", detail: "Validated by the Portal API" };
}

export interface AdminOverviewResponse {
  tenants: KubeObject[];
  namespaces: KubeObject[];
  sharedGateways: KubeObject[];
  gatewayClasses: KubeObject[];
  egressPolicies: KubeObject[];
  originCAs: KubeObject[];
  warnings: string[];
}

export function entitlementKeysFromResources(
  sharedGateways: KubeObject[],
  gatewayClasses: KubeObject[],
): Array<{ key: string; label: string }> {
  const fallback = ["shared-public", "shared-private", "dedicated-public", "dedicated-private"];
  const seen = new Set<string>();
  const out: Array<{ key: string; label: string }> = [];
  const add = (key: string, description: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ key, label: `${key} (${description})` });
  };
  for (const gateway of sharedGateways) {
    const labels = gateway.metadata.labels ?? {};
    const exposure = labels["edge.example.com/exposure"] ?? "";
    if (!exposure) continue;
    add(
      labels["edge.example.com/entitlement"] || `shared-${exposure}`,
      `${gateway.metadata.namespace ?? "?"}/${gateway.metadata.name}`,
    );
  }
  for (const cls of gatewayClasses) {
    const labels = cls.metadata.labels ?? {};
    const exposure = labels["edge.example.com/exposure"] ?? "";
    if (!exposure) continue;
    add(labels["edge.example.com/entitlement"] || `dedicated-${exposure}`, `class ${cls.metadata.name}`);
  }
  return out.length ? out : fallback.map((key) => ({ key, label: key }));
}

export function metadataLabel(item: KubeObject | undefined, key: string): string {
  const value = item?.metadata?.labels?.[key];
  return typeof value === "string" ? value : "";
}

export function metadataAnnotation(item: KubeObject | undefined, key: string): string {
  const value = item?.metadata?.annotations?.[key];
  return typeof value === "string" ? value : "";
}

export async function fetchAdminOverview(auth: ApiAuth): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>("/api/v1/admin/overview", { auth });
}

export async function applyAdminTenant(object: KubeObject, auth: ApiAuth): Promise<KubeObject> {
  return apiRequest<KubeObject>("/api/v1/admin/tenants", { method: "POST", body: object, auth });
}

export async function deleteAdminTenant(name: string, auth: ApiAuth): Promise<{ deleted: boolean }> {
  return apiRequest<{ deleted: boolean }>(`/api/v1/admin/tenants/${encodeURIComponent(name)}`, {
    method: "DELETE",
    auth,
  });
}

export async function applyAdminOriginCA(object: KubeObject, auth: ApiAuth): Promise<KubeObject> {
  return apiRequest<KubeObject>("/api/v1/admin/origincas", { method: "POST", body: object, auth });
}

export async function deleteAdminOriginCA(name: string, auth: ApiAuth): Promise<{ deleted: boolean }> {
  return apiRequest<{ deleted: boolean }>(`/api/v1/admin/origincas/${encodeURIComponent(name)}`, {
    method: "DELETE",
    auth,
  });
}

export interface TenantNamespaceEntry {
  name: string;
  overview?: OverviewResponse;
  error?: string;
}

export interface TenantOverviewResponse {
  tenant: string;
  scope: "cluster" | "namespace";
  restricted: boolean;
  tenantObject: KubeObject | null;
  namespaces: TenantNamespaceEntry[];
  warnings: string[];
}

export async function fetchTenantOverview(
  params: { tenant?: string; namespace?: string },
  auth: ApiAuth,
): Promise<TenantOverviewResponse> {
  const query = new URLSearchParams();
  if (params.tenant) query.set("tenant", params.tenant);
  if (params.namespace) query.set("namespace", params.namespace);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return apiRequest<TenantOverviewResponse>(`/api/v1/tenant/overview${suffix}`, { auth });
}
