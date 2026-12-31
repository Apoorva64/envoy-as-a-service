"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  CircleAlert,
  FileCode2,
  Globe2,
  KeyRound,
  Layers3,
  Loader2,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { AdminOriginCADialog, AdminTenantDialog, AdminYamlDialog } from "@/components/portal/admin-dialogs";
import { IdentityPill, Logo, PortalNav } from "@/components/portal/chrome";
import { StatusBadge } from "@/components/portal/status-badge";
import { TopologyGraph } from "@/components/portal/topology-graph";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ApiError,
  applyAdminOriginCA,
  applyAdminTenant,
  bearerIdentity,
  cleanForApply,
  deleteAdminOriginCA,
  deleteAdminTenant,
  egressSummary,
  entitlementKeysFromResources,
  errorMessage,
  fetchAdminOverview,
  fetchMe,
  fetchSession,
  gatewayAddressSummary,
  listenerSummary,
  logoutPortal,
  metadataAnnotation,
  metadataLabel,
  refreshPortalSession,
  statusOf,
  type AdminOverviewResponse,
  type ApiAuth,
  type JsonObject,
  type KubeObject,
  type SessionResponse,
} from "@/lib/portal";
import { buildPlatformTopology } from "@/lib/topology";
import { toYaml, toYamlInline } from "@/lib/yaml";

const BEARER_STORAGE_KEY = "edge_bearer";

type AdminTab = "tenants" | "namespaces" | "origincas" | "gateways";

const ADMIN_TABS: Array<{ key: AdminTab; label: string; title: string; description: string }> = [
  {
    key: "tenants",
    label: "Tenants",
    title: "Capsule Tenants",
    description: "Administrator-owned Tenants. Annotations are the authority for entitlements and allowed DNS zones.",
  },
  {
    key: "namespaces",
    label: "Namespaces",
    title: "Tenant Namespaces",
    description: "Namespaces carrying capsule.clastix.io/tenant. Metadata and baselines are reconciled by the Namespace initializer.",
  },
  {
    key: "origincas",
    label: "Origin CAs",
    title: "Origin CA trust",
    description: "Administrator-approved public CA bundles in edge-platform-system, replicated into every Namespace of the Tenant.",
  },
  {
    key: "gateways",
    label: "Gateways & egress",
    title: "Shared Gateways and egress",
    description: "Read-only view of platform-owned shared Gateways and namespaced shared-pool Cilium egress policies.",
  },
];

type TenantDialogState = { mode: "create" } | { mode: "apply" } | { mode: "edit"; tenant: KubeObject };
type OriginCADialogState = { mode: "create" } | { mode: "apply" } | { mode: "edit"; item: KubeObject };
interface AdminDeleteTarget {
  kind: "tenant" | "originca";
  name: string;
}

function sessionAsMe(session: SessionResponse): SessionResponse {
  return { ...session, authMode: "session" };
}

function asRecord(value: unknown): JsonObject {
  return value && typeof value === "object" ? (value as JsonObject) : {};
}

function asArray(value: unknown): JsonObject[] {
  return Array.isArray(value) ? (value as JsonObject[]) : [];
}

function tenantOwners(tenant: KubeObject): Array<{ name: string; roles: string[] }> {
  const spec = asRecord(tenant.spec);
  return asArray(spec.owners).map((owner) => ({
    name: String(owner.name ?? "?"),
    roles: Array.isArray(owner.clusterRoles) ? owner.clusterRoles.map(String) : [],
  }));
}

function tenantRightsSummary(tenant: KubeObject): {
  entitlements: string[];
  zones: string[];
  classes: string;
  region: string;
} {
  const annotations = tenant.metadata?.annotations ?? {};
  const labels = tenant.metadata?.labels ?? {};
  const split = (value: string | undefined) =>
    (value ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  return {
    entitlements: split(annotations["edge.example.com/entitlements"]),
    zones: split(annotations["edge.example.com/zones"]),
    classes: annotations["edge.example.com/classes"] ?? "—",
    region: labels["edge.example.com/region"] ?? "—",
  };
}

function certSummary(item: KubeObject): string {
  const data = asRecord(item.data);
  const pem = typeof data["ca.crt"] === "string" ? data["ca.crt"] : "";
  const count = (pem.match(/-----BEGIN CERTIFICATE-----/g) ?? []).length;
  return `${count} certificate${count === 1 ? "" : "s"} · ${pem.length.toLocaleString()} bytes`;
}

function summaryCard(label: string, value: string | number, note: string, Icon: React.ComponentType<{ className?: string }>) {
  return (
    <Card key={label} size="sm" className="relative overflow-hidden">
      <CardHeader>
        <CardDescription className="text-[0.7rem] font-semibold uppercase tracking-wider">{label}</CardDescription>
        <CardAction>
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" />
          </span>
        </CardAction>
        <CardTitle className="text-2xl font-bold tracking-tight tabular-nums">{value}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="truncate text-xs text-muted-foreground">{note}</p>
      </CardContent>
    </Card>
  );
}

function TenantTable({
  tenants,
  namespaces,
  onEdit,
  onDelete,
}: {
  tenants: KubeObject[];
  namespaces: KubeObject[];
  onEdit: (tenant: KubeObject) => void;
  onDelete: (tenant: KubeObject) => void;
}) {
  const sorted = useMemo(() => [...tenants].sort((a, b) => a.metadata.name.localeCompare(b.metadata.name)), [tenants]);
  if (!sorted.length) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
        <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Users className="size-5" />
        </div>
        <p className="font-medium">No Tenants yet</p>
        <p className="max-w-md text-sm text-muted-foreground">Create a Tenant to onboard an organization and its owner groups.</p>
      </div>
    );
  }
  return (
    <Table>
      <TableHeader className="bg-muted/30">
        <TableRow className="hover:bg-transparent">
          {["Tenant", "Owner groups", "Entitlements", "Zones", "Namespaces", "Actions"].map((header) => (
            <TableHead key={header} className="px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map((tenant) => {
          const owners = tenantOwners(tenant);
          const info = tenantRightsSummary(tenant);
          const namespaceCount = namespaces.filter(
            (namespace) => metadataLabel(namespace, "capsule.clastix.io/tenant") === tenant.metadata.name,
          ).length;
          const quota = asRecord(asRecord(tenant.spec).namespaceOptions).quota;
          return (
            <TableRow key={tenant.metadata.name} className="align-top">
              <TableCell className="px-4 py-3 align-top">
                <div className="font-medium">{tenant.metadata.name}</div>
                <div className="mt-0.5 text-xs text-muted-foreground">region {info.region}</div>
              </TableCell>
              <TableCell className="px-4 py-3 align-top whitespace-normal">
                <div className="grid gap-1.5">
                  {owners.length ? (
                    owners.map((owner) => (
                      <div key={owner.name} className="text-xs">
                        <span className="font-mono">{owner.name}</span>
                        <span className="ml-1.5 text-muted-foreground">→ {owner.roles.join(", ") || "—"}</span>
                      </div>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground">No owners</span>
                  )}
                </div>
              </TableCell>
              <TableCell className="px-4 py-3 align-top whitespace-normal">
                <div className="flex max-w-72 flex-wrap gap-1">
                  {info.entitlements.map((entitlement) => (
                    <Badge key={entitlement} variant="secondary" className="font-mono text-[0.68rem]">
                      {entitlement}
                    </Badge>
                  ))}
                </div>
                <div className="mt-1 text-[0.7rem] text-muted-foreground">classes: {info.classes}</div>
              </TableCell>
              <TableCell className="px-4 py-3 align-top whitespace-normal">
                <div className="max-w-56 font-mono text-xs text-muted-foreground">{info.zones.join(", ") || "—"}</div>
              </TableCell>
              <TableCell className="px-4 py-3 align-top">
                <div className="font-mono text-sm">{namespaceCount}</div>
                <div className="text-xs text-muted-foreground">Capsule quota {String(quota ?? "—")}</div>
              </TableCell>
              <TableCell className="px-4 py-3 align-top">
                <div className="flex justify-end gap-1.5">
                  <Button variant="ghost" size="sm" onClick={() => onEdit(tenant)}>
                    <Pencil className="size-3.5" />
                    Edit YAML
                  </Button>
                  <Button variant="destructive" size="sm" onClick={() => onDelete(tenant)} aria-label={`Delete Tenant ${tenant.metadata.name}`}>
                    <Trash2 className="size-3.5" />
                    Delete
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function NamespaceTable({ namespaces }: { namespaces: KubeObject[] }) {
  const sorted = useMemo(() => [...namespaces].sort((a, b) => a.metadata.name.localeCompare(b.metadata.name)), [namespaces]);
  if (!sorted.length) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
        <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Boxes className="size-5" />
        </div>
        <p className="font-medium">No Tenant Namespaces yet</p>
        <p className="max-w-md text-sm text-muted-foreground">
          Team Tenant owners create Namespaces through Capsule with the capsule.clastix.io/tenant label.
        </p>
      </div>
    );
  }
  return (
    <Table>
      <TableHeader className="bg-muted/30">
        <TableRow className="hover:bg-transparent">
          {["Namespace", "Tenant", "Initializer metadata", "Zones / entitlements", "Actions"].map((header) => (
            <TableHead key={header} className="px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map((namespace) => {
          const ready = metadataAnnotation(namespace, "edge.example.com/metadata-ready") === "true";
          const error = metadataAnnotation(namespace, "edge.example.com/metadata-error");
          const tenantName = metadataLabel(namespace, "capsule.clastix.io/tenant");
          return (
            <TableRow key={namespace.metadata.name} className="align-top">
              <TableCell className="px-4 py-3 align-top">
                <div className="font-mono text-sm font-medium">{namespace.metadata.name}</div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {metadataLabel(namespace, "edge.example.com/organization") || "uninitialized"}
                </div>
              </TableCell>
              <TableCell className="px-4 py-3 align-top">
                <Badge variant="outline" className="font-mono text-[0.7rem]">
                  {tenantName || "—"}
                </Badge>
              </TableCell>
              <TableCell className="px-4 py-3 align-top whitespace-normal">
                <Badge
                  variant="outline"
                  className={
                    ready
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-amber-200 bg-amber-50 text-amber-700"
                  }
                >
                  {ready ? "metadata-ready=true" : "not ready"}
                </Badge>
                {error ? <div className="mt-1 max-w-72 text-xs text-destructive">{error}</div> : null}
              </TableCell>
              <TableCell className="px-4 py-3 align-top whitespace-normal">
                <div className="max-w-72 font-mono text-xs text-muted-foreground">
                  {metadataAnnotation(namespace, "edge.example.com/zones") || "no zones"}
                </div>
                <div className="mt-1 max-w-72 text-[0.7rem] text-muted-foreground">
                  {metadataAnnotation(namespace, "edge.example.com/entitlements") || "no entitlements"}
                </div>
              </TableCell>
              <TableCell className="px-4 py-3 align-top text-right">
                <Link
                  href={`/?namespace=${encodeURIComponent(namespace.metadata.name)}`}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-[0.8rem] font-medium transition-colors hover:bg-muted"
                >
                  Open in Portal
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function OriginCATable({
  items,
  onEdit,
  onDelete,
}: {
  items: KubeObject[];
  onEdit: (item: KubeObject) => void;
  onDelete: (item: KubeObject) => void;
}) {
  const sorted = useMemo(() => [...items].sort((a, b) => a.metadata.name.localeCompare(b.metadata.name)), [items]);
  if (!sorted.length) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
        <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <KeyRound className="size-5" />
        </div>
        <p className="font-medium">No origin CA sources</p>
        <p className="max-w-md text-sm text-muted-foreground">
          Add an approved public CA bundle to replicate into every Namespace of a Tenant.
        </p>
      </div>
    );
  }
  return (
    <Table>
      <TableHeader className="bg-muted/30">
        <TableRow className="hover:bg-transparent">
          {["ConfigMap", "Tenant", "Certificate bundle", "Actions"].map((header) => (
            <TableHead key={header} className="px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map((item) => (
          <TableRow key={item.metadata.name} className="align-top">
            <TableCell className="px-4 py-3 align-top">
              <div className="font-mono text-sm font-medium">{item.metadata.name}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">{item.metadata.namespace ?? "edge-platform-system"}</div>
            </TableCell>
            <TableCell className="px-4 py-3 align-top">
              <Badge variant="secondary" className="font-mono text-[0.7rem]">
                {metadataLabel(item, "edge.example.com/origin-ca-tenant") || "—"}
              </Badge>
            </TableCell>
            <TableCell className="px-4 py-3 align-top">
              <div className="text-sm">{certSummary(item)}</div>
              <div className="mt-0.5 font-mono text-[0.7rem] text-muted-foreground">data.ca.crt · public certificate only</div>
            </TableCell>
            <TableCell className="px-4 py-3 align-top">
              <div className="flex justify-end gap-1.5">
                <Button variant="ghost" size="sm" onClick={() => onEdit(item)}>
                  <Pencil className="size-3.5" />
                  Edit YAML
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => onDelete(item)}
                  aria-label={`Delete origin CA ${item.metadata.name}`}
                >
                  <Trash2 className="size-3.5" />
                  Delete
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function SharedGatewaysPanel({
  gateways,
  gatewayClasses,
  egressPolicies,
}: {
  gateways: KubeObject[];
  gatewayClasses: KubeObject[];
  egressPolicies: KubeObject[];
}) {
  const sortedGateways = useMemo(
    () => [...gateways].sort((a, b) => `${a.metadata.namespace}/${a.metadata.name}`.localeCompare(`${b.metadata.namespace}/${b.metadata.name}`)),
    [gateways],
  );
  const sortedClasses = useMemo(
    () => [...gatewayClasses].sort((a, b) => a.metadata.name.localeCompare(b.metadata.name)),
    [gatewayClasses],
  );
  const sortedEgress = useMemo(
    () => [...egressPolicies].sort((a, b) => `${a.metadata.namespace}/${a.metadata.name}`.localeCompare(`${b.metadata.namespace}/${b.metadata.name}`)),
    [egressPolicies],
  );
  return (
    <div className="grid gap-5">
      <Alert>
        <Server className="text-muted-foreground" />
        <AlertTitle>Administrator/GitOps owned</AlertTitle>
        <AlertDescription>
          Shared Gateways and shared-pool Cilium egress policies are intentionally read-only in the admin console. Change
          them through the reviewed platform repository; teams cannot edit shared-pool policy.
        </AlertDescription>
      </Alert>

      <Card className="overflow-hidden py-0">
        <CardHeader className="border-b py-4">
          <CardTitle className="flex items-center gap-2">
            <Layers3 className="size-4 text-primary" />
            Shared Gateways
          </CardTitle>
          <CardDescription>Listener delegation and status addresses used by team DNS.</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          {sortedGateways.length ? (
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow className="hover:bg-transparent">
                  {["Gateway", "Class", "Listeners", "Addresses", "Status"].map((header) => (
                    <TableHead key={header} className="px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {header}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedGateways.map((gateway) => (
                  <TableRow key={`${gateway.metadata.namespace}/${gateway.metadata.name}`} className="align-top">
                    <TableCell className="px-4 py-3 align-top">
                      <div className="font-medium">{gateway.metadata.name}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">{gateway.metadata.namespace}</div>
                    </TableCell>
                    <TableCell className="px-4 py-3 align-top font-mono text-xs">
                      {String(asRecord(gateway.spec).gatewayClassName ?? "—")}
                    </TableCell>
                    <TableCell className="px-4 py-3 align-top whitespace-normal">
                      <div className="grid max-w-xl gap-1">
                        {listenerSummary(gateway).map((listener) => (
                          <span key={listener} className="font-mono text-xs text-muted-foreground">
                            {listener}
                          </span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3 align-top font-mono text-xs">
                      {gatewayAddressSummary(gateway) || "not assigned yet"}
                    </TableCell>
                    <TableCell className="px-4 py-3 align-top">
                      <StatusBadge status={statusOf(gateway)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="px-6 py-10 text-center text-sm text-muted-foreground">No shared Gateways found.</div>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden py-0">
        <CardHeader className="border-b py-4">
          <CardTitle className="flex items-center gap-2">
            <Globe2 className="size-4 text-primary" />
            Platform GatewayClasses
          </CardTitle>
          <CardDescription>
            Administrator/GitOps-owned classes used for dedicated Gateways. Their exposure and entitlement labels define the
            entitlement keys Tenants can request.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          {sortedClasses.length ? (
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow className="hover:bg-transparent">
                  {["GatewayClass", "Exposure", "Entitlement", "Controller"].map((header) => (
                    <TableHead key={header} className="px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {header}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedClasses.map((cls) => {
                  const labels = cls.metadata.labels ?? {};
                  const exposure = labels["edge.example.com/exposure"] ?? "—";
                  const entitlement = labels["edge.example.com/entitlement"] || (exposure !== "—" ? `dedicated-${exposure}` : "—");
                  return (
                    <TableRow key={cls.metadata.name} className="align-top">
                      <TableCell className="px-4 py-3 align-top font-mono text-sm font-medium">{cls.metadata.name}</TableCell>
                      <TableCell className="px-4 py-3 align-top">
                        <Badge variant="secondary" className="font-mono text-[0.7rem]">
                          {exposure}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-3 align-top font-mono text-xs text-muted-foreground">{entitlement}</TableCell>
                      <TableCell className="px-4 py-3 align-top font-mono text-xs text-muted-foreground">
                        {String(asRecord(cls.spec).controllerName ?? "—")}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <div className="px-6 py-10 text-center text-sm text-muted-foreground">No platform GatewayClasses found.</div>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden py-0">
        <CardHeader className="border-b py-4">
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" />
            Shared-pool egress policies
          </CardTitle>
          <CardDescription>CiliumNetworkPolicy allowlists in shared Gateway namespaces; additive and administrator-managed.</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          {sortedEgress.length ? (
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow className="hover:bg-transparent">
                  {["Policy", "Namespace", "Endpoint selector", "Egress allow rules"].map((header) => (
                    <TableHead key={header} className="px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {header}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedEgress.map((policy) => (
                  <TableRow key={`${policy.metadata.namespace}/${policy.metadata.name}`} className="align-top">
                    <TableCell className="px-4 py-3 align-top font-medium">{policy.metadata.name}</TableCell>
                    <TableCell className="px-4 py-3 align-top font-mono text-xs text-muted-foreground">
                      {policy.metadata.namespace}
                    </TableCell>
                    <TableCell className="px-4 py-3 align-top whitespace-normal">
                      <span className="font-mono text-xs text-muted-foreground">
                        {toYamlInline(asRecord(asRecord(policy.spec).endpointSelector))}
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3 align-top whitespace-normal">
                      <span className="font-mono text-xs text-muted-foreground">{egressSummary(policy)}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="px-6 py-10 text-center text-sm text-muted-foreground">No shared-pool egress policies found.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function AdminLoading() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-28 text-muted-foreground">
      <Loader2 className="size-7 animate-spin text-primary" />
      <div className="space-y-1 text-center">
        <p className="text-sm font-medium text-foreground">Loading admin data</p>
        <p className="text-xs">Reading Kubernetes as your signed-in identity.</p>
      </div>
    </div>
  );
}

export function AdminApp() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [bearerToken, setBearerToken] = useState("");
  const [me, setMe] = useState<SessionResponse | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [tokenDialogOpen, setTokenDialogOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [authTokenInput, setAuthTokenInput] = useState("");
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminErrorStatus, setAdminErrorStatus] = useState<number | null>(null);
  const [tab, setTab] = useState<AdminTab>("tenants");
  const [tenantDialog, setTenantDialog] = useState<TenantDialogState | null>(null);
  const [originDialog, setOriginDialog] = useState<OriginCADialogState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminDeleteTarget | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isBearer = Boolean(bearerToken);
  const authenticated = Boolean(me);
  const auth = useMemo<ApiAuth>(
    () => ({ bearerToken, csrfToken: isBearer ? "" : (session?.csrfToken ?? "") }),
    [bearerToken, isBearer, session?.csrfToken],
  );

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      let storedToken = "";
      try {
        storedToken = sessionStorage.getItem(BEARER_STORAGE_KEY) ?? "";
      } catch {
        // Storage can be disabled; continue with in-memory auth.
      }
      const activeSession = await fetchSession();
      if (cancelled) return;
      let activeToken = storedToken;
      let nextMe: SessionResponse | null = null;
      let bootError: string | null = null;
      if (storedToken) {
        try {
          nextMe = await fetchMe({ bearerToken: storedToken, csrfToken: "" });
        } catch (error) {
          if (cancelled) return;
          if (error instanceof ApiError && error.status === 401) {
            activeToken = "";
            try {
              sessionStorage.removeItem(BEARER_STORAGE_KEY);
            } catch {
              // Ignore storage failures.
            }
            bootError = "Your saved bearer token was rejected. Sign in with OIDC or enter a new token.";
          } else {
            nextMe = { authenticated: true, authMode: "bearer" };
            bootError = errorMessage(error);
          }
        }
      }
      if (!nextMe && activeSession) nextMe = sessionAsMe(activeSession);
      if (cancelled) return;
      setSession(activeSession);
      setBearerToken(activeToken);
      setMe(nextMe);
      setAuthError(bootError);
      setBooting(false);
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUnauthorized = useCallback(
    (message: string, bearer: boolean) => {
      if (bearer) {
        setAdminError(`${message}. Check or replace your bearer token.`);
        setTokenDialogOpen(true);
      } else {
        setSession(null);
        setMe(null);
        setOverview(null);
        setAdminError(null);
        setAdminErrorStatus(null);
        setAuthError("Your session expired. Sign in again.");
      }
    },
    [],
  );

  const loadAdminData = useCallback(
    async (options: { silent?: boolean; overrideAuth?: ApiAuth } = {}): Promise<AdminOverviewResponse | null> => {
      const requestAuth = options.overrideAuth ?? auth;
      setLoading(true);
      setAdminError(null);
      setAdminErrorStatus(null);
      try {
        const data = await fetchAdminOverview(requestAuth);
        setOverview(data);
        if (!options.silent) toast.success("Admin data refreshed");
        return data;
      } catch (error) {
        const status = error instanceof ApiError ? error.status : null;
        if (status === 401) {
          handleUnauthorized(errorMessage(error), Boolean(requestAuth.bearerToken));
        } else {
          setOverview(null);
          setAdminError(errorMessage(error));
          setAdminErrorStatus(status);
        }
        return null;
      } finally {
        setLoading(false);
      }
    },
    [auth, handleUnauthorized],
  );

  useEffect(() => {
    if (booting || !authenticated) return;
    const timer = window.setTimeout(() => {
      void loadAdminData({ silent: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [booting, authenticated, loadAdminData]);

  const identity = useMemo(() => {
    if (isBearer) {
      const info = bearerIdentity(me);
      return { name: info.name, detail: info.detail };
    }
    if (!me) return { name: "", detail: "" };
    const name = me.name || me.email || me.subject || "Signed in";
    const detailParts = [me.email && me.email !== name ? me.email : "", ...(me.groups ?? [])].filter(Boolean);
    return { name, detail: detailParts.join(" · ") || "OIDC session" };
  }, [isBearer, me]);

  const handleLogin = () => {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    const loginUrl = new URL("/auth/login", window.location.origin);
    loginUrl.searchParams.set("return_to", returnTo);
    window.location.assign(loginUrl.toString());
  };

  const handleSessionRefresh = async () => {
    if (!session) return;
    setAuthBusy(true);
    try {
      const updated = await refreshPortalSession({ bearerToken: "", csrfToken: session.csrfToken ?? "" });
      const next = sessionAsMe(updated);
      setSession(next);
      setMe(next);
      setAuthError(null);
      toast.success("Session refreshed");
      await loadAdminData({ silent: true, overrideAuth: { bearerToken: "", csrfToken: next.csrfToken ?? "" } });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSession(null);
        setMe(null);
        setOverview(null);
        setAuthError("Your session expired. Sign in again.");
      } else {
        toast.error("Could not refresh the session", { description: errorMessage(error) });
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (!session) return;
    setAuthBusy(true);
    try {
      await logoutPortal({ bearerToken: "", csrfToken: session.csrfToken ?? "" });
      setSession(null);
      setMe(null);
      setOverview(null);
      setAuthError(null);
      setAdminError(null);
      setAdminErrorStatus(null);
      setLoading(false);
      toast.success("Signed out");
    } catch (error) {
      toast.error("Could not sign out", { description: errorMessage(error) });
    } finally {
      setAuthBusy(false);
    }
  };

  const applyBearerToken = async (rawToken: string): Promise<boolean> => {
    const token = rawToken.trim();
    if (!token) {
      setTokenError("Paste a Kubernetes bearer token first.");
      return false;
    }
    setTokenBusy(true);
    setTokenError(null);
    try {
      const nextMe = await fetchMe({ bearerToken: token, csrfToken: "" });
      try {
        sessionStorage.setItem(BEARER_STORAGE_KEY, token);
      } catch {
        // Ignore storage failures.
      }
      setBearerToken(token);
      setMe(nextMe);
      setAuthError(null);
      toast.success("Bearer token applied", { description: "Admin requests now run as this Kubernetes identity." });
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setTokenError("The Kubernetes API rejected this token (401).");
      } else if (error instanceof ApiError && error.status === 503) {
        setTokenError("The session service is not configured with Kubernetes API access (503).");
      } else {
        setTokenError(errorMessage(error));
      }
      return false;
    } finally {
      setTokenBusy(false);
    }
  };

  const handleAuthScreenToken = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ok = await applyBearerToken(authTokenInput);
    if (ok) setAuthTokenInput("");
  };

  const openTokenDialog = () => {
    setTokenInput("");
    setTokenError(null);
    setTokenDialogOpen(true);
  };

  const handleTokenDialogSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ok = await applyBearerToken(tokenInput);
    if (ok) {
      setTokenDialogOpen(false);
      setTokenInput("");
    }
  };

  const handleClearToken = async () => {
    try {
      sessionStorage.removeItem(BEARER_STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }
    setBearerToken("");
    setTokenError(null);
    setMe(session ? sessionAsMe(session) : null);
    setAdminError(null);
    setAdminErrorStatus(null);
    if (!session) {
      setOverview(null);
      setLoading(false);
    }
    toast.success("Bearer token cleared");
  };

  const handleApplyTenant = async (tenant: KubeObject) => {
    try {
      await applyAdminTenant(tenant, auth);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) handleUnauthorized(errorMessage(error), isBearer);
      throw error;
    }
    toast.success(`Applied Tenant ${tenant.metadata.name}`);
    await loadAdminData({ silent: true });
  };

  const handleApplyOriginCA = async (item: KubeObject) => {
    try {
      await applyAdminOriginCA(item, auth);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) handleUnauthorized(errorMessage(error), isBearer);
      throw error;
    }
    toast.success(`Applied Origin CA ${item.metadata.name}`);
    await loadAdminData({ silent: true });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleting(true);
    setDeleteError(null);
    try {
      if (target.kind === "tenant") await deleteAdminTenant(target.name, auth);
      else await deleteAdminOriginCA(target.name, auth);
      toast.success(`Deleted ${target.name}`);
      setDeleteTarget(null);
      // Tenants carry Capsule finalizers and ConfigMaps may briefly remain in
      // the API list; poll until the object is gone so the table is not stale.
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const data = await loadAdminData({ silent: true });
        const stillPresent =
          target.kind === "tenant"
            ? data?.tenants?.some((tenant) => tenant.metadata.name === target.name)
            : data?.originCAs?.some((item) => item.metadata.name === target.name);
        if (!stillPresent) break;
        await new Promise((resolve) => setTimeout(resolve, 800));
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) handleUnauthorized(errorMessage(error), isBearer);
      setDeleteError(errorMessage(error));
    } finally {
      setDeleting(false);
    }
  };

  const entitlementOptions = entitlementKeysFromResources(overview?.sharedGateways ?? [], overview?.gatewayClasses ?? []);
  const gatewayClassNames = (overview?.gatewayClasses ?? []).map((cls) => cls.metadata.name);
  const gatewayClassList = gatewayClassNames.length ? gatewayClassNames.join(",") : "edge-public,edge-private";

  const tenantDialogInitial = useMemo(() => {
    if (!tenantDialog) return "";
    if (tenantDialog.mode === "edit") return toYaml(cleanForApply(tenantDialog.tenant));
    return toYaml(
      {
        apiVersion: "capsule.clastix.io/v1beta2",
        kind: "Tenant",
        metadata: {
          name: "finance",
          labels: { "app.kubernetes.io/part-of": "edge-platform", "edge.example.com/region": "paris" },
          annotations: {
            "edge.example.com/entitlements": "shared-public,dedicated-public",
            "edge.example.com/classes": gatewayClassList,
            "edge.example.com/zones": "example.com",
            "edge.example.com/features": "shared-public,dedicated-public,weighted-backends,request-timeouts",
          },
        },
        spec: {
          namespaceOptions: { quota: 10 },
          permissions: { allowOwnerPromotion: false },
          owners: [{ kind: "Group", name: "oidc:finance-portal-editors", clusterRoles: ["edge-editor"] }],
        },
      },
    );
  }, [tenantDialog, gatewayClassList]);

  const originDialogInitial = useMemo(() => {
    if (!originDialog) return "";
    if (originDialog.mode === "edit") return toYaml(cleanForApply(originDialog.item));
    return toYaml(
      {
        apiVersion: "v1",
        kind: "ConfigMap",
        metadata: {
          name: "partner-origin-ca",
          labels: { "edge.example.com/origin-ca-tenant": overview?.tenants[0]?.metadata.name ?? "retail" },
        },
        data: { "ca.crt": "-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----\n" },
      },
    );
  }, [originDialog, overview]);

  const readyNamespaces = overview?.namespaces.filter(
    (namespace) => metadataAnnotation(namespace, "edge.example.com/metadata-ready") === "true",
  ).length ?? 0;

  const platformGraph = useMemo(() => (overview ? buildPlatformTopology(overview) : null), [overview]);

  const header = (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:h-16 lg:flex-nowrap lg:px-8">
        <Logo />
        <PortalNav active="admin" />
        <Badge variant="outline" className="hidden gap-1 border-amber-300 bg-amber-50 text-amber-800 sm:inline-flex">
          <ShieldCheck className="size-3" />
          Admin
        </Badge>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          {authenticated ? (
            <>
              <IdentityPill bearer={isBearer} name={identity.name} detail={identity.detail} />
              {isBearer ? (
                <>
                  <Button variant="outline" size="sm" onClick={openTokenDialog}>
                    <KeyRound className="size-3.5" />
                    <span className="hidden sm:inline">Change token</span>
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void handleClearToken()}>
                    <X className="size-3.5" />
                    <span className="hidden sm:inline">Clear</span>
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="ghost" size="sm" onClick={() => void loadAdminData()} disabled={loading || authBusy}>
                    <RefreshCw className={loading ? "size-3.5 animate-spin" : "size-3.5"} />
                    <span className="hidden lg:inline">Refresh</span>
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void handleSessionRefresh()} disabled={authBusy}>
                    <ShieldCheck className="size-3.5" />
                    <span className="hidden xl:inline">Refresh token</span>
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => void handleLogout()} disabled={authBusy}>
                    <LogOut className="size-3.5" />
                    <span className="hidden sm:inline">Sign out</span>
                  </Button>
                </>
              )}
            </>
          ) : null}
        </div>
      </div>
    </header>
  );

  if (booting) {
    return (
      <div className="flex min-h-screen flex-col">
        {header}
        <AdminLoading />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen flex-col">
        {header}
        <main className="relative flex-1 overflow-hidden">
          <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(55%_45%_at_50%_0%,color-mix(in_oklch,var(--primary)_10%,transparent),transparent)]" />
          <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_0.9fr] lg:px-8 lg:py-20">
            <section className="grid gap-5">
              <Badge variant="outline" className="w-fit gap-1.5 bg-background px-2.5 py-1">
                <ShieldCheck className="size-3 text-primary" />
                Platform administration
              </Badge>
              <div className="space-y-3">
                <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Admin console</h1>
                <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
                  Onboard Capsule Tenants, manage origin CA trust, and observe shared Gateways, GatewayClasses and egress
                  pools.
                </p>
              </div>
              <ul className="grid gap-2.5 text-sm text-muted-foreground">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  Every admin action runs with your own short-lived Kubernetes credential through{" "}
                  <code className="font-mono text-xs">edge-platform-admin</code> RBAC.
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  No shared administrator kubeconfig, no Secrets endpoint, and no force-apply.
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  Tenant members without the admin group are denied by Kubernetes RBAC before any admin data is read.
                </li>
              </ul>
            </section>
            <Card className="w-full shadow-lg shadow-foreground/5">
              <CardHeader className="gap-1.5">
                <CardTitle className="text-xl">Sign in as platform admin</CardTitle>
                <CardDescription>Use your organization account or a short-lived Kubernetes bearer token.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-5">
                {authError ? (
                  <Alert variant="destructive">
                    <CircleAlert />
                    <AlertTitle>Previous authentication failed</AlertTitle>
                    <AlertDescription>{authError}</AlertDescription>
                  </Alert>
                ) : null}
                <Button size="lg" className="w-full" onClick={handleLogin}>
                  <LogIn className="size-4" />
                  Sign in with OIDC
                </Button>
                <div className="flex items-center gap-3">
                  <Separator className="flex-1" />
                  <span className="text-xs uppercase tracking-wider text-muted-foreground">or use a bearer token</span>
                  <Separator className="flex-1" />
                </div>
                <form onSubmit={handleAuthScreenToken} className="grid gap-2">
                  <Label htmlFor="admin-auth-bearer-token">Kubernetes bearer token</Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="admin-auth-bearer-token"
                      type="password"
                      value={authTokenInput}
                      onChange={(event) => {
                        setAuthTokenInput(event.target.value);
                        setTokenError(null);
                      }}
                      placeholder="Short-lived token for a platform admin"
                      autoComplete="off"
                      spellCheck={false}
                      className="font-mono text-xs"
                    />
                    <Button type="submit" variant="secondary" disabled={tokenBusy}>
                      {tokenBusy ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}
                      Use token
                    </Button>
                  </div>
                  {tokenError ? (
                    <p className="text-xs text-destructive" role="alert">
                      {tokenError}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      The token must belong to a group bound to <code className="font-mono">edge-platform-admin</code>{" "}
                      (reference group <code className="font-mono">oidc:edge-platform-admins</code>).
                    </p>
                  )}
                </form>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      {header}
      <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {authError ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>Authentication notice</AlertTitle>
            <AlertDescription>{authError}</AlertDescription>
          </Alert>
        ) : null}

        {loading && !overview ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 py-28 text-muted-foreground">
            <Loader2 className="size-7 animate-spin text-primary" />
            <p className="text-sm">Loading platform administration data…</p>
          </div>
        ) : adminError ? (
          <Card className="mx-auto max-w-2xl">
            <CardHeader>
              <div className="flex size-11 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
                <ShieldCheck className="size-5" />
              </div>
              <CardTitle className="text-xl">
                {adminErrorStatus === 403 ? "Administrator access required" : "Could not load admin data"}
              </CardTitle>
              <CardDescription>
                {adminErrorStatus === 403
                  ? "This page reads cluster-scoped Tenants and Namespaces. Kubernetes denied the request for your current identity, so no admin data was returned."
                  : "The Portal could not read one of the required administrator resources."}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Alert variant="destructive">
                <AlertTriangle />
                <AlertTitle>Kubernetes response</AlertTitle>
                <AlertDescription>{adminError}</AlertDescription>
              </Alert>
              <p className="text-sm text-muted-foreground">
                Ask a platform administrator to bind your IdP group to the <code className="font-mono text-xs">edge-platform-admin</code>{" "}
                ClusterRole and the <code className="font-mono text-xs">edge-platform-system</code> config Role (reference group{" "}
                <code className="font-mono text-xs">oidc:edge-platform-admins</code>), or continue in the Tenant Portal.
              </p>
            </CardContent>
            <div className="flex flex-wrap gap-2 border-t bg-muted/30 p-4">
              <Button variant="outline" onClick={() => void loadAdminData()} disabled={loading}>
                <RefreshCw className={loading ? "size-3.5 animate-spin" : "size-3.5"} />
                Retry
              </Button>
              {isBearer ? (
                <Button variant="outline" onClick={openTokenDialog}>
                  <KeyRound className="size-3.5" />
                  Replace token
                </Button>
              ) : null}
              <Link
                href="/"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ArrowLeft className="size-3.5" />
                Tenant Portal
              </Link>
            </div>
          </Card>
        ) : overview ? (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Platform administration</h1>
                  <Badge variant="outline" className="gap-1 border-amber-300 bg-amber-50 text-amber-800">
                    <ShieldCheck className="size-3" />
                    {isBearer ? identity.name : "Admin identity"}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  Capsule Tenants, origin CA trust and read-only shared Gateway/GatewayClass visibility. Changes use
                  server-side apply as your own credential.
                </p>
              </div>
            </div>

            {overview.warnings?.length ? (
              <Alert>
                <CircleAlert className="text-amber-600" />
                <AlertTitle>Some admin resources could not be read</AlertTitle>
                <AlertDescription>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    {overview.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
              {summaryCard("Tenants", overview.tenants.length, "Capsule Tenant objects", Users)}
              {summaryCard("Tenant Namespaces", overview.namespaces.length, `${readyNamespaces} metadata-ready`, Boxes)}
              {summaryCard("Shared Gateways", overview.sharedGateways.length, "Admin-owned pools", Layers3)}
              {summaryCard("Shared egress policies", overview.egressPolicies.length, "CiliumNetworkPolicy objects", ShieldCheck)}
              {summaryCard("Origin CA sources", overview.originCAs.length, "Replicated CA bundles", KeyRound)}
              {summaryCard("GatewayClasses", overview.gatewayClasses?.length ?? 0, "Platform dedicated classes", Globe2)}
            </div>

            {platformGraph ? (
              <TopologyGraph
                graph={platformGraph}
                title="Platform resource graph & netflow"
                description="Platform shared Gateways / GatewayClasses → Tenants → Namespaces and origin CA trust, plus shared-pool egress policies and their allowed FQDN flows."
                graphHeight="h-[600px]"
                emptyMessage="Create a Tenant, shared Gateway or egress policy to see the platform graph."
              />
            ) : null}

            <Card className="gap-0 overflow-hidden py-0">
              <Tabs value={tab} onValueChange={(value) => setTab(String(value) as AdminTab)} className="gap-0">
                <div className="overflow-x-auto border-b bg-muted/20 px-3 pt-2">
                  <TabsList variant="line" className="h-10 w-max min-w-full justify-start gap-2">
                    {ADMIN_TABS.map((item) => {
                      const count =
                        item.key === "tenants"
                          ? overview.tenants.length
                          : item.key === "namespaces"
                            ? overview.namespaces.length
                            : item.key === "origincas"
                              ? overview.originCAs.length
                              : item.key === "gateways"
                                ? overview.sharedGateways.length + overview.gatewayClasses.length + overview.egressPolicies.length
                                : undefined;
                      return (
                        <TabsTrigger key={item.key} value={item.key} className="flex-none px-2.5 after:bottom-[-9px]">
                          {item.label}
                          {count !== undefined ? (
                            <span className="ml-1 rounded-full bg-muted px-1.5 py-0.5 font-mono text-[0.68rem] tabular-nums text-muted-foreground">
                              {count}
                            </span>
                          ) : null}
                        </TabsTrigger>
                      );
                    })}
                  </TabsList>
                </div>

                <div className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold tracking-tight">
                      {ADMIN_TABS.find((item) => item.key === tab)?.title}
                    </h2>
                    <p className="max-w-3xl text-sm text-muted-foreground">
                      {ADMIN_TABS.find((item) => item.key === tab)?.description}
                    </p>
                  </div>
                  {tab === "tenants" ? (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => setTenantDialog({ mode: "apply" })}>
                        <FileCode2 className="size-3.5" />
                        Apply YAML
                      </Button>
                      <Button size="sm" onClick={() => setTenantDialog({ mode: "create" })}>
                        <Plus className="size-3.5" />
                        New Tenant
                      </Button>
                    </div>
                  ) : null}
                  {tab === "origincas" ? (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => setOriginDialog({ mode: "apply" })}>
                        <FileCode2 className="size-3.5" />
                        Apply YAML
                      </Button>
                      <Button size="sm" onClick={() => setOriginDialog({ mode: "create" })}>
                        <Plus className="size-3.5" />
                        New Origin CA
                      </Button>
                    </div>
                  ) : null}
                </div>

                <TabsContent value="tenants" className="m-0">
                  <TenantTable
                    tenants={overview.tenants}
                    namespaces={overview.namespaces}
                    onEdit={(tenant) => setTenantDialog({ mode: "edit", tenant })}
                    onDelete={(tenant) => {
                      setDeleteError(null);
                      setDeleteTarget({ kind: "tenant", name: tenant.metadata.name });
                    }}
                  />
                </TabsContent>
                <TabsContent value="namespaces" className="m-0">
                  <NamespaceTable namespaces={overview.namespaces} />
                </TabsContent>
                <TabsContent value="origincas" className="m-0">
                  <OriginCATable
                    items={overview.originCAs}
                    onEdit={(item) => setOriginDialog({ mode: "edit", item })}
                    onDelete={(item) => {
                      setDeleteError(null);
                      setDeleteTarget({ kind: "originca", name: item.metadata.name });
                    }}
                  />
                </TabsContent>
                <TabsContent value="gateways" className="m-0 p-4">
                  <SharedGatewaysPanel
                    gateways={overview.sharedGateways}
                    gatewayClasses={overview.gatewayClasses ?? []}
                    egressPolicies={overview.egressPolicies}
                  />
                </TabsContent>
              </Tabs>
            </Card>
          </>
        ) : null}
      </main>

      <footer className="border-t bg-muted/20">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-1.5 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-3.5 text-emerald-600" />
            <span>
              Admin writes apply as your Kubernetes identity · field manager <code className="font-mono">edge-portal</code>{" "}
              · force=false
            </span>
          </div>
          <span>Secrets, RBAC, workloads, Namespace deletion and shared Gateway writes are not exposed by the admin API.</span>
        </div>
      </footer>

      {tenantDialog ? (
        tenantDialog.mode === "create" ? (
          <AdminTenantDialog
            key={`tenant-create-${overview?.tenants.length ?? 0}`}
            entitlementOptions={entitlementOptions}
            classNames={gatewayClassNames}
            existingNames={overview?.tenants?.map((tenant) => tenant.metadata.name) ?? []}
            onOpenChange={(open) => {
              if (!open) setTenantDialog(null);
            }}
            onApply={handleApplyTenant}
          />
        ) : (
          <AdminYamlDialog
            key={`tenant-${tenantDialog.mode}-${tenantDialog.mode === "edit" ? tenantDialog.tenant.metadata.name : "new"}`}
            title={tenantDialog.mode === "edit" ? `Edit Tenant ${tenantDialog.tenant.metadata.name}` : "Apply Tenant YAML"}
            description="Applied to Kubernetes server-side as your signed-in admin identity with field manager edge-portal and force=false. Conflicts and admission errors are shown unchanged."
            initialValue={tenantDialogInitial}
            submitLabel={tenantDialog.mode === "edit" ? "Apply changes" : "Apply Tenant"}
            existingNames={overview?.tenants?.map((tenant) => tenant.metadata.name) ?? []}
            originalName={tenantDialog.mode === "edit" ? tenantDialog.tenant.metadata.name : undefined}
            resourceLabel="Tenant"
            onOpenChange={(open) => {
              if (!open) setTenantDialog(null);
            }}
            onSubmit={handleApplyTenant}
          />
        )
      ) : null}

      {originDialog ? (
        originDialog.mode === "create" ? (
          <AdminOriginCADialog
            key={`origin-create-${overview?.tenants.length ?? 0}`}
            tenants={overview?.tenants ?? []}
            existingNames={overview?.originCAs?.map((item) => item.metadata.name) ?? []}
            onOpenChange={(open) => {
              if (!open) setOriginDialog(null);
            }}
            onApply={handleApplyOriginCA}
          />
        ) : (
          <AdminYamlDialog
            key={`origin-${originDialog.mode}-${originDialog.mode === "edit" ? originDialog.item.metadata.name : "new"}`}
            title={originDialog.mode === "edit" ? `Edit Origin CA ${originDialog.item.metadata.name}` : "Apply Origin CA YAML"}
            description="ConfigMap writes are restricted to edge-platform-system origin CA sources with a public ca.crt PEM bundle and no private keys."
            initialValue={originDialogInitial}
            submitLabel={originDialog.mode === "edit" ? "Apply changes" : "Apply Origin CA"}
            existingNames={overview?.originCAs?.map((item) => item.metadata.name) ?? []}
            originalName={originDialog.mode === "edit" ? originDialog.item.metadata.name : undefined}
            resourceLabel="Origin CA source"
            onOpenChange={(open) => {
              if (!open) setOriginDialog(null);
            }}
            onSubmit={handleApplyOriginCA}
          />
        )
      ) : null}

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
                <Trash2 className="size-4" />
              </span>
              Delete {deleteTarget?.kind === "tenant" ? "Tenant" : "origin CA source"}
            </DialogTitle>
            <DialogDescription>
              {deleteTarget?.kind === "tenant"
                ? "Deletes the Capsule Tenant custom resource as your admin identity. Existing Namespaces are not deleted; the Namespace initializer reports the missing Tenant until it is recreated."
                : "Deletes the origin CA source ConfigMap from edge-platform-system. Replicated copies in Tenant Namespaces are removed by the Namespace initializer."}
            </DialogDescription>
          </DialogHeader>
          {deleteError ? (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>Delete failed</AlertTitle>
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          ) : null}
          {deleteTarget ? (
            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="text-xs text-muted-foreground">
                {deleteTarget.kind === "tenant" ? "Tenant" : "ConfigMap in edge-platform-system"}
              </div>
              <div className="mt-0.5 font-mono text-sm font-medium">{deleteTarget.name}</div>
            </div>
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              type="button"
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError(null);
              }}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button type="button" onClick={() => void handleConfirmDelete()} disabled={deleting}>
              {deleting ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={tokenDialogOpen}
        onOpenChange={(open) => {
          if (!tokenBusy) {
            setTokenDialogOpen(open);
            if (!open) {
              setTokenInput("");
              setTokenError(null);
            }
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="size-4 text-primary" />
              Use a Kubernetes bearer token
            </DialogTitle>
            <DialogDescription>
              The token is kept only in this tab&apos;s sessionStorage and sent as{" "}
              <code className="font-mono text-xs">Authorization: Bearer …</code>. Kubernetes authorizes admin access as
              that token&apos;s identity.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleTokenDialogSubmit} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="admin-dialog-bearer-token">Bearer token</Label>
              <Input
                id="admin-dialog-bearer-token"
                type="password"
                value={tokenInput}
                onChange={(event) => {
                  setTokenInput(event.target.value);
                  setTokenError(null);
                }}
                placeholder="Short-lived token for a platform admin"
                autoComplete="off"
                spellCheck={false}
                className="font-mono text-xs"
              />
            </div>
            {tokenError ? (
              <Alert variant="destructive">
                <CircleAlert />
                <AlertTitle>Token not applied</AlertTitle>
                <AlertDescription>{tokenError}</AlertDescription>
              </Alert>
            ) : (
              <p className="text-xs text-muted-foreground">
                Use a short-lived token for a platform administrator. Tenant member tokens are denied cluster-scoped
                admin reads by Kubernetes RBAC.
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setTokenDialogOpen(false);
                  setTokenInput("");
                  setTokenError(null);
                }}
                disabled={tokenBusy}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={tokenBusy}>
                {tokenBusy ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}
                {tokenBusy ? "Checking…" : "Use token"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
