"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Bell, Clock3 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  eventCount,
  eventInvolvedObject,
  eventMessage,
  eventReason,
  eventSource,
  eventTimestamp,
  eventType,
  sortKubernetesEvents,
  type KubeObject,
} from "@/lib/portal";

function relativeTime(timestamp: string): string {
  if (!timestamp) return "—";
  const value = Date.parse(timestamp);
  if (Number.isNaN(value)) return timestamp;
  const seconds = Math.max(0, Math.round((Date.now() - value) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export function EventsTable({ events }: { events: KubeObject[] }) {
  const [warningsOnly, setWarningsOnly] = useState(false);
  const sorted = useMemo(() => sortKubernetesEvents(events), [events]);
  const warningCount = useMemo(() => events.filter((event) => eventType(event) === "Warning").length, [events]);
  const shown = warningsOnly ? sorted.filter((event) => eventType(event) === "Warning") : sorted;

  if (!sorted.length) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
        <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Bell className="size-5" />
        </div>
        <div className="space-y-1">
          <p className="font-medium">No Kubernetes events yet</p>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            Controller messages about listeners, Gateways, routes, certificates and other objects in this Namespace will appear here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/10 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="font-mono text-[0.68rem]">
            {sorted.length} event{sorted.length === 1 ? "" : "s"}
          </Badge>
          {warningCount > 0 ? (
            <Badge variant="destructive" className="gap-1 font-mono text-[0.68rem]">
              <AlertTriangle className="size-3" />
              {warningCount} warning{warningCount === 1 ? "" : "s"}
            </Badge>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={warningsOnly ? "outline" : "secondary"}
            onClick={() => setWarningsOnly(false)}
          >
            All
          </Button>
          <Button
            type="button"
            size="sm"
            variant={warningsOnly ? "secondary" : "outline"}
            onClick={() => setWarningsOnly(true)}
            disabled={warningCount === 0}
          >
            Warnings{warningCount ? ` (${warningCount})` : ""}
          </Button>
        </div>
      </div>
      {shown.length === 0 ? (
        <div className="px-6 py-10 text-center text-sm text-muted-foreground">No warning events in this Namespace.</div>
      ) : (
        <Table>
          <TableHeader className="bg-muted/30">
            <TableRow className="hover:bg-transparent">
              {["Type", "Reason", "Object", "Message", "Count", "Last seen", "Source"].map((header) => (
                <TableHead key={header} className="px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((event, index) => {
              const warning = eventType(event) === "Warning";
              const timestamp = eventTimestamp(event);
              return (
                <TableRow
                  key={event.metadata.uid ?? event.metadata.name ?? `${eventReason(event)}-${index}`}
                  className={`align-top ${warning ? "bg-amber-50/40 dark:bg-amber-950/10" : ""}`}
                >
                  <TableCell className="px-4 py-3 align-top">
                    {warning ? (
                      <Badge variant="destructive" className="gap-1 text-[0.68rem]">
                        <AlertTriangle className="size-3" />
                        Warning
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[0.68rem]">
                        Normal
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3 align-top font-mono text-xs font-medium">{eventReason(event)}</TableCell>
                  <TableCell className="px-4 py-3 align-top whitespace-normal">
                    <span className="font-mono text-xs text-muted-foreground">{eventInvolvedObject(event)}</span>
                  </TableCell>
                  <TableCell className="max-w-xl px-4 py-3 align-top whitespace-normal text-sm">{eventMessage(event) || "—"}</TableCell>
                  <TableCell className="px-4 py-3 align-top font-mono text-xs tabular-nums">{eventCount(event)}</TableCell>
                  <TableCell className="px-4 py-3 align-top whitespace-nowrap text-xs text-muted-foreground" title={timestamp}>
                    <span className="inline-flex items-center gap-1">
                      <Clock3 className="size-3" />
                      {relativeTime(timestamp)}
                    </span>
                  </TableCell>
                  <TableCell className="px-4 py-3 align-top whitespace-normal font-mono text-[0.7rem] text-muted-foreground">
                    {eventSource(event)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
