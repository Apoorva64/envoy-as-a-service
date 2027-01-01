"use client";

import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  CircleAlert,
  Globe2,
  Layers3,
  LockKeyhole,
  Route,
  Server,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  eventInvolvedObject,
  eventMessage,
  eventReason,
  eventType,
  sortKubernetesEvents,
  type KubeObject,
  type OverviewResponse,
} from "@/lib/portal";

function quantity(value: unknown): string {
  return value === undefined || value === null ? "0" : String(value);
}

function SummaryCard({
  label,
  value,
  note,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  note: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card size="sm" className="relative overflow-hidden">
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

function QuotaCard({ quotas }: { quotas: KubeObject[] }) {
  const rows: Array<{ key: string; quota: string; used: number; hard: number }> = [];
  for (const quota of quotas) {
    const status = (quota.status ?? {}) as Record<string, Record<string, string> | undefined>;
    const spec = (quota.spec ?? {}) as Record<string, Record<string, string> | undefined>;
    const hard = status.hard ?? spec.hard ?? {};
    const used = status.used ?? {};
    for (const key of Object.keys(hard).sort()) {
      const hardValue = Number(hard[key]);
      const usedValue = Number(used[key] ?? 0);
      rows.push({ key, quota: quota.metadata.name, used: usedValue, hard: hardValue });
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="size-4 text-primary" />
          Namespace quota
        </CardTitle>
        <CardDescription>Baseline quota is created and reconciled by the Namespace initializer from Tenant entitlements.</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            No ResourceQuota found. Wait for the Namespace initializer or inspect the metadata error.
          </div>
        ) : (
          <div className="grid gap-3">
            {rows.map((row) => {
              const percent = row.hard > 0 ? Math.min(100, Math.round((row.used / row.hard) * 100)) : row.used > 0 ? 100 : 0;
              const tone = percent >= 100 ? "bg-destructive" : percent >= 80 ? "bg-amber-500" : "bg-primary";
              return (
                <div key={`${row.quota}-${row.key}`} className="grid gap-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{row.key}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {quantity(row.used)} / {quantity(row.hard)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className={`h-full rounded-full transition-all ${tone}`} style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function MetadataCard({ namespace }: { namespace: KubeObject }) {
  const labels = namespace.metadata?.labels ?? {};
  const annotations = namespace.metadata?.annotations ?? {};
  const ready = annotations["edge.example.com/metadata-ready"] === "true";
  const error = annotations["edge.example.com/metadata-error"];
  const protectedLabels = Object.keys(labels)
    .filter((key) => key.startsWith("edge.") || key.startsWith("capsule."))
    .sort();
  const protectedAnnotations = Object.keys(annotations)
    .filter((key) => key.startsWith("edge."))
    .sort();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LockKeyhole className="size-4 text-primary" />
          Protected metadata and rights
        </CardTitle>
        <CardAction>
          <Badge
            variant="outline"
            className={
              ready ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"
            }
          >
            {ready ? "metadata-ready=true" : "metadata not ready"}
          </Badge>
        </CardAction>
        <CardDescription>
          Admin-owned Tenant rights are copied here by the Namespace initializer. Teams cannot edit these labels or annotations.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {error ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>Initializer error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="grid gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Labels</p>
            {protectedLabels.length ? (
              protectedLabels.map((key) => (
                <div key={key} className="rounded-lg border bg-muted/30 px-3 py-2">
                  <div className="break-all font-mono text-[0.7rem] text-muted-foreground">{key}</div>
                  <div className="mt-0.5 break-words text-sm font-medium">{labels[key]}</div>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">No protected labels found.</p>
            )}
          </div>
          <div className="grid gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Annotations / rights</p>
            {protectedAnnotations.map((key) => (
              <div key={key} className="rounded-lg border bg-muted/30 px-3 py-2">
                <div className="break-all font-mono text-[0.7rem] text-muted-foreground">{key}</div>
                <div className="mt-0.5 break-words text-sm font-medium">{annotations[key]}</div>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function Overview({ namespaceName, overview }: { namespaceName: string; overview: OverviewResponse }) {
  const items = (key: keyof OverviewResponse["resources"]) => overview.resources[key]?.items ?? [];
  const namespace = overview.namespace;
  const annotations = namespace.metadata?.annotations ?? {};
  const ready = annotations["edge.example.com/metadata-ready"] === "true";
  const listenerCount = items("listenersets").length + items("gateways").length;
  const zones = annotations["edge.example.com/zones"] ?? "—";
  const events = overview.events ?? [];
  const warningEvents = sortKubernetesEvents(events.filter((event) => eventType(event) === "Warning"));
  const latestWarning = warningEvents[0];

  return (
    <div className="grid gap-5">
      {overview.warnings?.length ? (
        <Alert>
          <CircleAlert className="text-amber-600" />
          <AlertTitle>Some resources could not be read</AlertTitle>
          <AlertDescription>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              {overview.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      {latestWarning ? (
        <Alert>
          <AlertTriangle className="text-amber-600" />
          <AlertTitle>
            {warningEvents.length} warning event{warningEvents.length === 1 ? "" : "s"} in this Namespace
          </AlertTitle>
          <AlertDescription>
            <span className="font-mono text-xs">{eventInvolvedObject(latestWarning)}</span> ·{" "}
            <span className="font-medium">{eventReason(latestWarning)}</span>: {eventMessage(latestWarning)}. Open the{" "}
            <span className="font-medium">Events</span> tab below for the full event list.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <SummaryCard
          label="Namespace"
          value={namespaceName}
          note={ready ? "Initialized · metadata-ready" : "Not initialized yet"}
          icon={ready ? BadgeCheck : CircleAlert}
        />
        <SummaryCard label="Backends" value={items("backends").length} note="External HTTPS origins" icon={Server} />
        <SummaryCard
          label="Listeners"
          value={listenerCount}
          note={`${items("listenersets").length} shared · ${items("gateways").length} dedicated`}
          icon={Globe2}
        />
        <SummaryCard label="Routes" value={items("httproutes").length} note="HTTPRoute objects" icon={Route} />
        <SummaryCard
          label="Certificates"
          value={items("certificates").length}
          note={`${items("issuers").length} Issuer(s)`}
          icon={Layers3}
        />
        <SummaryCard
          label="Egress policies"
          value={items("egresspolicies").length}
          note="CiliumNetworkPolicy objects"
          icon={Globe2}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="secondary">Tenant Zones: {zones}</Badge>
        <Separator orientation="vertical" className="h-4" />
        <span>DNS is team-managed: point records at dedicated Gateway addresses in the Gateways tab; ask a platform administrator for shared Gateway addresses.</span>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <QuotaCard quotas={overview.quotas ?? []} />
        <MetadataCard namespace={namespace} />
      </div>
    </div>
  );
}
