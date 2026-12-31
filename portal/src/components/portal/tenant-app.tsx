"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  Building2,
  CircleAlert,
  Globe2,
  KeyRound,
  Layers3,
  Loader2,
  LogIn,
  LogOut,
  Network,
  RefreshCw,
  Route as RouteIcon,
  Server,
  ShieldCheck,
  X,
} from "lucide-react";

import { IdentityPill, Logo, PortalNav } from "@/components/portal/chrome";
import { TopologyGraph } from "@/components/portal/topology-graph";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { usePortalAuth } from "@/lib/use-portal-auth";
import {
  ApiError,
  errorMessage,
  eventInvolvedObject,
  eventMessage,
  eventReason,
  eventType,
  fetchAdminOverview,
  fetchTenantOverview,
  metadataAnnotation,
  metadataLabel,
  sortKubernetesEvents,
  validNamespaceName,
  type JsonObject,
  type KubeObject,
  type ResourceKey,
  type TenantOverviewResponse,
} from "@/lib/portal";
import { buildTenantTopology } from "@/lib/topology";

const NAMESPACE_STORAGE_KEY = "edge_namespace";

function asRecord(value: unknown): JsonObject {
  return value && typeof value === "object" ? (value as JsonObject) : {};
}

function asArray(value: unknown): JsonObject[] {
  return Array.isArray(value) ? (value as JsonObject[]) : [];
}

function countResources(entries: TenantOverviewResponse["namespaces"], key: ResourceKey): number {
  return entries.reduce((total, entry) => total + (entry.overview?.resources?.[key]?.items?.length ?? 0), 0);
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

export function TenantApp() {
  const portalAuth = usePortalAuth();
  const {
    booting,
    authError,
    auth,
    isBearer,
    authenticated,
    identity,
    authBusy,
    tokenDialogOpen,
    tokenInput,
    tokenError,
    tokenBusy,
    setTokenInput,
    setTokenError,
    login,
    expireSession,
    refreshSession,
    logout,
    openTokenDialog,
    closeTokenDialog,
    submitTokenDialog,
    applyBearerToken,
    clearToken,
  } = portalAuth;

  const [tenantData, setTenantData] = useState<TenantOverviewResponse | null>(null);
  const [adminTenants, setAdminTenants] = useState<KubeObject[]>([]);
  const [inputTenant, setInputTenant] = useState("");
  const [inputNamespace, setInputNamespace] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const sequence = useRef(0);

  const discoverAdminTenants = useCallback(async () => {
    try {
      const data = await fetchAdminOverview(auth);
      setAdminTenants(data.tenants);
    } catch {
      // Team members cannot read the cluster-scoped admin overview; the Tenant
      // view then works through an explicitly entered Tenant Namespace.
      setAdminTenants([]);
    }
  }, [auth]);

  const loadTenant = useCallback(
    async (params: { tenant?: string; namespace?: string }): Promise<boolean> => {
      const tenant = (params.tenant ?? "").trim();
      const namespace = (params.namespace ?? "").trim();
      if (!tenant && !namespace) {
        setError("Enter a Tenant name or a Tenant Namespace to open a tenant view.");
        setErrorStatus(null);
        return false;
      }
      if (namespace && !validNamespaceName(namespace)) {
        setError("Namespace must be a lowercase DNS label (for example retail-prod).");
        setErrorStatus(null);
        return false;
      }
      const current = ++sequence.current;
      setLoading(true);
      setError(null);
      setErrorStatus(null);
      try {
        const data = await fetchTenantOverview({ tenant: tenant || undefined, namespace: namespace || undefined }, auth);
        if (current !== sequence.current) return true;
        setTenantData(data);
        setInputTenant(data.tenant);
        if (data.scope === "namespace") setInputNamespace(namespace || data.namespaces[0]?.name || "");
        try {
          const url = new URL(window.location.href);
          url.searchParams.set("tenant", data.tenant);
          if (data.scope === "namespace" && (namespace || data.namespaces[0]?.name)) {
            url.searchParams.set("namespace", namespace || data.namespaces[0]?.name || "");
          } else {
            url.searchParams.delete("namespace");
          }
          window.history.replaceState(null, "", url.toString());
        } catch {
          // ignore history failures
        }
        void discoverAdminTenants();
        return true;
      } catch (err) {
        if (current !== sequence.current) return false;
        const status = err instanceof ApiError ? err.status : null;
        const message = errorMessage(err);
        if (status === 401) {
          if (isBearer) {
            setError(`${message}. Check or replace your bearer token.`);
            setErrorStatus(401);
            openTokenDialog();
          } else {
            expireSession();
          }
        } else {
          setTenantData(null);
          setError(message);
          setErrorStatus(status);
        }
        return false;
      } finally {
        if (current === sequence.current) setLoading(false);
      }
    },
    [auth, discoverAdminTenants, expireSession, isBearer, openTokenDialog],
  );

  useEffect(() => {
    if (booting || !authenticated) return;
    const timer = window.setTimeout(() => {
      void (async () => {
        let tenant = "";
        let namespace = "";
        try {
          const url = new URL(window.location.href);
          tenant = url.searchParams.get("tenant") ?? "";
          namespace = url.searchParams.get("namespace") ?? localStorage.getItem(NAMESPACE_STORAGE_KEY) ?? "";
        } catch {
          // ignore storage/URL failures
        }
        if (namespace && !validNamespaceName(namespace)) namespace = "";
        setInputTenant(tenant);
        setInputNamespace(namespace);
        if (tenant || namespace) {
          const ok = await loadTenant({ tenant: tenant || undefined, namespace: namespace || undefined });
          if (ok) return;
        }
        // Admins can discover Tenants when no explicit Tenant/Namespace was
        // supplied. Team members fall through to the explicit load form.
        try {
          const admin = await fetchAdminOverview(auth);
          setAdminTenants(admin.tenants);
          const chosen = tenant || admin.tenants[0]?.metadata.name || "";
          if (chosen) {
            setInputTenant(chosen);
            await loadTenant({ tenant: chosen });
          } else {
            setError("No Capsule Tenants exist yet. Create one in the Admin view.");
          }
        } catch (err) {
          if (!tenant && !namespace) {
            setError(
              err instanceof ApiError && err.status === 403
                ? "Enter a Tenant Namespace you can access (for example retail-prod). Platform admins can open a Tenant directly."
                : errorMessage(err),
            );
            setErrorStatus(err instanceof ApiError ? err.status : null);
          }
        }
      })();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [auth, authenticated, booting, loadTenant]);

  useEffect(() => {
    if (booting || authenticated) return;
    // Reset view-specific state after sign-out without calling setState
    // synchronously inside this effect.
    const timer = window.setTimeout(() => {
      setTenantData(null);
      setAdminTenants([]);
      setError(null);
      setErrorStatus(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [authenticated, booting]);

  const handleLoad = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await loadTenant({
      tenant: adminTenants.length && !isBearer ? inputTenant : inputTenant.trim() || undefined,
      namespace: inputNamespace.trim() || undefined,
    });
  };

  const handleAdminTenantChange = async (value: string) => {
    setInputTenant(value);
    setInputNamespace("");
    await loadTenant({ tenant: value });
  };

  const tenantGraph = useMemo(() => {
    if (!tenantData) return null;
    return buildTenantTopology(tenantData.tenant, tenantData.tenantObject, tenantData.namespaces);
  }, [tenantData]);

  const entries = useMemo(() => tenantData?.namespaces ?? [], [tenantData]);
  const loadedEntries = useMemo(() => entries.filter((entry) => entry.overview), [entries]);
  const firstOverview = loadedEntries[0]?.overview;
  const firstNamespace = firstOverview?.namespace;
  const tenantAnnotations = tenantData?.tenantObject?.metadata?.annotations ?? firstNamespace?.metadata?.annotations ?? {};
  const tenantLabels = tenantData?.tenantObject?.metadata?.labels ?? firstNamespace?.metadata?.labels ?? {};
  const entitlements = (tenantAnnotations["edge.example.com/entitlements"] ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  const zones = (tenantAnnotations["edge.example.com/zones"] ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  const classesText = tenantAnnotations["edge.example.com/classes"] ?? "—";
  const region = tenantLabels["edge.example.com/region"] ?? metadataAnnotation(firstNamespace, "edge.example.com/region") ?? "—";
  const readyNamespaces = loadedEntries.filter(
    (entry) => metadataAnnotation(entry.overview?.namespace, "edge.example.com/metadata-ready") === "true",
  ).length;
  const ownerGroups = asArray(asRecord(tenantData?.tenantObject?.spec).owners).map((owner) => ({
    name: String(owner.name ?? "?"),
    roles: asArray(owner.clusterRoles).map(String),
  }));

  const header = (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:h-16 lg:flex-nowrap lg:px-8">
        <Logo />
        <PortalNav active="tenant" />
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
                  <Button variant="ghost" size="sm" onClick={() => void clearToken()}>
                    <X className="size-3.5" />
                    <span className="hidden sm:inline">Clear</span>
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="ghost" size="sm" onClick={() => void refreshSession()} disabled={authBusy}>
                    <RefreshCw className={authBusy ? "size-3.5 animate-spin" : "size-3.5"} />
                    <span className="hidden lg:inline">Refresh</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void logout().then((ok) => {
                        if (ok) {
                          setTenantData(null);
                          setError(null);
                        }
                      });
                    }}
                    disabled={authBusy}
                  >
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
        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-28 text-muted-foreground">
          <Loader2 className="size-7 animate-spin text-primary" />
          <p className="text-sm">Checking your session…</p>
        </div>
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
                <Building2 className="size-3 text-primary" />
                Tenant view
              </Badge>
              <div className="space-y-3">
                <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Your Tenant, at a glance</h1>
                <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
                  See how your Tenant Namespaces map to listeners, routes, Backends, certificates and egress policy — with a
                  graph of the intended traffic flow and all associated resources.
                </p>
              </div>
              <ul className="grid gap-2.5 text-sm text-muted-foreground">
                <li className="flex items-start gap-2.5">
                  <Layers3 className="mt-0.5 size-4 shrink-0 text-primary" />
                  Tenant-level resource summary and namespace overviews.
                </li>
                <li className="flex items-start gap-2.5">
                  <Network className="mt-0.5 size-4 shrink-0 text-primary" />
                  Traffic-flow graph: client hostname → listener → route → Backend → origin, including egress decisions.
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                  Read-only where your Kubernetes RBAC is read-only; edits still happen in the Namespace view as your identity.
                </li>
              </ul>
            </section>
            <Card className="w-full shadow-lg shadow-foreground/5">
              <CardHeader className="gap-1.5">
                <CardTitle className="text-xl">Sign in to continue</CardTitle>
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
                <Button size="lg" className="w-full" onClick={login}>
                  <LogIn className="size-4" />
                  Sign in with OIDC
                </Button>
                <div className="flex items-center gap-3">
                  <Separator className="flex-1" />
                  <span className="text-xs uppercase tracking-wider text-muted-foreground">or use a bearer token</span>
                  <Separator className="flex-1" />
                </div>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void applyBearerToken(tokenInput);
                  }}
                  className="grid gap-2"
                >
                  <Label htmlFor="tenant-auth-bearer-token">Kubernetes bearer token</Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="tenant-auth-bearer-token"
                      type="password"
                      value={tokenInput}
                      onChange={(event) => {
                        setTokenInput(event.target.value);
                        setTokenError(null);
                      }}
                      placeholder="Short-lived token"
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
                    <p className="text-xs text-muted-foreground">Kept only in this tab&apos;s sessionStorage.</p>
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

        <Card>
          <CardHeader className="gap-1.5 pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="size-4 text-primary" />
              Open a tenant view
            </CardTitle>
            <CardDescription>
              {adminTenants.length
                ? "Select a Capsule Tenant to aggregate all of its Tenant Namespaces, or enter a specific Namespace to focus the view."
                : "Team members can view a Tenant through a readable Tenant Namespace. Platform admins can also select a Tenant to aggregate all of its Namespaces."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLoad} className="flex flex-col gap-3 lg:flex-row lg:items-end">
              <div className="grid flex-1 gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="tenant-input">Tenant</Label>
                  {adminTenants.length ? (
                    <Select
                      items={adminTenants.map((tenant) => ({ value: tenant.metadata.name, label: tenant.metadata.name }))}
                      value={inputTenant || undefined}
                      onValueChange={(value) => void handleAdminTenantChange(String(value ?? ""))}
                    >
                      <SelectTrigger id="tenant-input" className="w-full">
                        <SelectValue placeholder="Select a Tenant" />
                      </SelectTrigger>
                      <SelectContent>
                        {adminTenants.map((tenant) => (
                          <SelectItem key={tenant.metadata.name} value={tenant.metadata.name}>
                            {tenant.metadata.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id="tenant-input"
                      value={inputTenant}
                      onChange={(event) => setInputTenant(event.target.value)}
                      placeholder="retail"
                      spellCheck={false}
                      autoComplete="off"
                      className="font-mono text-xs"
                    />
                  )}
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="tenant-namespace-input">
                    Tenant Namespace <span className="font-normal text-muted-foreground">(optional for admins; required for team members)</span>
                  </Label>
                  <Input
                    id="tenant-namespace-input"
                    value={inputNamespace}
                    onChange={(event) => setInputNamespace(event.target.value)}
                    placeholder="retail-prod"
                    spellCheck={false}
                    autoComplete="off"
                    className="font-mono text-xs"
                  />
                </div>
              </div>
              <Button type="submit" disabled={loading} className="lg:w-auto">
                {loading ? <Loader2 className="size-4 animate-spin" /> : <ArrowUpRight className="size-4" />}
                Open tenant
              </Button>
            </form>
          </CardContent>
        </Card>

        {error ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>{errorStatus === 403 ? "Tenant view access" : "Could not load tenant view"}</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center gap-3">
              <span>{error}</span>
              {isBearer ? (
                <Button variant="outline" size="sm" onClick={openTokenDialog}>
                  Replace token
                </Button>
              ) : null}
              {errorStatus === 403 && !isBearer ? (
                <Link href="/admin" className="text-sm font-medium underline underline-offset-4">
                  Open Admin view
                </Link>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}

        {loading && !tenantData ? (
          <div className="flex flex-col items-center justify-center gap-4 py-24 text-muted-foreground">
            <Loader2 className="size-7 animate-spin text-primary" />
            <p className="text-sm">Loading tenant resources…</p>
          </div>
        ) : null}

        {tenantData ? (
          <>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{tenantData.tenant}</h1>
                  <Badge variant="secondary" className="gap-1">
                    <Building2 className="size-3" />
                    Tenant
                  </Badge>
                  <Badge variant="outline">
                    {tenantData.scope === "cluster" ? "All Tenant Namespaces" : "Namespace-scoped view"}
                  </Badge>
                  <Badge variant="outline">region {region}</Badge>
                </div>
                <p className="max-w-3xl text-sm text-muted-foreground">
                  {tenantData.scope === "cluster"
                    ? "Traffic-flow graph and resource inventory across every Namespace of this Capsule Tenant."
                    : "Your Kubernetes RBAC grants Namespace-scoped access, so this view covers the readable Tenant Namespace. Platform admins see all Namespaces of the Tenant."}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {entitlements.map((entitlement) => (
                    <Badge key={entitlement} variant="secondary" className="font-mono text-[0.68rem]">
                      {entitlement}
                    </Badge>
                  ))}
                  {zones.map((zone) => (
                    <Badge key={zone} variant="outline" className="font-mono text-[0.68rem]">
                      zone {zone}
                    </Badge>
                  ))}
                </div>
              </div>
              {firstNamespace ? (
                <Button
                  variant="outline"
                  size="sm"
                  render={<Link href={`/namespace?namespace=${encodeURIComponent(firstNamespace.metadata.name)}`} />}
                >
                  <Boxes className="size-3.5" />
                  Open Namespace view
                </Button>
              ) : null}
            </div>

            {tenantData.warnings?.length ? (
              <Alert>
                <CircleAlert className="text-amber-600" />
                <AlertTitle>Some tenant resources could not be read</AlertTitle>
                <AlertDescription>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    {tenantData.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
              {summaryCard("Tenant Namespaces", loadedEntries.length, `${readyNamespaces} metadata-ready`, Boxes)}
              {summaryCard("Backends", countResources(loadedEntries, "backends"), "External HTTPS origins", Server)}
              {summaryCard(
                "Listeners",
                countResources(loadedEntries, "listenersets") + countResources(loadedEntries, "gateways"),
                `${countResources(loadedEntries, "listenersets")} shared · ${countResources(loadedEntries, "gateways")} dedicated`,
                Globe2,
              )}
              {summaryCard("Routes", countResources(loadedEntries, "httproutes"), "HTTPRoutes", RouteIcon)}
              {summaryCard(
                "Certificates",
                countResources(loadedEntries, "certificates"),
                `${countResources(loadedEntries, "issuers")} Issuer(s)`,
                Layers3,
              )}
              {summaryCard("Egress policies", countResources(loadedEntries, "egresspolicies"), "CiliumNetworkPolicy objects", Network)}
            </div>

            {tenantGraph ? (
              <TopologyGraph
                graph={tenantGraph}
                title="Tenant resource graph & netflow"
                description="Tenant → Namespace → listener → HTTPRoute → Backend → origin flows, with TLS, Issuer and Cilium egress policy references across every loaded Namespace."
                graphHeight="h-[640px]"
                emptyMessage="This Tenant has no Tenant Namespaces or supported resources yet."
              />
            ) : null}

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
              <div className="grid gap-4">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold tracking-tight">Tenant Namespaces</h2>
                    <p className="text-sm text-muted-foreground">Per-Namespace resource counts and quota usage from the Namespace overview.</p>
                  </div>
                </div>
                {entries.length === 0 ? (
                  <Card>
                    <CardContent className="py-10 text-center text-sm text-muted-foreground">
                      No Tenant Namespace exists for <span className="font-mono">{tenantData.tenant}</span> yet. A Tenant owner can
                      create one through Capsule.
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {entries.map((entry) => {
                      const overview = entry.overview;
                      if (!overview) {
                        return (
                          <Card key={entry.name}>
                            <CardHeader>
                              <CardTitle className="font-mono text-base">{entry.name}</CardTitle>
                            </CardHeader>
                            <CardContent>
                              <Alert variant="destructive">
                                <CircleAlert />
                                <AlertTitle>Could not read Namespace</AlertTitle>
                                <AlertDescription>{entry.error || "Access denied"}</AlertDescription>
                              </Alert>
                            </CardContent>
                          </Card>
                        );
                      }
                      const namespace = overview.namespace;
                      const ready = metadataAnnotation(namespace, "edge.example.com/metadata-ready") === "true";
                      const metadataError = metadataAnnotation(namespace, "edge.example.com/metadata-error");
                      const events = overview.events ?? [];
                      const warningEvents = sortKubernetesEvents(events.filter((event) => eventType(event) === "Warning"));
                      const latestWarning = warningEvents[0];
                      const counts: Array<{ label: string; value: number; key: ResourceKey }> = [
                        { label: "Backends", value: overview.resources.backends?.items?.length ?? 0, key: "backends" },
                        { label: "Listeners", value: (overview.resources.listenersets?.items?.length ?? 0) + (overview.resources.gateways?.items?.length ?? 0), key: "listenersets" },
                        { label: "Routes", value: overview.resources.httproutes?.items?.length ?? 0, key: "httproutes" },
                        { label: "Certificates", value: overview.resources.certificates?.items?.length ?? 0, key: "certificates" },
                        { label: "Issuers", value: overview.resources.issuers?.items?.length ?? 0, key: "issuers" },
                        { label: "Egress", value: overview.resources.egresspolicies?.items?.length ?? 0, key: "egresspolicies" },
                      ];
                      const quota = overview.quotas?.[0];
                      const hard = asRecord(asRecord(quota?.status).hard ?? asRecord(quota?.spec).hard);
                      const used = asRecord(asRecord(quota?.status).used);
                      const quotaEntries = Object.keys(hard).slice(0, 3).map((key) => {
                        const hardValue = Number(hard[key]);
                        const usedValue = Number(used[key] ?? 0);
                        const percent = hardValue > 0 ? Math.min(100, Math.round((usedValue / hardValue) * 100)) : 0;
                        return { key, usedValue, hardValue, percent };
                      });
                      return (
                        <Card key={entry.name} className="flex flex-col">
                          <CardHeader>
                            <CardTitle className="flex flex-wrap items-center gap-2 font-mono text-base">
                              {entry.name}
                              <Badge
                                variant="outline"
                                className={ready ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-700"}
                              >
                                {ready ? "metadata-ready" : "not ready"}
                              </Badge>
                            </CardTitle>
                            <CardDescription>
                              Tenant {metadataLabel(namespace, "capsule.clastix.io/tenant") || tenantData.tenant}
                              {metadataAnnotation(namespace, "edge.example.com/region") ? ` · region ${metadataAnnotation(namespace, "edge.example.com/region")}` : ""}
                            </CardDescription>
                            <CardAction>
                              <Button
                                variant="outline"
                                size="sm"
                                render={<Link href={`/namespace?namespace=${encodeURIComponent(entry.name)}`} />}
                              >
                                Open
                                <ArrowUpRight className="size-3.5" />
                              </Button>
                            </CardAction>
                          </CardHeader>
                          <CardContent className="grid flex-1 gap-4">
                            {metadataError ? (
                              <Alert variant="destructive">
                                <AlertDescription>{metadataError}</AlertDescription>
                              </Alert>
                            ) : null}
                            {latestWarning ? (
                              <Alert>
                                <AlertTriangle className="text-amber-600" />
                                <AlertTitle>
                                  {warningEvents.length} warning event{warningEvents.length === 1 ? "" : "s"}
                                </AlertTitle>
                                <AlertDescription className="break-words">
                                  <span className="font-mono text-xs">{eventInvolvedObject(latestWarning)}</span> ·{" "}
                                  <span className="font-medium">{eventReason(latestWarning)}</span>: {eventMessage(latestWarning)}
                                </AlertDescription>
                              </Alert>
                            ) : null}
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="secondary" className="font-mono text-[0.68rem]">
                                {events.length} event{events.length === 1 ? "" : "s"}
                              </Badge>
                              {warningEvents.length > 0 ? (
                                <Badge variant="destructive" className="font-mono text-[0.68rem]">
                                  {warningEvents.length} warning{warningEvents.length === 1 ? "" : "s"}
                                </Badge>
                              ) : null}
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              {counts.map((item) => (
                                <div key={item.key} className="rounded-lg border bg-muted/25 px-2.5 py-2">
                                  <div className="text-[0.65rem] font-medium uppercase tracking-wider text-muted-foreground">{item.label}</div>
                                  <div className="mt-0.5 text-lg font-semibold tabular-nums">{item.value}</div>
                                </div>
                              ))}
                            </div>
                            {quotaEntries.length ? (
                              <div className="grid gap-2">
                                {quotaEntries.map((item) => (
                                  <div key={item.key} className="grid gap-1">
                                    <div className="flex items-baseline justify-between gap-2 text-xs">
                                      <span className="truncate font-mono text-[0.68rem] text-muted-foreground" title={item.key}>
                                        {item.key.replace("count/", "").split(".")[0]}
                                      </span>
                                      <span className="font-mono text-[0.68rem] text-muted-foreground">
                                        {item.usedValue} / {item.hardValue}
                                      </span>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                      <div
                                        className={
                                          item.percent >= 100 ? "h-full rounded-full bg-destructive" : item.percent >= 80 ? "h-full rounded-full bg-amber-500" : "h-full rounded-full bg-primary"
                                        }
                                        style={{ width: `${item.percent}%` }}
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-muted-foreground">No ResourceQuota reported for this Namespace.</p>
                            )}
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>

              <Card className="h-fit">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ShieldCheck className="size-4 text-primary" />
                    Tenant context
                  </CardTitle>
                  <CardDescription>Rights and ownership derived from the administrator-owned Tenant and protected Namespace metadata.</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Region</span>
                    <Badge variant="secondary">{region}</Badge>
                  </div>
                  <Separator />
                  <div className="grid gap-1.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Entitlements</div>
                    <div className="flex flex-wrap gap-1.5">
                      {entitlements.length ? (
                        entitlements.map((item) => (
                          <Badge key={item} variant="secondary" className="font-mono text-[0.68rem]">
                            {item}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">No entitlement metadata visible.</span>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-1.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Allowed DNS zones</div>
                    <div className="font-mono text-xs text-muted-foreground">{zones.join(", ") || "—"}</div>
                  </div>
                  <div className="grid gap-1.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">GatewayClasses</div>
                    <div className="font-mono text-xs text-muted-foreground">{classesText || "—"}</div>
                  </div>
                  <div className="grid gap-1.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Owner groups</div>
                    {ownerGroups.length ? (
                      ownerGroups.map((owner) => (
                        <div key={owner.name} className="rounded-lg border bg-muted/25 px-2.5 py-2 text-xs">
                          <div className="font-mono">{owner.name}</div>
                          <div className="mt-0.5 text-muted-foreground">→ {owner.roles.join(", ") || "—"}</div>
                        </div>
                      ))
                    ) : (
                      <div className="text-xs text-muted-foreground">Owner groups are only visible with cluster-scoped Tenant read access.</div>
                    )}
                  </div>
                  <div className="rounded-lg border bg-muted/25 p-3 text-xs leading-relaxed text-muted-foreground">
                    {tenantData.scope === "cluster"
                      ? "This Tenant-wide view uses your Kubernetes permission to list Namespaces. Edits remain scoped by RBAC, Kyverno and Capsule Tenant roles."
                      : "Namespace-scoped view: Kubernetes RBAC limits Namespace reads to specific names, so only readable Namespace(s) are aggregated. Ask a platform admin for Tenant-wide scope if needed."}
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        ) : null}
      </main>

      <footer className="border-t bg-muted/20">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-1.5 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-3.5 text-emerald-600" />
            <span>Tenant view is read-only · edits run as your Kubernetes identity in the Namespace view</span>
          </div>
          <span>Secrets, RBAC, workloads and ClusterIssuers are intentionally not exposed by the Portal API.</span>
        </div>
      </footer>

      <Dialog
        open={tokenDialogOpen}
        onOpenChange={(open) => {
          if (!open) closeTokenDialog();
          else openTokenDialog();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="size-4 text-primary" />
              Use a Kubernetes bearer token
            </DialogTitle>
            <DialogDescription>
              Stored only in this tab&apos;s sessionStorage and sent as <code className="font-mono text-xs">Authorization: Bearer …</code>.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submitTokenDialog();
            }}
            className="grid gap-4"
          >
            <div className="grid gap-1.5">
              <Label htmlFor="tenant-dialog-bearer-token">Bearer token</Label>
              <Input
                id="tenant-dialog-bearer-token"
                type="password"
                value={tokenInput}
                onChange={(event) => {
                  setTokenInput(event.target.value);
                  setTokenError(null);
                }}
                placeholder="Short-lived token"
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
              <p className="text-xs text-muted-foreground">Kubernetes authorizes Tenant view reads as the token&apos;s identity.</p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeTokenDialog} disabled={tokenBusy}>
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
