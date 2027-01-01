"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, FileCode2, Plus, Trash2 } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  cleanForApply,
  dnsNamesFromText,
  errorMessage,
  RESOURCE_TABS,
  resourceTemplates,
  type JsonObject,
  type KubeObject,
  type ResourceKey,
} from "@/lib/portal";
import { parseKubeYaml, toYaml } from "@/lib/yaml";

export type DialogMode = "create" | "edit" | "apply";

export interface ResourceDialogState {
  open: boolean;
  mode: DialogMode;
  resourceKey: ResourceKey;
  item?: KubeObject | null;
}

interface Option {
  value: string;
  label: string;
}

function SelectInput({
  value,
  onValueChange,
  options,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: Option[];
}) {
  return (
    <Select items={options} value={value} onValueChange={(next) => onValueChange(String(next ?? ""))}>
      <SelectTrigger className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="flex flex-wrap items-baseline gap-1.5 text-sm font-medium leading-none">
        <span>{label}</span>
        {hint ? <span className="text-xs font-normal text-muted-foreground">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

function defaultFields(key: ResourceKey, namespace: string): Record<string, string> {
  switch (key) {
    case "backends":
      return { name: "portal-origin", host: "portal.origin.example.net", port: "443", trust: "System", ca: "staff-origin-ca" };
    case "issuers":
      return {
        name: "portal-issuer",
        type: "selfSigned",
        acmeServer: "https://acme-v02.api.letsencrypt.org/directory",
        acmeEmail: "team@example.com",
        caSecret: "ca-key-pair",
      };
    case "certificates":
      return { name: "portal-tls", issuer: "portal-issuer", secret: `${namespace}-portal-tls`, dns: "portal.example.com" };
    case "listenersets":
      return { name: "portal", parent: "shared-public", host: "portal.example.com", secret: `${namespace}-portal-tls` };
    case "gateways":
      return { name: "web", gatewayClass: "edge-public", listener: "web", host: "dedicated.example.com", secret: "web-tls" };
    case "httproutes":
      return {
        name: "main",
        parentKind: "ListenerSet",
        parentName: "portal",
        sectionName: `${namespace}-portal`,
        host: "portal.example.com",
        timeout: "15",
      };
    case "egresspolicies":
      return { name: "web-egress", gateway: "web", port: "443", fqdns: "dedicated.origin.example.net" };
  }
}

function buildCreateObject(
  key: ResourceKey,
  namespace: string,
  fields: Record<string, string>,
  backends: Array<{ name: string; weight: string }>,
  allowDns: boolean,
): KubeObject {
  const name = (fields.name ?? "").trim();
  if (!name) throw new Error("Resource name is required");
  const metadata = { name, namespace };
  switch (key) {
    case "backends": {
      const host = (fields.host ?? "").trim();
      const port = Number(fields.port || 0);
      if (!host || !port) throw new Error("Origin FQDN and port are required");
      const tls: JsonObject =
        fields.trust === "System"
          ? { sni: host, wellKnownCACertificates: "System" }
          : { sni: host, caCertificateRefs: [{ group: "", kind: "ConfigMap", name: (fields.ca ?? "").trim() }] };
      return {
        apiVersion: "gateway.envoyproxy.io/v1alpha1",
        kind: "Backend",
        metadata,
        spec: { endpoints: [{ fqdn: { hostname: host, port } }], tls },
      };
    }
    case "issuers": {
      let spec: JsonObject = { selfSigned: {} };
      if (fields.type === "acme") {
        spec = {
          acme: {
            server: (fields.acmeServer ?? "").trim(),
            email: (fields.acmeEmail ?? "").trim(),
            privateKeySecretRef: { name: `${name}-account-key` },
            solvers: [{ http01: { ingress: {} } }],
          },
        };
      } else if (fields.type === "ca") {
        spec = { ca: { secretName: (fields.caSecret ?? "").trim() } };
      }
      return { apiVersion: "cert-manager.io/v1", kind: "Issuer", metadata, spec };
    }
    case "certificates": {
      const issuer = (fields.issuer ?? "").trim();
      const secret = (fields.secret ?? "").trim();
      const dnsNames = dnsNamesFromText(fields.dns ?? "");
      if (!issuer || !secret || !dnsNames.length) throw new Error("Issuer, Secret name and at least one DNS name are required");
      return {
        apiVersion: "cert-manager.io/v1",
        kind: "Certificate",
        metadata,
        spec: {
          secretName: secret,
          dnsNames,
          issuerRef: { group: "cert-manager.io", kind: "Issuer", name: issuer },
          privateKey: { algorithm: "ECDSA", size: 256, rotationPolicy: "Always" },
          usages: ["server auth", "digital signature", "key encipherment"],
        },
      };
    }
    case "listenersets": {
      const host = (fields.host ?? "").trim();
      const secret = (fields.secret ?? "").trim();
      const parent = fields.parent === "shared-private" ? "shared-private" : "shared-public";
      const parentNamespace = parent === "shared-private" ? "edge-private-system" : "edge-public-system";
      if (!host || !secret) throw new Error("Listener hostname and TLS Secret name are required");
      return {
        apiVersion: "gateway.networking.k8s.io/v1",
        kind: "ListenerSet",
        metadata,
        spec: {
          parentRef: { name: parent, namespace: parentNamespace },
          listeners: [
            {
              name: `${namespace}-${name}`,
              hostname: host,
              port: 443,
              protocol: "HTTPS",
              tls: { mode: "Terminate", certificateRefs: [{ kind: "Secret", name: secret }] },
              allowedRoutes: { namespaces: { from: "Same" }, kinds: [{ kind: "HTTPRoute" }] },
            },
          ],
        },
      };
    }
    case "gateways": {
      const host = (fields.host ?? "").trim();
      const secret = (fields.secret ?? "").trim();
      const listener = (fields.listener ?? "").trim() || name;
      if (!host || !secret) throw new Error("Listener hostname and TLS Secret name are required");
      return {
        apiVersion: "gateway.networking.k8s.io/v1",
        kind: "Gateway",
        metadata,
        spec: {
          gatewayClassName: fields.gatewayClass || "edge-public",
          listeners: [
            {
              name: listener,
              hostname: host,
              port: 443,
              protocol: "HTTPS",
              tls: { mode: "Terminate", certificateRefs: [{ kind: "Secret", name: secret }] },
              allowedRoutes: { namespaces: { from: "Same" }, kinds: [{ kind: "HTTPRoute" }] },
            },
          ],
        },
      };
    }
    case "httproutes": {
      const host = (fields.host ?? "").trim();
      const parentName = (fields.parentName ?? "").trim();
      const sectionName = (fields.sectionName ?? "").trim();
      if (!host || !parentName || !sectionName) throw new Error("Parent name, section name and hostname are required");
      const refs = backends
        .map((item) => ({ name: item.name.trim(), weight: Number(item.weight || 1) }))
        .filter((item) => item.name);
      if (!refs.length) throw new Error("At least one Backend target is required");
      if (refs.length > 4) throw new Error("At most four Backend targets are allowed");
      if (refs.some((item) => !Number.isFinite(item.weight) || item.weight <= 0)) throw new Error("Weights must be positive");
      const timeout = Number(fields.timeout || 0);
      if (timeout !== 0 && (timeout < 1 || timeout > 60)) throw new Error("Request timeout must be between 1 and 60 seconds");
      const rule: JsonObject = {
        matches: [{ path: { type: "PathPrefix", value: "/" } }],
        backendRefs: refs.map((item) => ({ group: "gateway.envoyproxy.io", kind: "Backend", name: item.name, weight: item.weight })),
      };
      if (timeout > 0) rule.timeouts = { request: `${timeout}s` };
      const parentRef: JsonObject =
        fields.parentKind === "Gateway"
          ? { name: parentName, sectionName }
          : { group: "gateway.networking.k8s.io", kind: "ListenerSet", name: parentName, sectionName };
      return {
        apiVersion: "gateway.networking.k8s.io/v1",
        kind: "HTTPRoute",
        metadata,
        spec: { parentRefs: [parentRef], hostnames: [host], rules: [rule] },
      };
    }
    case "egresspolicies": {
      const gateway = (fields.gateway ?? "").trim();
      const fqdns = dnsNamesFromText(fields.fqdns ?? "");
      const port = Number(fields.port || 443);
      if (!gateway) throw new Error("Dedicated Gateway name is required");
      if (name === "edge-default-deny-egress") throw new Error("edge-default-deny-egress is controller-owned and must remain empty");
      if (!fqdns.length) throw new Error("Add at least one allowed origin FQDN");
      const egress: JsonObject[] = [];
      // The Envoy proxy fetches xDS configuration from envoy-gateway; without
      // this allow rule the dedicated Gateway cannot become ready.
      egress.push({
        toServices: [{ k8sService: { namespace: "envoy-gateway-system", serviceName: "envoy-gateway" } }],
        toPorts: [{ ports: [{ port: "18000", protocol: "TCP" }] }],
      });
      if (allowDns) {
        egress.push({
          toEndpoints: [{ matchLabels: { "k8s:io.kubernetes.pod.namespace": "kube-system", "k8s-app": "kube-dns" } }],
          toPorts: [{ ports: [{ port: "53", protocol: "UDP" }, { port: "53", protocol: "TCP" }] }],
        });
      }
      egress.push({
        toFQDNs: fqdns.map((matchName) => ({ matchName })),
        toPorts: [{ ports: [{ port: String(port), protocol: "TCP" }] }],
      });
      return {
        apiVersion: "cilium.io/v2",
        kind: "CiliumNetworkPolicy",
        metadata,
        spec: { endpointSelector: { matchLabels: { "gateway.envoyproxy.io/owning-gateway-name": gateway } }, egress },
      };
    }
  }
}

export function ResourceDialog({
  dialog,
  namespace,
  existingNames = [],
  onOpenChange,
  onApply,
}: {
  dialog: ResourceDialogState;
  namespace: string;
  existingNames?: string[];
  onOpenChange: (open: boolean) => void;
  onApply: (resourceKey: ResourceKey, name: string, object: KubeObject) => Promise<void>;
}) {
  const key = dialog.resourceKey;
  const tab = RESOURCE_TABS.find((item) => item.key === key);
  const [fields, setFields] = useState<Record<string, string>>(() => defaultFields(key, namespace));
  const [backends, setBackends] = useState<Array<{ name: string; weight: string }>>([{ name: "portal-origin", weight: "100" }]);
  const [allowDns, setAllowDns] = useState(true);
  const [yamlText, setYamlText] = useState(() => {
    if (dialog.mode === "edit" && dialog.item) {
      return toYaml(cleanForApply(dialog.item));
    }
    return toYaml(resourceTemplates(namespace)[key]);
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const setField = (field: string, value: string) => setFields((current) => ({ ...current, [field]: value }));
  const isYamlMode = dialog.mode !== "create";
  const isBackend = key === "backends" && fields.trust === "custom";
  const original = dialog.mode === "edit" ? (dialog.item ?? null) : null;
  const preview = useMemo(() => {
    try {
      return parseKubeYaml(yamlText);
    } catch {
      return null;
    }
  }, [yamlText]);
  const previewName = preview?.metadata?.name ?? "";
  const editNameChanged = Boolean(original && previewName && previewName !== original.metadata.name);
  const editNamespaceChanged = Boolean(
    original && typeof preview?.metadata?.namespace === "string" && preview.metadata.namespace && preview.metadata.namespace !== namespace,
  );
  const editBlocked = editNameChanged || editNamespaceChanged;
  const createName = dialog.mode === "create" ? (fields.name ?? "").trim() : "";
  const createNameConflict = Boolean(createName && existingNames.includes(createName));
  const applyReplacesExisting = dialog.mode === "apply" && Boolean(previewName) && existingNames.includes(previewName);
  const applyCreatesNew = dialog.mode === "apply" && Boolean(previewName) && !applyReplacesExisting;
  const title =
    dialog.mode === "edit"
      ? `Edit ${dialog.item?.metadata.name ?? ""}`
      : dialog.mode === "apply"
        ? `Apply YAML — ${tab?.title ?? key}`
        : `New ${tab?.singularTitle ?? key}`;

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      if (isYamlMode) {
        const parsed = parseKubeYaml(yamlText);
        if (!parsed.metadata?.name) throw new Error("metadata.name is required");
        if (original) {
          if (parsed.metadata.name !== original.metadata.name) {
            throw new Error(
              `metadata.name cannot be changed while editing existing ${tab?.singularTitle ?? "resource"} "${original.metadata.name}". Use New or Apply YAML to create a separate resource.`,
            );
          }
          if (typeof parsed.metadata.namespace === "string" && parsed.metadata.namespace && parsed.metadata.namespace !== namespace) {
            throw new Error(`metadata.namespace must remain ${namespace}`);
          }
        }
        await onApply(key, parsed.metadata.name, parsed);
      } else {
        const object = buildCreateObject(key, namespace, fields, backends, allowDns);
        await onApply(key, object.metadata.name, object);
      }
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={dialog.open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isYamlMode ? <FileCode2 className="size-4 text-primary" /> : <Plus className="size-4 text-primary" />}
            {title}
          </DialogTitle>
          <DialogDescription>
            {isYamlMode
              ? "Applied to Kubernetes server-side as your signed-in user (field manager edge-portal, force=false). Conflicts and admission errors are shown below."
              : tab?.description}
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <Alert variant="destructive">
            <AlertTitle>Request failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {editNameChanged ? (
          <Alert variant="destructive">
            <AlertTitle>metadata.name is fixed while editing</AlertTitle>
            <AlertDescription>
              You changed the name from <code className="font-mono">{original?.metadata.name}</code> to{" "}
              <code className="font-mono">{previewName}</code>. Editing applies only to the existing{" "}
              {tab?.singularTitle ?? "resource"}; applying would otherwise create a new resource and leave the original in place.
              Change metadata.name back, or use <strong>New</strong> / <strong>Apply YAML</strong> to create a separate resource.
            </AlertDescription>
          </Alert>
        ) : null}
        {editNamespaceChanged ? (
          <Alert variant="destructive">
            <AlertTitle>metadata.namespace cannot be changed</AlertTitle>
            <AlertDescription>
              This {tab?.singularTitle ?? "resource"} belongs to Namespace <code className="font-mono">{namespace}</code>.
              Change metadata.namespace back to <code className="font-mono">{namespace}</code> to continue.
            </AlertDescription>
          </Alert>
        ) : null}
        {applyReplacesExisting ? (
          <Alert>
            <AlertTriangle className="text-amber-600" />
            <AlertTitle>This will update an existing {tab?.singularTitle ?? "resource"}</AlertTitle>
            <AlertDescription>
              <code className="font-mono">{previewName}</code> already exists in this Namespace. Applying will update
              (server-side replace) that resource. Change metadata.name to create a different resource.
            </AlertDescription>
          </Alert>
        ) : null}
        {applyCreatesNew ? (
          <Alert>
            <AlertTriangle className="text-amber-600" />
            <AlertTitle>This will create a new {tab?.singularTitle ?? "resource"}</AlertTitle>
            <AlertDescription>
              <code className="font-mono">{previewName}</code> does not exist in this Namespace. Applying will create it as a
              new resource.
            </AlertDescription>
          </Alert>
        ) : null}
        {createNameConflict ? (
          <Alert variant="destructive">
            <AlertTitle>{tab?.singularTitle ?? "Resource"} already exists</AlertTitle>
            <AlertDescription>
              A {tab?.singularTitle ?? "resource"} named <code className="font-mono">{createName}</code> already exists in this
              Namespace. Creating with this name would replace it; choose a different name or edit the existing resource instead.
            </AlertDescription>
          </Alert>
        ) : null}

        {isYamlMode ? (
          <div className="grid gap-1.5">
            <Label htmlFor="resource-yaml">
              Resource YAML
              {original ? (
                <span className="ml-2 font-normal text-muted-foreground">
                  (editing <code className="font-mono">{original.metadata.name}</code>; metadata.name is fixed)
                </span>
              ) : null}
            </Label>
            <Textarea
              id="resource-yaml"
              value={yamlText}
              onChange={(event) => setYamlText(event.target.value)}
              spellCheck={false}
              className="min-h-[360px] font-mono text-xs leading-relaxed"
            />
          </div>
        ) : (
          <div className="grid gap-4">
            {key === "backends" ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Backend name" hint="lowercase DNS label">
                    <Input value={fields.name ?? ""} onChange={(e) => setField("name", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="Origin port">
                    <Input type="number" value={fields.port ?? ""} onChange={(e) => setField("port", e.target.value)} />
                  </Field>
                  <Field label="Origin FQDN">
                    <Input value={fields.host ?? ""} onChange={(e) => setField("host", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="TLS trust">
                    <SelectInput
                      value={fields.trust ?? "System"}
                      onValueChange={(value) => setField("trust", value)}
                      options={[
                        { value: "System", label: "System roots" },
                        { value: "custom", label: "Custom CA ConfigMap" },
                      ]}
                    />
                  </Field>
                </div>
                {isBackend ? (
                  <Field label="CA ConfigMap name" hint="must be labelled edge.example.com/origin-ca=true">
                    <Input value={fields.ca ?? ""} onChange={(e) => setField("ca", e.target.value)} spellCheck={false} />
                  </Field>
                ) : null}
                <p className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
                  Kyverno requires SNI equal to the origin hostname and never allows raw IPs, sockets or in-cluster Services.
                </p>
              </>
            ) : null}

            {key === "issuers" ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Issuer name">
                    <Input value={fields.name ?? ""} onChange={(e) => setField("name", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="Issuer type">
                    <SelectInput
                      value={fields.type ?? "selfSigned"}
                      onValueChange={(value) => setField("type", value)}
                      options={[
                        { value: "selfSigned", label: "Self-signed (example)" },
                        { value: "acme", label: "ACME" },
                        { value: "ca", label: "CA (Secret)" },
                      ]}
                    />
                  </Field>
                </div>
                {fields.type === "acme" ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="ACME directory URL">
                      <Input value={fields.acmeServer ?? ""} onChange={(e) => setField("acmeServer", e.target.value)} spellCheck={false} />
                    </Field>
                    <Field label="Contact email">
                      <Input type="email" value={fields.acmeEmail ?? ""} onChange={(e) => setField("acmeEmail", e.target.value)} />
                    </Field>
                    <p className="text-xs text-muted-foreground sm:col-span-2">
                      The form creates an HTTP-01 solver placeholder. Use “Edit YAML” or kubectl for DNS-01/webhook solvers and credentials.
                    </p>
                  </div>
                ) : null}
                {fields.type === "ca" ? (
                  <Field label="CA Secret name" hint="Secret in this Namespace">
                    <Input value={fields.caSecret ?? ""} onChange={(e) => setField("caSecret", e.target.value)} spellCheck={false} />
                  </Field>
                ) : null}
              </>
            ) : null}

            {key === "certificates" ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Certificate name">
                    <Input value={fields.name ?? ""} onChange={(e) => setField("name", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="Issuer name" hint="local namespaced Issuer">
                    <Input value={fields.issuer ?? ""} onChange={(e) => setField("issuer", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="TLS Secret name">
                    <Input value={fields.secret ?? ""} onChange={(e) => setField("secret", e.target.value)} spellCheck={false} />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="DNS names" hint="one per line">
                      <Textarea value={fields.dns ?? ""} onChange={(e) => setField("dns", e.target.value)} spellCheck={false} />
                    </Field>
                  </div>
                </div>
                <p className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
                  Certificates must use issuerRef.kind: Issuer (local). ClusterIssuers are denied by Kyverno.
                </p>
              </>
            ) : null}

            {key === "listenersets" ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="ListenerSet name">
                    <Input value={fields.name ?? ""} onChange={(e) => setField("name", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="Parent shared Gateway">
                    <SelectInput
                      value={fields.parent ?? "shared-public"}
                      onValueChange={(value) => setField("parent", value)}
                      options={[
                        { value: "shared-public", label: "shared-public (edge-public-system)" },
                        { value: "shared-private", label: "shared-private (edge-private-system)" },
                      ]}
                    />
                  </Field>
                  <Field label="Listener hostname">
                    <Input value={fields.host ?? ""} onChange={(e) => setField("host", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="TLS Secret name" hint="local Secret">
                    <Input value={fields.secret ?? ""} onChange={(e) => setField("secret", e.target.value)} spellCheck={false} />
                  </Field>
                </div>
                <p className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
                  Listener name will be <code className="font-mono">{`${namespace}-${fields.name || "<listenerset>"}`}</code>. Hostname must be inside your Tenant zones and not reserved.
                </p>
              </>
            ) : null}

            {key === "gateways" ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Gateway name">
                    <Input value={fields.name ?? ""} onChange={(e) => setField("name", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="GatewayClass">
                    <SelectInput
                      value={fields.gatewayClass ?? "edge-public"}
                      onValueChange={(value) => setField("gatewayClass", value)}
                      options={[
                        { value: "edge-public", label: "edge-public" },
                        { value: "edge-private", label: "edge-private" },
                      ]}
                    />
                  </Field>
                  <Field label="Listener name">
                    <Input value={fields.listener ?? ""} onChange={(e) => setField("listener", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="Listener hostname">
                    <Input value={fields.host ?? ""} onChange={(e) => setField("host", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="TLS Secret name">
                    <Input value={fields.secret ?? ""} onChange={(e) => setField("secret", e.target.value)} spellCheck={false} />
                  </Field>
                </div>
                <p className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
                  Dedicated Gateway egress starts empty (edge-default-deny-egress). Add a CiliumNetworkPolicy allow rule in the Egress tab, then point your DNS at the Gateway status addresses.
                </p>
              </>
            ) : null}

            {key === "httproutes" ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Route name">
                    <Input value={fields.name ?? ""} onChange={(e) => setField("name", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="Parent kind">
                    <SelectInput
                      value={fields.parentKind ?? "ListenerSet"}
                      onValueChange={(value) => setField("parentKind", value)}
                      options={[
                        { value: "ListenerSet", label: "ListenerSet (shared)" },
                        { value: "Gateway", label: "Gateway (dedicated)" },
                      ]}
                    />
                  </Field>
                  <Field label="Parent name">
                    <Input value={fields.parentName ?? ""} onChange={(e) => setField("parentName", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="Section name" hint="listener name">
                    <Input value={fields.sectionName ?? ""} onChange={(e) => setField("sectionName", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="Hostname">
                    <Input value={fields.host ?? ""} onChange={(e) => setField("host", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="Request timeout" hint="seconds, 1–60">
                    <Input type="number" value={fields.timeout ?? ""} onChange={(e) => setField("timeout", e.target.value)} />
                  </Field>
                </div>
                <div className="grid gap-2">
                  <Label>Backend targets (name + relative weight)</Label>
                  {backends.map((backend, index) => (
                    <div key={index} className="grid grid-cols-[1fr_100px_36px] gap-2">
                      <Input
                        placeholder="backend-name"
                        value={backend.name}
                        onChange={(event) =>
                          setBackends((current) => current.map((entry, i) => (i === index ? { ...entry, name: event.target.value } : entry)))
                        }
                        spellCheck={false}
                      />
                      <Input
                        type="number"
                        min={1}
                        value={backend.weight}
                        onChange={(event) =>
                          setBackends((current) => current.map((entry, i) => (i === index ? { ...entry, weight: event.target.value } : entry)))
                        }
                      />
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        onClick={() => setBackends((current) => current.filter((_, i) => i !== index))}
                        aria-label="Remove backend target"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-fit"
                    disabled={backends.length >= 4}
                    onClick={() => setBackends((current) => [...current, { name: "", weight: "100" }])}
                  >
                    <Plus className="size-3.5" />
                    Add target
                  </Button>
                </div>
              </>
            ) : null}

            {key === "egresspolicies" ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Policy name">
                    <Input value={fields.name ?? ""} onChange={(e) => setField("name", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="Dedicated Gateway name" hint="selects owning-gateway-name">
                    <Input value={fields.gateway ?? ""} onChange={(e) => setField("gateway", e.target.value)} spellCheck={false} />
                  </Field>
                  <Field label="Origin port">
                    <Input type="number" value={fields.port ?? ""} onChange={(e) => setField("port", e.target.value)} />
                  </Field>
                  <div className="flex items-center gap-2 self-end pb-1">
                    <Switch checked={allowDns} onCheckedChange={setAllowDns} />
                    <Label>Allow cluster DNS (kube-dns :53)</Label>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Allowed origin FQDNs" hint="one per line">
                      <Textarea value={fields.fqdns ?? ""} onChange={(e) => setField("fqdns", e.target.value)} spellCheck={false} />
                    </Field>
                  </div>
                </div>
                <p className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
                  The controller-owned default-deny baseline <code className="font-mono">edge-default-deny-egress</code> stays present as <code className="font-mono">egress: [{}]</code>. Multiple Cilium policies are additive. Shared Gateways use administrator-managed egress policy.
                </p>
              </>
            ) : null}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" type="button" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button type="button" onClick={submit} disabled={submitting || editBlocked || createNameConflict}>
            {submitting ? "Applying…" : dialog.mode === "create" ? "Create" : dialog.mode === "apply" ? "Apply YAML" : "Apply changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
