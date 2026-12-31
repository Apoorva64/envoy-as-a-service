import dagre from "@dagrejs/dagre";
import { MarkerType, Position, type Edge, type Node } from "@xyflow/react";

import {
  metadataAnnotation,
  metadataLabel,
  statusOf,
  type AdminOverviewResponse,
  type JsonObject,
  type KubeObject,
  type OverviewResponse,
  type StatusSummary,
} from "./portal";
import { toYamlInline } from "./yaml";

export type TopologyNodeKind =
  | "tenant"
  | "namespace"
  | "gateway"
  | "listenerset"
  | "sharedgateway"
  | "route"
  | "backend"
  | "origin"
  | "hostname"
  | "certificate"
  | "issuer"
  | "egress"
  | "originca"
  | "class";

export interface TopologyNodeData extends Record<string, unknown> {
  label: string;
  kind: TopologyNodeKind;
  subtitle?: string;
  status?: StatusSummary;
  tags?: string[];
  details?: Array<{ label: string; value: string }>;
  namespace?: string;
}

export type TopologyEdgeGroup = "flow" | "reference";

export interface TopologyEdgeData extends Record<string, unknown> {
  group: TopologyEdgeGroup;
  label?: string;
  blocked?: boolean;
}

export type TopologyNode = Node<TopologyNodeData>;
export type TopologyEdge = Edge<TopologyEdgeData>;

export interface TopologyGraphData {
  nodes: TopologyNode[];
  edges: TopologyEdge[];
  stats: {
    nodes: number;
    resources: number;
    flows: number;
    blocked: number;
  };
}

export interface TenantNamespaceOverview {
  name: string;
  overview?: OverviewResponse;
  error?: string;
}

interface RawNode {
  id: string;
  data: TopologyNodeData;
}

interface RawEdge {
  id: string;
  source: string;
  target: string;
  group: TopologyEdgeGroup;
  label?: string;
  blocked?: boolean;
}

const asRecord = (value: unknown): JsonObject =>
  value && typeof value === "object" ? (value as JsonObject) : {};

const asArray = (value: unknown): JsonObject[] =>
  Array.isArray(value) ? (value as JsonObject[]) : [];

const text = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : value === undefined || value === null ? fallback : String(value);

function nodeSize(kind: TopologyNodeKind): { width: number; height: number } {
  if (kind === "tenant" || kind === "namespace") return { width: 210, height: 86 };
  if (kind === "hostname" || kind === "origin") return { width: 210, height: 80 };
  return { width: 230, height: 86 };
}

function edgeColor(edge: RawEdge): string {
  if (edge.blocked) return "#dc2626";
  if (edge.group === "flow") return "#0f766e";
  return "#94a3b8";
}

function finalizeTopology(rawNodes: RawNode[], rawEdges: RawEdge[]): TopologyGraphData {
  const uniqueNodes = new Map<string, RawNode>();
  for (const node of rawNodes) {
    if (!uniqueNodes.has(node.id)) uniqueNodes.set(node.id, node);
  }
  const uniqueEdges = new Map<string, RawEdge>();
  for (const edge of rawEdges) {
    if (!uniqueNodes.has(edge.source) || !uniqueNodes.has(edge.target)) continue;
    const key = edge.id || `${edge.source}->${edge.target}:${edge.group}`;
    if (!uniqueEdges.has(key)) uniqueEdges.set(key, { ...edge, id: key });
  }
  const nodes = [...uniqueNodes.values()];
  const edges = [...uniqueEdges.values()];
  if (nodes.length === 0) {
    return { nodes: [], edges: [], stats: { nodes: 0, resources: 0, flows: 0, blocked: 0 } };
  }

  const graph = new dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: "LR", nodesep: 26, ranksep: 92, marginx: 24, marginy: 24 });
  for (const node of nodes) {
    graph.setNode(node.id, nodeSize(node.data.kind));
  }
  for (const edge of edges) {
    graph.setEdge(edge.source, edge.target);
  }
  dagre.layout(graph);

  const flowEdges = edges.filter((edge) => edge.group === "flow");
  const positionedNodes: TopologyNode[] = nodes.map((node) => {
    const size = nodeSize(node.data.kind);
    const point = graph.node(node.id) as { x: number; y: number } | undefined;
    return {
      id: node.id,
      type: "topology",
      position: {
        x: (point?.x ?? 0) - size.width / 2,
        y: (point?.y ?? 0) - size.height / 2,
      },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      draggable: false,
      connectable: false,
      selectable: true,
      data: node.data,
      style: { width: size.width },
    };
  });

  const flowEdgesOut = edges.map((edge) => {
    const color = edgeColor(edge);
    const isFlow = edge.group === "flow";
    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: "smoothstep",
      animated: isFlow && !edge.blocked,
      label: edge.label,
      data: { group: edge.group, label: edge.label, blocked: Boolean(edge.blocked) },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 16, height: 16 },
      style: {
        stroke: color,
        strokeWidth: isFlow ? 2 : 1.4,
        strokeDasharray: edge.group === "reference" ? "5 5" : edge.blocked ? "4 4" : undefined,
      },
      labelStyle: { fill: edge.blocked ? "#b91c1c" : isFlow ? "#0f766e" : "#64748b", fontSize: 10, fontWeight: 600 },
      labelBgStyle: { fill: "#ffffff", fillOpacity: 0.88 },
      labelBgPadding: [4, 2] as [number, number],
      labelBgBorderRadius: 4,
      zIndex: isFlow ? 2 : 1,
    } satisfies TopologyEdge;
  });

  return {
    nodes: positionedNodes,
    edges: flowEdgesOut,
    stats: {
      nodes: nodes.length,
      resources: nodes.filter((node) => !["tenant", "namespace", "class"].includes(node.data.kind)).length,
      flows: flowEdges.length,
      blocked: flowEdges.filter((edge) => edge.blocked).length,
    },
  };
}

function matchFQDN(pattern: string, hostname: string): boolean {
  if (pattern === hostname) return true;
  if (pattern.startsWith("*.")) {
    const suffix = pattern.slice(1);
    return hostname.endsWith(suffix) && hostname.length > suffix.length;
  }
  return false;
}

function parsePorts(rule: JsonObject): string[] {
  const ports: string[] = [];
  for (const toPort of asArray(rule.toPorts)) {
    for (const port of asArray(toPort.ports)) {
      ports.push(`${text(port.port, "any")}/${text(port.protocol, "TCP")}`);
    }
  }
  return ports;
}

function buildNamespaceRaw(namespace: string, overview: OverviewResponse, prefix: string): { nodes: RawNode[]; edges: RawEdge[] } {
  const nodes = new Map<string, RawNode>();
  const edges: RawEdge[] = [];
  const resources = overview.resources ?? ({} as OverviewResponse["resources"]);
  const items = (key: keyof OverviewResponse["resources"]): KubeObject[] => resources[key]?.items ?? [];

  const addNode = (id: string, data: TopologyNodeData): string => {
    const full = `${prefix}${id}`;
    if (!nodes.has(full)) nodes.set(full, { id: full, data: { ...data, namespace } });
    return full;
  };
  const addEdge = (id: string, source: string, target: string, group: TopologyEdgeGroup, label?: string, blocked = false) => {
    edges.push({ id: `${prefix}${id}`, source, target, group, label, blocked });
  };

  // Issuers and Certificates first so listeners/gateways can link TLS Secrets.
  const issuerIds = new Map<string, string>();
  for (const issuer of items("issuers")) {
    const name = issuer.metadata.name;
    const spec = asRecord(issuer.spec);
    const type = ["selfSigned", "acme", "ca", "vault", "venafi", "external"].find((key) => key in spec) ?? "custom";
    issuerIds.set(
      name,
      addNode(`issuer:${name}`, {
        label: name,
        kind: "issuer",
        subtitle: `Issuer · ${type}`,
        status: statusOf(issuer),
        details: [
          { label: "Type", value: type },
          { label: "ACME server", value: text(asRecord(spec.acme).server, "—") },
          { label: "CA secret", value: text(asRecord(spec.ca).secretName, "—") },
        ],
      }),
    );
  }

  const certIdsBySecret = new Map<string, string>();
  const certIds = new Set<string>();
  for (const certificate of items("certificates")) {
    const name = certificate.metadata.name;
    const spec = asRecord(certificate.spec);
    const secretName = text(spec.secretName, "—");
    const issuerRef = asRecord(spec.issuerRef);
    const issuerName = text(issuerRef.name);
    const certId = addNode(`certificate:${name}`, {
      label: name,
      kind: "certificate",
      subtitle: `Certificate · secret ${secretName}`,
      status: statusOf(certificate),
      tags: asArray(spec.dnsNames).map((item) => text(item)).filter(Boolean),
      details: [
        { label: "TLS Secret", value: secretName },
        { label: "Issuer", value: `${text(issuerRef.kind, "Issuer")}/${issuerName || "?"}` },
        { label: "DNS names", value: asArray(spec.dnsNames).map((item) => text(item)).join(", ") || "—" },
      ],
    });
    certIds.add(certId);
    if (secretName !== "—") certIdsBySecret.set(secretName, certId);
    const issuerId = issuerIds.get(issuerName);
    if (issuerId) addEdge(`cert:${name}->issuer:${issuerName}`, certId, issuerId, "reference", "issuerRef");
  }

  // Backends and their external origins.
  const backendIds = new Map<string, string>();
  const originIdByHostname = new Map<string, string>();
  const ensureOrigin = (hostname: string, port: string, subtitle = "External HTTPS origin", extraDetails: Array<{ label: string; value: string }> = []) => {
    const id = `origin:${hostname}:${port}`;
    const full = addNode(id, {
      label: hostname,
      kind: "origin",
      subtitle: `${subtitle} · :${port}`,
      tags: [subtitle],
      details: [{ label: "Hostname", value: hostname }, { label: "Port", value: port }, ...extraDetails],
    });
    if (!originIdByHostname.has(hostname)) originIdByHostname.set(hostname, full);
    return full;
  };

  for (const backend of items("backends")) {
    const name = backend.metadata.name;
    const spec = asRecord(backend.spec);
    const endpoints = asArray(spec.endpoints);
    const firstFQDN = asRecord(asArray(endpoints[0]?.fqdn ? [endpoints[0].fqdn] : [])[0] ?? endpoints[0]?.fqdn);
    // Endpoint fqdn is an object, not an array; parse directly to avoid losing fields.
    const endpointFQDN = asRecord(asRecord(endpoints[0]).fqdn);
    const hostname = text(endpointFQDN.hostname, text(firstFQDN.hostname, "?"));
    const port = text(endpointFQDN.port, "443");
    const tls = asRecord(spec.tls);
    const caRefs = asArray(tls.caCertificateRefs);
    const trust = tls.wellKnownCACertificates ? `System (${text(tls.wellKnownCACertificates)})` : caRefs.length ? `ConfigMap ${text(caRefs[0].name, "?")}` : "Not configured";
    const backendId = addNode(`backend:${name}`, {
      label: name,
      kind: "backend",
      subtitle: `${hostname}:${port}`,
      status: statusOf(backend),
      tags: [hostname],
      details: [
        { label: "Origin", value: `${hostname}:${port}` },
        { label: "SNI", value: text(tls.sni, "—") },
        { label: "TLS trust", value: trust },
        { label: "Endpoints", value: endpoints.map((endpoint) => `${text(asRecord(endpoint.fqdn).hostname, "?")}:${text(asRecord(endpoint.fqdn).port, "443")}`).join(", ") || "—" },
      ],
    });
    backendIds.set(name, backendId);
    const originId = ensureOrigin(hostname, port, "External HTTPS origin", [
      { label: "SNI", value: text(tls.sni, "—") },
      { label: "TLS trust", value: trust },
    ]);
    addEdge(`backend:${name}->origin`, backendId, originId, "flow", `HTTPS :${port}`);
    for (const endpoint of endpoints.slice(1)) {
      const extraFQDN = asRecord(endpoint.fqdn);
      const extraHost = text(extraFQDN.hostname);
      if (!extraHost) continue;
      const extraPort = text(extraFQDN.port, "443");
      const extraOrigin = ensureOrigin(extraHost, extraPort, "External HTTPS origin");
      addEdge(`backend:${name}->origin:${extraHost}:${extraPort}`, backendId, extraOrigin, "flow", `HTTPS :${extraPort}`);
    }
  }

  // Shared Gateways referenced by ListenerSets (may live in platform namespaces).
  const sharedGatewayIds = new Map<string, string>();
  const ensureSharedGateway = (name: string, gatewayNamespace: string): string => {
    const key = `${gatewayNamespace}/${name}`;
    const id = `sharedgateway:${key}`;
    const full = addNode(id, {
      label: name,
      kind: "sharedgateway",
      subtitle: `${gatewayNamespace} · shared Gateway`,
      tags: ["Shared pool", "Admin-managed egress"],
      details: [
        { label: "Namespace", value: gatewayNamespace },
        { label: "Role", value: "Administrator-owned shared Gateway" },
        { label: "Egress", value: "Admin-managed shared-pool Cilium policy" },
      ],
    });
    sharedGatewayIds.set(key, full);
    return full;
  };

  // ListenerSets.
  const listenerIds = new Map<string, string>();
  for (const listenerSet of items("listenersets")) {
    const name = listenerSet.metadata.name;
    const spec = asRecord(listenerSet.spec);
    const listeners = asArray(spec.listeners);
    const parentRef = asRecord(spec.parentRef);
    const parentName = text(parentRef.name, "?");
    const parentNamespace = text(parentRef.namespace, namespace);
    const listenerId = addNode(`listenerset:${name}`, {
      label: name,
      kind: "listenerset",
      subtitle: `ListenerSet · ${listeners.map((listener) => text(listener.hostname, "any")).join(", ") || "no listeners"}`,
      status: statusOf(listenerSet),
      tags: listeners.map((listener) => text(listener.hostname)).filter(Boolean),
      details: [
        { label: "Parent", value: `Gateway ${parentNamespace}/${parentName}` },
        { label: "Listeners", value: listeners.map((listener) => `${text(listener.name)} · ${text(listener.hostname, "any")} · :${text(listener.port, "443")}`).join(" | ") || "—" },
        { label: "TLS Secrets", value: listeners.flatMap((listener) => asArray(asRecord(listener.tls).certificateRefs).map((ref) => text(ref.name))).join(", ") || "—" },
      ],
    });
    listenerIds.set(name, listenerId);
    const sharedGatewayId = ensureSharedGateway(parentName, parentNamespace);
    addEdge(`listenerset:${name}->shared:${parentNamespace}/${parentName}`, listenerId, sharedGatewayId, "reference", "parentRef");

    for (const listener of listeners) {
      const refs = asArray(asRecord(listener.tls).certificateRefs);
      for (const ref of refs) {
        const secretName = text(ref.name);
        const certId = certIdsBySecret.get(secretName);
        if (certId) addEdge(`cert:${secretName}->listenerset:${name}`, certId, listenerId, "reference", `TLS ${secretName}`);
      }
    }
  }

  // Dedicated Gateways.
  const dedicatedGatewayIds = new Map<string, string>();
  for (const gateway of items("gateways")) {
    const name = gateway.metadata.name;
    const spec = asRecord(gateway.spec);
    const listeners = asArray(spec.listeners);
    const addresses = asArray(asRecord(gateway.status).addresses).map((address) => text(address.value)).filter(Boolean).join(", ") || "not assigned yet";
    const gatewayId = addNode(`gateway:${name}`, {
      label: name,
      kind: "gateway",
      subtitle: `${text(spec.gatewayClassName, "GatewayClass")} · dedicated Gateway`,
      status: statusOf(gateway),
      tags: listeners.map((listener) => text(listener.hostname)).filter(Boolean),
      details: [
        { label: "GatewayClass", value: text(spec.gatewayClassName, "—") },
        { label: "Addresses", value: addresses },
        { label: "Listeners", value: listeners.map((listener) => `${text(listener.name)} · ${text(listener.hostname, "any")} · :${text(listener.port, "443")}`).join(" | ") || "—" },
        { label: "Egress", value: "Default-deny baseline; team CiliumNetworkPolicy allow rules apply" },
      ],
    });
    dedicatedGatewayIds.set(name, gatewayId);

    for (const listener of listeners) {
      for (const ref of asArray(asRecord(listener.tls).certificateRefs)) {
        const secretName = text(ref.name);
        const certId = certIdsBySecret.get(secretName);
        if (certId) addEdge(`cert:${secretName}->gateway:${name}`, certId, gatewayId, "reference", `TLS ${secretName}`);
      }
    }
  }

  // Egress policies (skip the controller-owned empty baseline node; it is
  // represented by the default-deny blocking edges below).
  const egressPolicies = items("egresspolicies").filter((policy) => policy.metadata.name !== "edge-default-deny-egress");
  const policyNodes = new Map<string, string>();
  const policyAllows = new Map<string, Array<{ policyId: string; pattern: string; ports: string[] }>>();
  const policyOriginCreated = new Set<string>();

  for (const policy of egressPolicies) {
    const name = policy.metadata.name;
    const spec = asRecord(policy.spec);
    const selector = asRecord(spec.endpointSelector);
    const matchLabels = asRecord(selector.matchLabels);
    const gatewayName = text(matchLabels["gateway.envoyproxy.io/owning-gateway-name"]);
    const egress = asArray(spec.egress);
    const fqdnRules = egress.flatMap((rule) => asArray(rule.toFQDNs).map((fqdn) => ({ matchName: text(fqdn.matchName), ports: parsePorts(rule) }))).filter((rule) => rule.matchName);
    const dnsRules = egress.filter((rule) => asArray(rule.toEndpoints).length > 0);
    const policyId = addNode(`egress:${name}`, {
      label: name,
      kind: "egress",
      subtitle: gatewayName ? `CiliumNetworkPolicy · gateway ${gatewayName}` : "CiliumNetworkPolicy · egress allow",
      tags: fqdnRules.map((rule) => rule.matchName),
      details: [
        { label: "Endpoint selector", value: toYamlInline(selector) },
        { label: "Allowed FQDNs", value: fqdnRules.map((rule) => rule.matchName).join(", ") || "none (DNS-only or empty)" },
        { label: "Ports", value: [...new Set(fqdnRules.flatMap((rule) => rule.ports))].join(", ") || "—" },
        { label: "Cluster DNS allow rule", value: dnsRules.length ? "present" : "not present" },
      ],
    });
    policyNodes.set(name, policyId);
    const gatewayId = dedicatedGatewayIds.get(gatewayName);
    if (gatewayId && gatewayName) {
      addEdge(`gateway:${gatewayName}->egress:${name}`, gatewayId, policyId, "reference", "selects proxy");
    }
    for (const rule of fqdnRules) {
      const list = policyAllows.get(gatewayName) ?? [];
      list.push({ policyId, pattern: rule.matchName, ports: rule.ports.length ? rule.ports : [] });
      policyAllows.set(gatewayName, list);
    }
  }

  // HTTPRoutes and flow paths from hostname -> listener -> route -> backend -> origin.
  const gatewayOrigins = new Map<string, Set<string>>();
  for (const route of items("httproutes")) {
    const name = route.metadata.name;
    const spec = asRecord(route.spec);
    const parentRefs = asArray(spec.parentRefs);
    const hostnames = asArray(spec.hostnames).map((item) => text(item)).filter(Boolean);
    const rules = asArray(spec.rules);
    const routeId = addNode(`route:${name}`, {
      label: name,
      kind: "route",
      subtitle: `HTTPRoute · ${hostnames.join(", ") || "no hostnames"}`,
      status: statusOf(route),
      tags: hostnames,
      details: [
        { label: "Hostnames", value: hostnames.join(", ") || "—" },
        { label: "Parents", value: parentRefs.map((parent) => `${text(parent.kind, "Gateway")} ${text(parent.name, "?")}#${text(parent.sectionName, "?")}`).join(", ") || "—" },
        { label: "Rules", value: `${rules.length} rule(s)` },
      ],
    });

    const backingGateways = new Set<string>();
    const seenHostEdges = new Set<string>();
    for (const parent of parentRefs) {
      const kind = text(parent.kind, "Gateway");
      const parentName = text(parent.name);
      const sectionName = text(parent.sectionName);
      let listenerId: string | undefined;
      let listenerHostnames: string[] = [];
      if (kind === "ListenerSet") {
        listenerId = listenerIds.get(parentName);
        const listenerSet = items("listenersets").find((item) => item.metadata.name === parentName);
        listenerHostnames = asArray(asRecord(listenerSet?.spec).listeners)
          .filter((listener) => !sectionName || text(listener.name) === sectionName)
          .map((listener) => text(listener.hostname))
          .filter(Boolean);
      } else {
        listenerId = dedicatedGatewayIds.get(parentName) ?? sharedGatewayIds.get(`${namespace}/${parentName}`);
        const gateway = items("gateways").find((item) => item.metadata.name === parentName);
        listenerHostnames = asArray(asRecord(gateway?.spec).listeners)
          .filter((listener) => !sectionName || text(listener.name) === sectionName)
          .map((listener) => text(listener.hostname))
          .filter(Boolean);
        if (dedicatedGatewayIds.has(parentName)) backingGateways.add(parentName);
      }
      if (!listenerId) continue;
      addEdge(`route:${name}->listener:${parentName}`, listenerId, routeId, "flow", sectionName ? `section ${sectionName}` : "parent");

      const effectiveHosts = hostnames.length ? hostnames : listenerHostnames;
      for (const host of effectiveHosts) {
        const hostId = addNode(`hostname:${host}`, {
          label: host,
          kind: "hostname",
          subtitle: "Client HTTPS request · :443",
          tags: ["SNI"],
          details: [
            { label: "Hostname", value: host },
            { label: "Ingress", value: `HTTPS :443 via ${kind} ${parentName}${sectionName ? `/${sectionName}` : ""}` },
            { label: "Route", value: name },
          ],
        });
        const hostEdgeId = `host:${host}->listener:${parentName}:${sectionName}`;
        if (!seenHostEdges.has(hostEdgeId)) {
          seenHostEdges.add(hostEdgeId);
          addEdge(hostEdgeId, hostId, listenerId, "flow", `SNI ${host}`);
        }
      }

      for (const rule of rules) {
        for (const backendRef of asArray(rule.backendRefs)) {
          const backendName = text(backendRef.name);
          if (!backendName) continue;
          const backendId = backendIds.get(backendName) ?? addNode(`backend:${backendName}`, {
            label: backendName,
            kind: "backend",
            subtitle: "Missing Backend reference",
            status: { label: "Missing", tone: "error", title: "HTTPRoute references a Backend that does not exist in this Namespace" },
            tags: ["Missing"],
            details: [{ label: "Referenced by", value: `HTTPRoute ${name}` }],
          });
          backendIds.set(backendName, backendId);
          const weight = text(backendRef.weight, "100");
          addEdge(`route:${name}->backend:${backendName}`, routeId, backendId, "flow", `weight ${weight}`);
          const backend = items("backends").find((item) => item.metadata.name === backendName);
          const fqdn = asRecord(asRecord(asArray(asRecord(backend?.spec).endpoints)[0]).fqdn);
          const host = text(fqdn.hostname);
          const port = text(fqdn.port, "443");
          if (host && backingGateways.size) {
            const originId = originIdByHostname.get(host) ?? ensureOrigin(host, port, "External HTTPS origin");
            for (const gatewayName of backingGateways) {
              const set = gatewayOrigins.get(gatewayName) ?? new Set<string>();
              set.add(originId);
              gatewayOrigins.set(gatewayName, set);
            }
          }
        }
      }
    }
  }

  // Egress allow/blocked paths.
  for (const [gatewayName, gatewayId] of dedicatedGatewayIds.entries()) {
    const allows = policyAllows.get(gatewayName) ?? [];
    const allowedOrigins = new Set<string>();
    for (const allow of allows) {
      let matched = false;
      for (const [hostname, originId] of originIdByHostname.entries()) {
        if (!matchFQDN(allow.pattern, hostname)) continue;
        matched = true;
        allowedOrigins.add(originId);
        addEdge(`egress:${allow.policyId}->origin:${hostname}`, allow.policyId, originId, "flow", `allow :${allow.ports.join(",") || "any"}`);
      }
      if (!matched) {
        const externalOrigin = ensureOrigin(allow.pattern, allow.ports[0]?.split("/")[0] ?? "443", "Allowed egress FQDN");
        const key = `${allow.policyId}->${externalOrigin}`;
        if (!policyOriginCreated.has(key)) {
          policyOriginCreated.add(key);
          addEdge(`egress:${allow.policyId}->origin:${allow.pattern}`, allow.policyId, externalOrigin, "flow", `allow :${allow.ports.join(",") || "any"}`);
        }
      }
    }
    const origins = gatewayOrigins.get(gatewayName) ?? new Set<string>();
    for (const originId of origins) {
      if (allowedOrigins.has(originId)) continue;
      addEdge(`gateway:${gatewayName}->origin:${originId}:blocked`, gatewayId, originId, "flow", "blocked · default-deny egress", true);
    }
  }

  // Egress allow rules that do not select a dedicated Gateway in this Namespace
  // (for example a policy for a shared Gateway name) still show their FQDN paths.
  for (const [gatewayName, allows] of policyAllows.entries()) {
    if (dedicatedGatewayIds.has(gatewayName)) continue;
    for (const allow of allows) {
      let matched = false;
      for (const [hostname, originId] of originIdByHostname.entries()) {
        if (matchFQDN(allow.pattern, hostname)) {
          matched = true;
          addEdge(`egress:${allow.policyId}->origin:${hostname}`, allow.policyId, originId, "flow", `allow :${allow.ports.join(",") || "any"}`);
        }
      }
      if (!matched) {
        const originId = ensureOrigin(allow.pattern, allow.ports[0]?.split("/")[0] ?? "443", "Allowed egress FQDN");
        addEdge(`egress:${allow.policyId}->origin:${allow.pattern}`, allow.policyId, originId, "flow", `allow :${allow.ports.join(",") || "any"}`);
      }
    }
  }

  // If there are no routes/listeners but there are Backends, origins still link
  // from their Backend nodes; if there are unused certificates/issuers they are
  // linked to each other. All nodes are retained for discovery.

  return { nodes: [...nodes.values()], edges };
}

export function buildNamespaceTopology(namespace: string, overview: OverviewResponse): TopologyGraphData {
  const raw = buildNamespaceRaw(namespace, overview, "");
  return finalizeTopology(raw.nodes, raw.edges);
}

function tenantDetails(tenantName: string, tenantObject: KubeObject | null, namespaces: TenantNamespaceOverview[]): {
  subtitle: string;
  tags: string[];
  details: Array<{ label: string; value: string }>;
} {
  const annotations = tenantObject?.metadata?.annotations ?? {};
  const firstNs = namespaces.find((entry) => entry.overview?.namespace)?.overview?.namespace;
  const nsAnnotations = firstNs?.metadata?.annotations ?? {};
  const nsLabels = firstNs?.metadata?.labels ?? {};
  const entitlements = annotations["edge.example.com/entitlements"] ?? metadataAnnotation(firstNs, "edge.example.com/entitlements");
  const zones = annotations["edge.example.com/zones"] ?? nsAnnotations["edge.example.com/zones"] ?? "";
  const classes = annotations["edge.example.com/classes"] ?? nsAnnotations["edge.example.com/classes"] ?? "";
  const region = tenantObject?.metadata?.labels?.["edge.example.com/region"] ?? nsLabels["edge.example.com/region"] ?? "—";
  const owners = asArray(asRecord(tenantObject?.spec).owners).map((owner) => `${text(owner.name)}→${asArray(owner.clusterRoles).map((role) => text(role)).join(",") || "—"}`);
  return {
    subtitle: `Capsule Tenant · region ${region}`,
    tags: entitlements ? entitlements.split(",").map((item) => item.trim()).filter(Boolean) : Object.keys(nsLabels).filter((key) => key.startsWith("edge.example.com/shared-") || key.startsWith("edge.example.com/dedicated-")).map((key) => key.replace("edge.example.com/", "")),
    details: [
      { label: "Region", value: region },
      { label: "Entitlements", value: entitlements || "—" },
      { label: "Zones", value: zones || "—" },
      { label: "Classes", value: classes || "—" },
      { label: "Owners", value: owners.join(" | ") || "—" },
    ],
  };
}

export function buildTenantTopology(
  tenantName: string,
  tenantObject: KubeObject | null,
  namespaces: TenantNamespaceOverview[],
): TopologyGraphData {
  const rawNodes: RawNode[] = [];
  const rawEdges: RawEdge[] = [];
  const tenantId = "tenant";
  const info = tenantDetails(tenantName, tenantObject, namespaces);
  rawNodes.push({
    id: tenantId,
    data: {
      label: tenantName,
      kind: "tenant",
      subtitle: info.subtitle,
      tags: info.tags,
      details: info.details,
    },
  });
  for (const entry of namespaces) {
    if (!entry.overview) continue;
    const namespace = entry.overview.namespace;
    const nsId = `namespace:${entry.name}`;
    const ready = metadataAnnotation(namespace, "edge.example.com/metadata-ready") === "true";
    rawNodes.push({
      id: nsId,
      data: {
        label: entry.name,
        kind: "namespace",
        subtitle: `Tenant Namespace · ${metadataLabel(namespace, "edge.example.com/organization") || tenantName} · ${metadataAnnotation(namespace, "edge.example.com/region") || "—"}`,
        status: { label: ready ? "metadata-ready" : "not ready", tone: ready ? "ok" : "warn", title: metadataAnnotation(namespace, "edge.example.com/metadata-error") || undefined },
        tags: [metadataAnnotation(namespace, "edge.example.com/zones") || "no zones"],
        details: [
          { label: "Tenant", value: metadataLabel(namespace, "capsule.clastix.io/tenant") || tenantName },
          { label: "Organization", value: metadataLabel(namespace, "edge.example.com/organization") || "—" },
          { label: "Zones", value: metadataAnnotation(namespace, "edge.example.com/zones") || "—" },
          { label: "Entitlements", value: metadataAnnotation(namespace, "edge.example.com/entitlements") || "—" },
        ],
        namespace: entry.name,
      },
    });
    rawEdges.push({ id: `${tenantId}->${nsId}`, source: tenantId, target: nsId, group: "reference", label: "Tenant Namespace" });

    const sub = buildNamespaceRaw(entry.name, entry.overview, `${entry.name}::`);
    rawNodes.push(...sub.nodes);
    rawEdges.push(...sub.edges);
    const incoming = new Set(sub.edges.map((edge) => edge.target));
    let roots = sub.nodes.filter((node) => !incoming.has(node.id));
    if (roots.length === 0) roots = sub.nodes;
    for (const root of roots) {
      rawEdges.push({ id: `${nsId}->${root.id}`, source: nsId, target: root.id, group: "reference" });
    }
  }
  return finalizeTopology(rawNodes, rawEdges);
}

function resourceEntitlement(item: KubeObject, fallbackPrefix: string): string {
  const labels = item.metadata.labels ?? {};
  const exposure = labels["edge.example.com/exposure"] ?? "";
  if (!exposure) return "";
  return labels["edge.example.com/entitlement"] || `${fallbackPrefix}-${exposure}`;
}

export function buildPlatformTopology(overview: AdminOverviewResponse): TopologyGraphData {
  const rawNodes: RawNode[] = [];
  const rawEdges: RawEdge[] = [];
  const gatewayClasses = overview.gatewayClasses ?? [];
  const addNode = (id: string, data: TopologyNodeData) => {
    rawNodes.push({ id, data });
  };
  const addEdge = (id: string, source: string, target: string, group: TopologyEdgeGroup, label?: string, blocked = false) => {
    rawEdges.push({ id, source, target, group, label, blocked });
  };

  // Shared Gateways and their admin-managed egress policies.
  const sharedGatewayIds = new Map<string, string>();
  for (const gateway of overview.sharedGateways) {
    const name = gateway.metadata.name;
    const ns = gateway.metadata.namespace ?? "";
    const key = `${ns}/${name}`;
    const id = `sharedgateway:${key}`;
    sharedGatewayIds.set(key, id);
    const spec = asRecord(gateway.spec);
    const addresses = asArray(asRecord(gateway.status).addresses).map((address) => text(address.value)).join(", ") || "not assigned";
    addNode(id, {
      label: name,
      kind: "sharedgateway",
      subtitle: `${ns} · shared Gateway`,
      status: statusOf(gateway),
      tags: [text(spec.gatewayClassName, "GatewayClass")],
      details: [
        { label: "Namespace", value: ns },
        { label: "Class", value: text(spec.gatewayClassName, "—") },
        { label: "Addresses", value: addresses },
        { label: "Egress", value: "Administrator-managed shared-pool Cilium policy" },
      ],
      namespace: ns,
    });
  }

  // Administrator-owned platform GatewayClasses (labels are the entitlement authority).
  const classIds = new Map<string, string>();
  for (const cls of gatewayClasses) {
    const labels = cls.metadata.labels ?? {};
    const exposure = labels["edge.example.com/exposure"] ?? "";
    if (!exposure) continue;
    const entitlement = resourceEntitlement(cls, "dedicated");
    const name = cls.metadata.name;
    const id = `class:${name}`;
    classIds.set(name, id);
    addNode(id, {
      label: name,
      kind: "class",
      subtitle: `GatewayClass · ${exposure}`,
      tags: [`entitlement ${entitlement}`],
      details: [
        { label: "Exposure", value: exposure },
        { label: "Entitlement", value: entitlement },
        { label: "Controller", value: text(asRecord(cls.spec).controllerName, "—") },
      ],
    });
  }

  // Tenants.
  const tenantIds = new Map<string, string>();
  for (const tenant of overview.tenants) {
    const name = tenant.metadata.name;
    const id = `tenant:${name}`;
    tenantIds.set(name, id);
    const annotations = tenant.metadata.annotations ?? {};
    const entitlements = (annotations["edge.example.com/entitlements"] ?? "").split(",").map((item) => item.trim()).filter(Boolean);
    addNode(id, {
      label: name,
      kind: "tenant",
      subtitle: `Capsule Tenant · region ${tenant.metadata.labels?.["edge.example.com/region"] ?? "—"}`,
      tags: entitlements,
      details: [
        { label: "Entitlements", value: entitlements.join(", ") || "—" },
        { label: "Zones", value: annotations["edge.example.com/zones"] ?? "—" },
        { label: "Classes", value: annotations["edge.example.com/classes"] ?? "—" },
        { label: "Owners", value: asArray(asRecord(tenant.spec).owners).map((owner) => text(owner.name)).join(" | ") || "—" },
      ],
    });
    for (const gateway of overview.sharedGateways) {
      const key = `${gateway.metadata.namespace ?? ""}/${gateway.metadata.name}`;
      const gatewayId = sharedGatewayIds.get(key);
      const entitlement = resourceEntitlement(gateway, "shared");
      if (gatewayId && entitlement && entitlements.includes(entitlement)) {
        addEdge(`${id}->sharedgateway:${key}`, id, gatewayId, "reference", "entitled");
      }
    }
    for (const cls of gatewayClasses) {
      const name = cls.metadata.name;
      const classId = classIds.get(name);
      const entitlement = resourceEntitlement(cls, "dedicated");
      if (classId && entitlement && entitlements.includes(entitlement)) {
        addEdge(`${id}->class:${name}`, id, classId, "reference", "entitled");
      }
    }
  }

  // Tenant Namespaces.
  for (const namespace of overview.namespaces) {
    const name = namespace.metadata.name;
    const tenantName = metadataLabel(namespace, "capsule.clastix.io/tenant");
    const tenantId = tenantIds.get(tenantName);
    const id = `namespace:${name}`;
    const ready = metadataAnnotation(namespace, "edge.example.com/metadata-ready") === "true";
    addNode(id, {
      label: name,
      kind: "namespace",
      subtitle: `Tenant Namespace · ${metadataLabel(namespace, "edge.example.com/organization") || tenantName || "—"}`,
      status: { label: ready ? "metadata-ready" : "not ready", tone: ready ? "ok" : "warn", title: metadataAnnotation(namespace, "edge.example.com/metadata-error") || undefined },
      tags: [metadataAnnotation(namespace, "edge.example.com/zones") || "no zones"],
      details: [
        { label: "Tenant", value: tenantName || "—" },
        { label: "Organization", value: metadataLabel(namespace, "edge.example.com/organization") || "—" },
        { label: "Region", value: metadataAnnotation(namespace, "edge.example.com/region") || "—" },
        { label: "Entitlements", value: metadataAnnotation(namespace, "edge.example.com/entitlements") || "—" },
      ],
      namespace: name,
    });
    if (tenantId) addEdge(`${tenantId}->${id}`, tenantId, id, "reference", "Namespace");
  }

  // Origin CA sources linked to their Tenant.
  for (const ca of overview.originCAs) {
    const name = ca.metadata.name;
    const tenantName = metadataLabel(ca, "edge.example.com/origin-ca-tenant");
    const id = `originca:${name}`;
    addNode(id, {
      label: name,
      kind: "originca",
      subtitle: `${ca.metadata.namespace ?? "edge-platform-system"} · origin CA trust`,
      tags: [tenantName || "unassigned"],
      details: [
        { label: "Tenant", value: tenantName || "—" },
        { label: "Source namespace", value: ca.metadata.namespace ?? "edge-platform-system" },
        { label: "Data key", value: "ca.crt" },
      ],
      namespace: ca.metadata.namespace,
    });
    const tenantId = tenantIds.get(tenantName);
    if (tenantId) addEdge(`${tenantId}->${id}`, tenantId, id, "reference", "origin CA trust");
  }

  // Shared-pool egress policies linked to their selected shared Gateway and allowed FQDNs.
  for (const policyItem of overview.egressPolicies) {
    const name = policyItem.metadata.name;
    const ns = policyItem.metadata.namespace ?? "";
    const id = `egress:${ns}/${name}`;
    const spec = asRecord(policyItem.spec);
    const selector = asRecord(spec.endpointSelector);
    const gatewayName = text(asRecord(selector.matchLabels)["gateway.envoyproxy.io/owning-gateway-name"]);
    const egress = asArray(spec.egress);
    const fqdnRules = egress.flatMap((rule) => asArray(rule.toFQDNs).map((fqdn) => ({ matchName: text(fqdn.matchName), ports: parsePorts(rule) }))).filter((rule) => rule.matchName);
    addNode(id, {
      label: name,
      kind: "egress",
      subtitle: `${ns} · shared-pool CiliumNetworkPolicy`,
      tags: [gatewayName ? `gateway ${gatewayName}` : "egress"],
      details: [
        { label: "Namespace", value: ns },
        { label: "Endpoint selector", value: toYamlInline(selector) },
        { label: "Allowed FQDNs", value: fqdnRules.map((rule) => rule.matchName).join(", ") || "—" },
      ],
      namespace: ns,
    });
    const gatewayId = sharedGatewayIds.get(`${ns}/${gatewayName}`);
    if (gatewayId) addEdge(`${gatewayId}->${id}`, gatewayId, id, "reference", "egress policy");
    for (const rule of fqdnRules) {
      const originId = `origin:${rule.matchName}`;
      addNode(originId, {
        label: rule.matchName,
        kind: "origin",
        subtitle: `Allowed egress FQDN${rule.ports.length ? ` · :${rule.ports.join(",")}` : ""}`,
        tags: ["Shared pool"],
        details: [
          { label: "Pattern", value: rule.matchName },
          { label: "Ports", value: rule.ports.join(", ") || "any" },
          { label: "Policy", value: name },
        ],
      });
      addEdge(`${id}->${originId}`, id, originId, "flow", `allow ${rule.ports.join(",") || "any"}`);
    }
  }

  return finalizeTopology(rawNodes, rawEdges);
}
