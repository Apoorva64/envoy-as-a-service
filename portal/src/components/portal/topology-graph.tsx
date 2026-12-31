"use client";

import { useMemo, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type NodeProps,
} from "@xyflow/react";
import {
  Activity,
  Boxes,
  Building2,
  CircleSlash2,
  Cloud,
  FileKey2,
  Globe2,
  KeyRound,
  Network,
  Route as RouteIcon,
  Server,
  ShieldCheck,
  Shuffle,
  Waypoints,
} from "lucide-react";

import { StatusBadge } from "@/components/portal/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { TopologyEdge, TopologyGraphData, TopologyNode, TopologyNodeData, TopologyNodeKind } from "@/lib/topology";
import { cn } from "@/lib/utils";

interface KindStyle {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  iconWrap: string;
  dot: string;
  edge: string;
}

const KIND_STYLES: Record<TopologyNodeKind, KindStyle> = {
  tenant: { icon: Building2, label: "Tenant", iconWrap: "bg-fuchsia-100 text-fuchsia-700", dot: "#a21caf", edge: "border-fuchsia-200" },
  namespace: { icon: Boxes, label: "Namespace", iconWrap: "bg-slate-100 text-slate-700", dot: "#475569", edge: "border-slate-200" },
  gateway: { icon: Network, label: "Gateway", iconWrap: "bg-blue-100 text-blue-700", dot: "#1d4ed8", edge: "border-blue-200" },
  listenerset: { icon: Waypoints, label: "ListenerSet", iconWrap: "bg-indigo-100 text-indigo-700", dot: "#4338ca", edge: "border-indigo-200" },
  sharedgateway: { icon: Cloud, label: "Shared Gateway", iconWrap: "bg-cyan-100 text-cyan-700", dot: "#0e7490", edge: "border-cyan-200" },
  route: { icon: RouteIcon, label: "HTTPRoute", iconWrap: "bg-violet-100 text-violet-700", dot: "#6d28d9", edge: "border-violet-200" },
  backend: { icon: Server, label: "Backend", iconWrap: "bg-teal-100 text-teal-700", dot: "#0f766e", edge: "border-teal-200" },
  origin: { icon: Globe2, label: "Origin", iconWrap: "bg-amber-100 text-amber-700", dot: "#b45309", edge: "border-amber-200" },
  hostname: { icon: Globe2, label: "Hostname", iconWrap: "bg-sky-100 text-sky-700", dot: "#0369a1", edge: "border-sky-200" },
  certificate: { icon: FileKey2, label: "Certificate", iconWrap: "bg-cyan-100 text-cyan-700", dot: "#0e7490", edge: "border-cyan-200" },
  issuer: { icon: ShieldCheck, label: "Issuer", iconWrap: "bg-emerald-100 text-emerald-700", dot: "#047857", edge: "border-emerald-200" },
  egress: { icon: Shuffle, label: "Egress policy", iconWrap: "bg-rose-100 text-rose-700", dot: "#be123c", edge: "border-rose-200" },
  originca: { icon: KeyRound, label: "Origin CA", iconWrap: "bg-pink-100 text-pink-700", dot: "#be185d", edge: "border-pink-200" },
  class: { icon: Cloud, label: "GatewayClass", iconWrap: "bg-blue-100 text-blue-700", dot: "#2563eb", edge: "border-blue-200" },
};

function TopologyNodeCard({ data, selected }: NodeProps<TopologyNode>) {
  const nodeData = data as TopologyNodeData;
  const style = KIND_STYLES[nodeData.kind];
  const Icon = style.icon;
  return (
    <div
      className={cn(
        "w-full rounded-xl border bg-card/95 px-3 py-2.5 text-left shadow-sm backdrop-blur transition-all",
        style.edge,
        selected ? "border-primary ring-2 ring-primary/30 shadow-md" : "hover:border-foreground/25 hover:shadow-md",
      )}
    >
      <Handle type="target" position={Position.Left} className="!size-2 !border-0 !bg-slate-300" />
      <Handle type="source" position={Position.Right} className="!size-2 !border-0 !bg-slate-300" />
      <div className="flex items-start gap-2.5">
        <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg", style.iconWrap)}>
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{style.label}</span>
            {nodeData.status ? (
              <span className="shrink-0 scale-90 origin-right">
                <StatusBadge status={nodeData.status} />
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 truncate text-sm font-semibold leading-tight" title={nodeData.label}>
            {nodeData.label}
          </div>
          <div className="mt-0.5 truncate text-[0.7rem] text-muted-foreground" title={nodeData.subtitle}>
            {nodeData.subtitle || "—"}
          </div>
        </div>
      </div>
    </div>
  );
}

const NODE_TYPES = { topology: TopologyNodeCard };

export function TopologyGraph({
  graph,
  title,
  description,
  className,
  graphHeight = "h-[620px]",
  emptyMessage = "No resources to visualise yet.",
}: {
  graph: TopologyGraphData;
  title: string;
  description: string;
  className?: string;
  graphHeight?: string;
  emptyMessage?: string;
}) {
  const [showFlow, setShowFlow] = useState(true);
  const [showReferences, setShowReferences] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const activeEdges = useMemo(
    () =>
      graph.edges.filter((edge) => {
        const group = (edge.data as TopologyEdge["data"] | undefined)?.group ?? "reference";
        return group === "flow" ? showFlow : showReferences;
      }),
    [graph.edges, showFlow, showReferences],
  );

  const activeNodes = useMemo(() => {
    if (showFlow && showReferences) return graph.nodes;
    const connected = new Set<string>();
    for (const edge of activeEdges) {
      connected.add(edge.source);
      connected.add(edge.target);
    }
    return graph.nodes.filter((node) => connected.has(node.id));
  }, [activeEdges, graph.nodes, showFlow, showReferences]);

  const nodeById = useMemo(() => new Map(activeNodes.map((node) => [node.id, node])), [activeNodes]);
  const selectedNode = selectedId ? nodeById.get(selectedId) : undefined;
  const selectedEdges = useMemo(
    () => (selectedId ? activeEdges.filter((edge) => edge.source === selectedId || edge.target === selectedId) : []),
    [activeEdges, selectedId],
  );

  const graphKey = `${showFlow}-${showReferences}-${graph.nodes.length}-${graph.edges.length}-${graph.stats.blocked}`;
  const hasContent = graph.nodes.length > 0;

  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="gap-3 border-b pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              <Activity className="size-4 text-primary" />
              {title}
              {graph.stats.blocked > 0 ? (
                <Badge variant="destructive" className="gap-1">
                  <CircleSlash2 className="size-3" />
                  {graph.stats.blocked} blocked flow{graph.stats.blocked === 1 ? "" : "s"}
                </Badge>
              ) : null}
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2">
            <div className="flex items-center gap-2">
              <Switch id={`flow-toggle-${title.replace(/\W+/g, "-")}`} checked={showFlow} onCheckedChange={setShowFlow} />
              <Label htmlFor={`flow-toggle-${title.replace(/\W+/g, "-")}`} className="cursor-pointer text-xs font-medium">
                Traffic flow
              </Label>
            </div>
            <div className="hidden h-4 w-px bg-border sm:block" />
            <div className="flex items-center gap-2">
              <Switch id={`ref-toggle-${title.replace(/\W+/g, "-")}`} checked={showReferences} onCheckedChange={setShowReferences} />
              <Label htmlFor={`ref-toggle-${title.replace(/\W+/g, "-")}`} className="cursor-pointer text-xs font-medium">
                Resource links
              </Label>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.7rem] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-5 rounded bg-teal-700" />
            configured HTTPS / egress flow
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-5 rounded border-t-2 border-dashed border-red-600" />
            blocked by egress policy
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-5 rounded border-t-2 border-dashed border-slate-400" />
            resource / policy reference
          </span>
          <span className="ml-auto inline-flex items-center gap-1.5">
            <Badge variant="secondary" className="font-mono text-[0.65rem]">{graph.stats.resources} resources</Badge>
            <Badge variant="secondary" className="font-mono text-[0.65rem]">{graph.stats.flows} flow edge{graph.stats.flows === 1 ? "" : "s"}</Badge>
          </span>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {!hasContent ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
            <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Waypoints className="size-5" />
            </span>
            <p className="font-medium">Nothing to map yet</p>
            <p className="max-w-md text-sm text-muted-foreground">{emptyMessage}</p>
          </div>
        ) : (
          <div className="grid lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className={cn("relative w-full border-b lg:border-b-0 lg:border-r", graphHeight)}>
              <ReactFlow
                key={graphKey}
                nodes={activeNodes}
                edges={activeEdges}
                nodeTypes={NODE_TYPES}
                fitView
                fitViewOptions={{ padding: 0.16, maxZoom: 1 }}
                minZoom={0.15}
                maxZoom={1.8}
                nodesDraggable={false}
                nodesConnectable={false}
                elementsSelectable
                onNodeClick={(_, node) => setSelectedId(node.id)}
                onPaneClick={() => setSelectedId(null)}
                proOptions={{ hideAttribution: true }}
              >
                <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#cbd5e1" />
                <Controls showInteractive={false} className="!rounded-lg !border !bg-background/90 !shadow-sm" />
                <MiniMap
                  pannable
                  zoomable
                  className="!rounded-lg !border !bg-background/90"
                  nodeColor={(node) => KIND_STYLES[(node.data as TopologyNodeData).kind]?.dot ?? "#94a3b8"}
                  maskColor="rgba(148, 163, 184, 0.12)"
                />
              </ReactFlow>
              {activeNodes.length === 0 ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/70">
                  <p className="rounded-lg border bg-card px-3 py-2 text-xs text-muted-foreground">Enable traffic flow or resource links to show nodes.</p>
                </div>
              ) : null}
            </div>
            <aside className="flex max-h-[620px] flex-col overflow-y-auto bg-muted/15 p-4">
              {selectedNode ? (
                <div className="grid gap-4">
                  <div className="flex items-start gap-2.5">
                    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", KIND_STYLES[selectedNode.data.kind].iconWrap)}>
                      {(() => {
                        const Icon = KIND_STYLES[selectedNode.data.kind].icon;
                        return <Icon className="size-4" />;
                      })()}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
                        {KIND_STYLES[selectedNode.data.kind].label}
                      </div>
                      <div className="break-words text-sm font-semibold">{selectedNode.data.label}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">{selectedNode.data.subtitle}</div>
                    </div>
                  </div>
                  {selectedNode.data.status ? <StatusBadge status={selectedNode.data.status} /> : null}
                  {selectedNode.data.tags?.length ? (
                    <div className="flex flex-wrap gap-1">
                      {selectedNode.data.tags.map((tag) => (
                        <Badge key={tag} variant="secondary" className="font-mono text-[0.65rem]">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                  {selectedNode.data.details?.length ? (
                    <div className="grid gap-2">
                      {selectedNode.data.details.map((detail) => (
                        <div key={detail.label} className="rounded-lg border bg-background px-2.5 py-2">
                          <div className="text-[0.65rem] font-medium uppercase tracking-wider text-muted-foreground">{detail.label}</div>
                          <div className="mt-0.5 break-words text-xs">{detail.value}</div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <div className="grid gap-2">
                    <div className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
                      Connected ({selectedEdges.length})
                    </div>
                    {selectedEdges.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No visible connections.</p>
                    ) : (
                      selectedEdges.map((edge) => {
                        const outgoing = edge.source === selectedNode.id;
                        const other = nodeById.get(outgoing ? edge.target : edge.source);
                        const edgeData = edge.data as TopologyEdge["data"] | undefined;
                        const blocked = Boolean(edgeData?.blocked);
                        const flow = edgeData?.group === "flow";
                        return (
                          <button
                            key={edge.id}
                            type="button"
                            onClick={() => other && setSelectedId(other.id)}
                            className="flex items-start gap-2 rounded-lg border bg-background px-2.5 py-2 text-left transition-colors hover:border-foreground/25 hover:bg-muted/40"
                          >
                            <span
                              className={cn(
                                "mt-1 size-2 shrink-0 rounded-full",
                                blocked ? "bg-red-500" : flow ? "bg-teal-600" : "bg-slate-400",
                              )}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-medium">
                                {outgoing ? "→" : "←"} {other?.data.label ?? other?.id ?? "unknown"}
                              </span>
                              <span className={cn("block text-[0.68rem]", blocked ? "text-red-600" : "text-muted-foreground")}>
                                {edgeData?.label || (flow ? "traffic flow" : "resource link")}
                              </span>
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid gap-3">
                  <div>
                    <div className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">Inspector</div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      Select any node to inspect its status, configuration, and connected flows or resources. Drag to pan, scroll to zoom.
                    </p>
                  </div>
                  <div className="rounded-lg border bg-background p-3 text-xs leading-relaxed text-muted-foreground">
                    <span className="font-medium text-foreground">Traffic flow</span> follows client hostname → listener/Gateway →
                    HTTPRoute → Backend → external origin. On dedicated Gateways, egress policy allow rules (FQDN:port) are shown in
                    green; origins not allowed by any policy are marked blocked by the default-deny baseline (`egress: [{}]`).
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(["tenant", "namespace", "gateway", "route", "backend", "origin", "certificate", "egress"] as TopologyNodeKind[]).map(
                      (kind) => {
                        const style = KIND_STYLES[kind];
                        const Icon = style.icon;
                        return (
                          <div key={kind} className="flex items-center gap-2 rounded-lg border bg-background px-2 py-1.5 text-[0.7rem]">
                            <span className={cn("flex size-5 items-center justify-center rounded", style.iconWrap)}>
                              <Icon className="size-3" />
                            </span>
                            {style.label}
                          </div>
                        );
                      },
                    )}
                  </div>
                  <p className="text-[0.68rem] leading-relaxed text-muted-foreground">
                    Flow paths are derived from the configured listeners, HTTPRoutes, Backends and Cilium egress policies. They show
                    intended data paths and policy decisions, not packet counters or sampled telemetry.
                  </p>
                </div>
              )}
            </aside>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
