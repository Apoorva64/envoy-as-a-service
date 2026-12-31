"use client";

import { useMemo } from "react";
import { EventsTable } from "@/components/portal/events-table";
import {
  Bell,
  CircleAlert,
  FileCode2,
  LockKeyhole,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";

import { StatusBadge } from "@/components/portal/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  backendSummary,
  backendTLSSummary,
  certificateSummary,
  egressSummary,
  gatewayAddressSummary,
  issuerType,
  listenerSummary,
  parentSummary,
  RESOURCE_TABS,
  routeBackendsSummary,
  routeParentsSummary,
  eventType,
  statusOf,
  type KubeObject,
  type OverviewResponse,
  type ResourceCollection,
  type ResourceKey,
  type WorkspaceTab,
} from "@/lib/portal";
import { toYamlInline } from "@/lib/yaml";

interface Column {
  header: string;
  className?: string;
  render: (item: KubeObject) => React.ReactNode;
}

function NameCell({ item, subtitle }: { item: KubeObject; subtitle: string }) {
  return (
    <div className="min-w-40">
      <div className="font-medium text-foreground">{item.metadata.name}</div>
      <div className="mt-0.5 max-w-80 truncate text-xs text-muted-foreground" title={subtitle}>
        {subtitle || "—"}
      </div>
    </div>
  );
}

function Detail({ children, mono = false }: { children: React.ReactNode; mono?: boolean }) {
  return <span className={mono ? "font-mono text-xs text-muted-foreground" : "text-sm text-muted-foreground"}>{children}</span>;
}

function columnsFor(key: ResourceKey): Column[] {
  switch (key) {
    case "backends":
      return [
        { header: "Name", render: (item) => <NameCell item={item} subtitle={item.metadata.namespace ?? ""} /> },
        { header: "Origin", render: (item) => <Detail mono>{backendSummary(item) || "—"}</Detail> },
        { header: "TLS", render: (item) => <Detail mono>{backendTLSSummary(item)}</Detail> },
        { header: "Status", render: (item) => <StatusBadge status={statusOf(item)} /> },
      ];
    case "issuers":
      return [
        { header: "Name", render: (item) => <NameCell item={item} subtitle={item.metadata.namespace ?? ""} /> },
        { header: "Type", render: (item) => <Detail mono>{issuerType(item)}</Detail> },
        {
          header: "Details",
          render: (item) => {
            const spec = (item.spec ?? {}) as Record<string, Record<string, unknown> | undefined>;
            const details = spec.acme?.server ?? spec.ca?.secretName ?? "—";
            return <Detail mono>{String(details)}</Detail>;
          },
        },
        { header: "Status", render: (item) => <StatusBadge status={statusOf(item)} /> },
      ];
    case "certificates":
      return [
        { header: "Name", render: (item) => <NameCell item={item} subtitle={certificateSummary(item)} /> },
        {
          header: "Secret",
          render: (item) => <Detail mono>{String(item.spec?.secretName ?? "—")}</Detail>,
        },
        {
          header: "Hostnames",
          render: (item) => {
            const dnsNames = Array.isArray(item.spec?.dnsNames) ? (item.spec?.dnsNames as unknown[]) : [];
            return <Detail mono>{dnsNames.map(String).join(", ") || "—"}</Detail>;
          },
        },
        { header: "Status", render: (item) => <StatusBadge status={statusOf(item)} /> },
      ];
    case "listenersets":
      return [
        { header: "Name", render: (item) => <NameCell item={item} subtitle={`parent: ${parentSummary(item)}`} /> },
        {
          header: "Listener",
          render: (item) => {
            const listeners = listenerSummary(item);
            return (
              <div className="grid max-w-xl gap-1">
                {listeners.length ? (
                  listeners.map((listener) => (
                    <Detail key={listener} mono>
                      {listener}
                    </Detail>
                  ))
                ) : (
                  <Detail>—</Detail>
                )}
              </div>
            );
          },
        },
        { header: "Status", render: (item) => <StatusBadge status={statusOf(item)} /> },
      ];
    case "gateways":
      return [
        {
          header: "Name",
          render: (item) => <NameCell item={item} subtitle={`class: ${String(item.spec?.gatewayClassName ?? "?")}`} />,
        },
        {
          header: "Listener",
          render: (item) => {
            const listeners = listenerSummary(item);
            return (
              <div className="grid max-w-xl gap-1">
                {listeners.length ? (
                  listeners.map((listener) => (
                    <Detail key={listener} mono>
                      {listener}
                    </Detail>
                  ))
                ) : (
                  <Detail>—</Detail>
                )}
              </div>
            );
          },
        },
        {
          header: "Address",
          render: (item) => <Detail mono>{gatewayAddressSummary(item) || "not assigned yet"}</Detail>,
        },
        { header: "Status", render: (item) => <StatusBadge status={statusOf(item)} /> },
      ];
    case "httproutes":
      return [
        { header: "Name", render: (item) => <NameCell item={item} subtitle={routeParentsSummary(item)} /> },
        {
          header: "Hostnames",
          render: (item) => {
            const hostnames = Array.isArray(item.spec?.hostnames) ? (item.spec?.hostnames as unknown[]) : [];
            return <Detail mono>{hostnames.map(String).join(", ") || "—"}</Detail>;
          },
        },
        { header: "Backends", render: (item) => <Detail mono>{routeBackendsSummary(item) || "—"}</Detail> },
        { header: "Status", render: (item) => <StatusBadge status={statusOf(item)} /> },
      ];
    case "egresspolicies":
      return [
        { header: "Name", render: (item) => <NameCell item={item} subtitle={item.metadata.namespace ?? ""} /> },
        {
          header: "Selector",
          render: (item) => (
            <Detail mono>
              {toYamlInline((item.spec?.endpointSelector as Record<string, unknown> | undefined) ?? {})}
            </Detail>
          ),
        },
        { header: "Egress", render: (item) => <Detail mono>{egressSummary(item)}</Detail> },
        { header: "Status", render: (item) => <StatusBadge status={statusOf(item)} /> },
      ];
  }
}

function isProtected(item: KubeObject): boolean {
  return item.metadata.name === "edge-default-deny-egress";
}

function TableSkeleton() {
  return (
    <div className="grid gap-2 p-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="grid grid-cols-[1.2fr_2fr_1fr_1fr] items-center gap-4">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-8 w-32 justify-self-end" />
        </div>
      ))}
    </div>
  );
}

export function ResourceWorkspace({
  namespace,
  overview,
  tab,
  loading,
  onTabChange,
  onRefresh,
  onNew,
  onApplyJson,
  onEdit,
  onDelete,
}: {
  namespace: string;
  overview: OverviewResponse;
  tab: WorkspaceTab;
  loading: boolean;
  onTabChange: (tab: WorkspaceTab) => void;
  onRefresh: () => void;
  onNew: () => void;
  onApplyJson: () => void;
  onEdit: (item: KubeObject) => void;
  onDelete: (item: KubeObject) => void;
}) {
  const isEvents = tab === "events";
  const resourceTab = isEvents ? null : tab;
  const tabInfo = resourceTab ? (RESOURCE_TABS.find((item) => item.key === resourceTab) ?? RESOURCE_TABS[0]) : null;
  const collection: ResourceCollection = resourceTab ? (overview.resources[resourceTab] ?? { items: [] }) : { items: [] };
  const items = useMemo(() => (resourceTab ? (overview.resources[resourceTab]?.items ?? []) : []), [overview, resourceTab]);
  const sorted = useMemo(
    () => [...items].sort((a, b) => a.metadata.name.localeCompare(b.metadata.name)),
    [items],
  );
  const columns = useMemo(() => (resourceTab ? columnsFor(resourceTab) : []), [resourceTab]);
  const events = useMemo(() => overview.events ?? [], [overview.events]);
  const warningEventCount = useMemo(() => events.filter((event) => eventType(event) === "Warning").length, [events]);

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <Tabs value={tab} onValueChange={(value) => onTabChange(String(value) as WorkspaceTab)} className="gap-0">
        <div className="overflow-x-auto border-b bg-muted/20 px-3 pt-2">
          <TabsList variant="line" className="h-10 w-max min-w-full justify-start gap-2">
            {RESOURCE_TABS.map((item) => {
              const count = overview.resources[item.key]?.items?.length ?? 0;
              return (
                <TabsTrigger key={item.key} value={item.key} className="flex-none px-2.5 after:bottom-[-9px]">
                  {item.shortTitle}
                  <span className="ml-1 rounded-full bg-muted px-1.5 py-0.5 font-mono text-[0.68rem] tabular-nums text-muted-foreground">
                    {count}
                  </span>
                </TabsTrigger>
              );
            })}
            <TabsTrigger value="events" className="flex-none px-2.5 after:bottom-[-9px]">
              <Bell className="size-3.5" />
              Events
              <span className="ml-1 rounded-full bg-muted px-1.5 py-0.5 font-mono text-[0.68rem] tabular-nums text-muted-foreground">
                {events.length}
              </span>
              {warningEventCount > 0 ? (
                <span className="ml-1 rounded-full bg-red-100 px-1.5 py-0.5 font-mono text-[0.68rem] tabular-nums text-red-700">
                  {warningEventCount}
                </span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-base font-semibold tracking-tight">{isEvents ? "Kubernetes events" : tabInfo?.title}</h2>
            <p className="max-w-3xl text-sm text-muted-foreground">
              {isEvents
                ? "Recent Namespace events from Kubernetes controllers, Gateway API, Envoy Gateway and cert-manager — including invalid listeners, certificate problems and route attachment errors."
                : tabInfo?.description}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onRefresh} disabled={loading} aria-label="Refresh namespace">
              <RefreshCw className={loading ? "size-3.5 animate-spin" : "size-3.5"} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            {!isEvents ? (
              <>
                <Button variant="outline" size="sm" onClick={onApplyJson}>
                  <FileCode2 className="size-3.5" />
                  Apply YAML
                </Button>
                <Button size="sm" onClick={onNew}>
                  <Plus className="size-3.5" />
                  New
                </Button>
              </>
            ) : null}
          </div>
        </div>

        <TabsContent value="events" className="m-0">
          {loading && events.length === 0 ? <TableSkeleton /> : <EventsTable events={events} />}
        </TabsContent>

        {resourceTab ? (
          <TabsContent value={resourceTab} className="m-0">
          {loading && items.length === 0 ? (
            <TableSkeleton />
          ) : collection.error ? (
            <div className="p-4">
              <Alert variant="destructive">
                <CircleAlert />
                <AlertTitle>Could not read {(tabInfo?.title ?? "resources").toLowerCase()}</AlertTitle>
                <AlertDescription>{collection.error}</AlertDescription>
              </Alert>
            </div>
          ) : sorted.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
              <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Plus className="size-5" />
              </div>
              <div className="space-y-1">
                <p className="font-medium">{tabInfo?.emptyTitle}</p>
                <p className="mx-auto max-w-md text-sm text-muted-foreground">{tabInfo?.emptyDescription}</p>
              </div>
              <div className="mt-1 flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={onNew}>
                  <Plus className="size-3.5" />
                  New {tabInfo?.singularTitle}
                </Button>
                <Button variant="outline" size="sm" onClick={onApplyJson}>
                  <FileCode2 className="size-3.5" />
                  Apply YAML
                </Button>
              </div>
              <p className="mt-1 font-mono text-[0.7rem] text-muted-foreground">Namespace: {namespace}</p>
            </div>
          ) : (
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow className="hover:bg-transparent">
                  {columns.map((column) => (
                    <TableHead key={column.header} className="px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {column.header}
                    </TableHead>
                  ))}
                  <TableHead className="px-4 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((item) => {
                  const protectedPolicy = isProtected(item);
                  return (
                    <TableRow key={item.metadata.name} className="align-top">
                      {columns.map((column) => (
                        <TableCell key={column.header} className="px-4 py-3 align-top whitespace-normal">
                          {column.render(item)}
                        </TableCell>
                      ))}
                      <TableCell className="px-4 py-3 text-right align-top">
                        {protectedPolicy ? (
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full border bg-muted px-2.5 py-1 text-xs text-muted-foreground"
                            title="Controller-owned default-deny egress baseline (egress: [{}]). Add your own CiliumNetworkPolicy instead."
                          >
                            <LockKeyhole className="size-3" />
                            Protected
                          </span>
                        ) : (
                          <div className="flex justify-end gap-1.5">
                            <Button variant="ghost" size="sm" onClick={() => onEdit(item)}>
                              <Pencil className="size-3.5" />
                              Edit YAML
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => onDelete(item)}
                              aria-label={`Delete ${item.metadata.name}`}
                            >
                              <Trash2 className="size-3.5" />
                              Delete
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          </TabsContent>
        ) : null}
      </Tabs>
    </Card>
  );
}
