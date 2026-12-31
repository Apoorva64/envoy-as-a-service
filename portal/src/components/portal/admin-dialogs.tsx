"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, FileCode2, KeyRound, LockKeyhole, Plus, Trash2, Users } from "lucide-react";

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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  dnsNamesFromText,
  errorMessage,
  type JsonObject,
  type KubeObject,
} from "@/lib/portal";
import { parseKubeYaml } from "@/lib/yaml";

function SelectInput({
  value,
  onValueChange,
  options,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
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

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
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

export function AdminYamlDialog({
  title,
  description,
  initialValue,
  submitLabel,
  existingNames = [],
  originalName,
  resourceLabel = "resource",
  onOpenChange,
  onSubmit,
}: {
  title: string;
  description: string;
  initialValue: string;
  submitLabel: string;
  existingNames?: string[];
  originalName?: string;
  resourceLabel?: string;
  onOpenChange: (open: boolean) => void;
  onSubmit: (object: KubeObject) => Promise<void>;
}) {
  const [text, setText] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const preview = useMemo(() => {
    try {
      return parseKubeYaml(text);
    } catch {
      return null;
    }
  }, [text]);
  const previewName = preview?.metadata?.name ?? "";
  const editNameChanged = Boolean(originalName && previewName && previewName !== originalName);
  const applyReplacesExisting = !originalName && Boolean(previewName) && existingNames.includes(previewName);
  const applyCreatesNew = !originalName && Boolean(previewName) && !applyReplacesExisting;

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const parsed = parseKubeYaml(text);
      if (originalName && parsed.metadata.name !== originalName) {
        throw new Error(
          `metadata.name cannot be changed while editing existing ${resourceLabel} "${originalName}". Use Apply YAML to create a separate resource.`,
        );
      }
      await onSubmit(parsed);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCode2 className="size-4 text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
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
              You changed the name from <code className="font-mono">{originalName}</code> to{" "}
              <code className="font-mono">{previewName}</code>. Editing applies only to the existing {resourceLabel}; applying
              would otherwise create a new {resourceLabel} and leave the original in place. Change metadata.name back, or use
              Apply YAML to create a separate {resourceLabel}.
            </AlertDescription>
          </Alert>
        ) : null}
        {applyReplacesExisting ? (
          <Alert>
            <AlertTriangle className="text-amber-600" />
            <AlertTitle>This will update an existing {resourceLabel}</AlertTitle>
            <AlertDescription>
              <code className="font-mono">{previewName}</code> already exists. Applying will update it. Change metadata.name to
              create a different {resourceLabel}.
            </AlertDescription>
          </Alert>
        ) : null}
        {applyCreatesNew ? (
          <Alert>
            <AlertTriangle className="text-amber-600" />
            <AlertTitle>This will create a new {resourceLabel}</AlertTitle>
            <AlertDescription>
              <code className="font-mono">{previewName}</code> does not exist. Applying will create it as a new {resourceLabel}.
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="grid gap-1.5">
          <Label htmlFor="admin-resource-yaml">
            Resource YAML
            {originalName ? (
              <span className="ml-2 font-normal text-muted-foreground">
                (editing <code className="font-mono">{originalName}</code>; metadata.name is fixed)
              </span>
            ) : null}
          </Label>
          <Textarea
            id="admin-resource-yaml"
            value={text}
            onChange={(event) => setText(event.target.value)}
            spellCheck={false}
            className="min-h-[380px] font-mono text-xs leading-relaxed"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" type="button" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={submitting || editNameChanged}>
            {submitting ? "Applying…" : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AdminTenantDialog({
  entitlementOptions,
  classNames,
  existingNames = [],
  onOpenChange,
  onApply,
}: {
  entitlementOptions: Array<{ key: string; label: string }>;
  classNames: string[];
  existingNames?: string[];
  onOpenChange: (open: boolean) => void;
  onApply: (object: KubeObject) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [quota, setQuota] = useState("20");
  const [region, setRegion] = useState("paris");
  const [owners, setOwners] = useState<Array<{ group: string; role: string }>>([
    { group: "oidc:team-portal-editors", role: "edge-editor" },
  ]);
  const [viewerGroups, setViewerGroups] = useState("oidc:team-portal-viewers");
  const [zones, setZones] = useState("example.com");
  const [entitlements, setEntitlements] = useState<string[]>(entitlementOptions.map((option) => option.key));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const toggleEntitlement = (key: string, checked: boolean) => {
    setEntitlements((current) => (checked ? [...new Set([...current, key])] : current.filter((item) => item !== key)));
  };

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const tenantName = name.trim();
      if (!/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(tenantName)) {
        throw new Error("Tenant name must be a lowercase DNS label.");
      }
      const quotaValue = Number(quota);
      if (!Number.isInteger(quotaValue) || quotaValue < 1) throw new Error("Namespace quota must be a positive integer.");
      const ownerEntries = owners
        .map((owner) => ({ group: owner.group.trim(), role: owner.role }))
        .filter((owner) => owner.group);
      if (!ownerEntries.length) throw new Error("At least one owner group is required.");
      const zoneList = dnsNamesFromText(zones);
      if (!zoneList.length) throw new Error("At least one allowed DNS zone is required.");
      if (!entitlements.length) throw new Error("Enable at least one entitlement.");
      const classes = classNames.filter(Boolean);
      const viewers = dnsNamesFromText(viewerGroups);
      const features = [...new Set([...entitlements, "weighted-backends", "request-timeouts"])];
      const annotations: Record<string, string> = {
        "edge.example.com/entitlements": entitlements.join(","),
        "edge.example.com/classes": (classes.length ? classes : ["edge-public", "edge-private"]).join(","),
        "edge.example.com/zones": zoneList.join(","),
        "edge.example.com/features": features.join(","),
      };
      const spec: JsonObject = {
        namespaceOptions: { quota: quotaValue },
        permissions: { allowOwnerPromotion: false },
        owners: ownerEntries.map((owner) => ({ kind: "Group", name: owner.group, clusterRoles: [owner.role] })),
      };
      if (viewers.length) {
        spec.additionalRoleBindings = viewers.map((group) => ({
          clusterRoleName: "edge-viewer",
          subjects: [{ kind: "Group", name: group, apiGroup: "rbac.authorization.k8s.io" }],
        }));
      }
      const object: KubeObject = {
        apiVersion: "capsule.clastix.io/v1beta2",
        kind: "Tenant",
        metadata: {
          name: tenantName,
          labels: {
            "app.kubernetes.io/part-of": "edge-platform",
            "edge.example.com/region": region.trim() || "paris",
          },
          annotations,
        },
        spec,
      };
      await onApply(object);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const duplicateTenant = Boolean(name.trim() && existingNames.includes(name.trim()));

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="size-4 text-primary" />
            New Tenant
          </DialogTitle>
          <DialogDescription>
            Creates an administrator-owned Capsule Tenant. Team owners create Namespaces through Capsule; the Namespace
            initializer derives protected metadata and baseline resources from these annotations.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <Alert variant="destructive">
            <AlertTitle>Tenant not applied</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {duplicateTenant ? (
          <Alert variant="destructive">
            <AlertTitle>Tenant already exists</AlertTitle>
            <AlertDescription>
              A Tenant named <code className="font-mono">{name.trim()}</code> already exists. Creating with this name would
              replace it; choose a different name or edit the existing Tenant.
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Tenant name" hint="organization identity">
              <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="finance" spellCheck={false} />
            </Field>
            <Field label="Namespace quota">
              <Input type="number" min={1} value={quota} onChange={(event) => setQuota(event.target.value)} />
            </Field>
            <Field label="Region">
              <Input value={region} onChange={(event) => setRegion(event.target.value)} spellCheck={false} />
            </Field>
          </div>

          <div className="grid gap-2">
            <Label>Owner groups</Label>
            {owners.map((owner, index) => (
              <div key={index} className="grid grid-cols-[1fr_200px_36px] gap-2">
                <Input
                  value={owner.group}
                  placeholder="oidc:team-portal-editors"
                  spellCheck={false}
                  onChange={(event) =>
                    setOwners((current) => current.map((item, i) => (i === index ? { ...item, group: event.target.value } : item)))
                  }
                />
                <SelectInput
                  value={owner.role}
                  onValueChange={(value) =>
                    setOwners((current) => current.map((item, i) => (i === index ? { ...item, role: value } : item)))
                  }
                  options={[
                    { value: "edge-editor", label: "edge-editor" },
                    { value: "dedicated-gateway-editor", label: "dedicated-gateway-editor" },
                  ]}
                />
                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  aria-label="Remove owner group"
                  onClick={() => setOwners((current) => current.filter((_, i) => i !== index))}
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
              onClick={() => setOwners((current) => [...current, { group: "", role: "edge-editor" }])}
            >
              <Plus className="size-3.5" />
              Add owner group
            </Button>
            <p className="text-xs text-muted-foreground">
              Capsule binds these owner groups in every Tenant Namespace with only the selected custom ClusterRole.
              Owner promotion remains disabled; default Capsule admin roles are never used.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Viewer groups" hint="one per line, optional">
              <Textarea
                value={viewerGroups}
                onChange={(event) => setViewerGroups(event.target.value)}
                spellCheck={false}
                className="min-h-20 font-mono text-xs"
              />
            </Field>
            <Field label="Allowed DNS zones" hint="one per line">
              <Textarea
                value={zones}
                onChange={(event) => setZones(event.target.value)}
                spellCheck={false}
                className="min-h-20 font-mono text-xs"
              />
            </Field>
          </div>

          <div className="grid gap-2">
            <Label>Entitlements</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {entitlementOptions.map((option) => (
                <label
                  key={option.key}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border bg-muted/20 px-3 py-2 text-sm"
                >
                  <span>{option.label}</span>
                  <Switch
                    checked={entitlements.includes(option.key)}
                    onCheckedChange={(checked) => toggleEntitlement(option.key, checked)}
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
            <LockKeyhole className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Entitlements come from the labels on platform shared Gateways and GatewayClasses. GatewayClasses are
              administrator-owned GitOps objects; reserved hostnames are static Kyverno policy. Origin CA trust for this
              Tenant is managed separately as an Origin CA source ConfigMap.
            </span>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" type="button" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={submitting || duplicateTenant}>
            {submitting ? "Applying…" : "Create Tenant"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AdminOriginCADialog({
  tenants,
  existingNames = [],
  onOpenChange,
  onApply,
}: {
  tenants: KubeObject[];
  existingNames?: string[];
  onOpenChange: (open: boolean) => void;
  onApply: (object: KubeObject) => Promise<void>;
}) {
  const tenantNames = tenants.map((tenant) => tenant.metadata.name).sort();
  const [name, setName] = useState("");
  const [tenant, setTenant] = useState(tenantNames[0] ?? "");
  const [cert, setCert] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const caName = name.trim();
      if (!/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/.test(caName)) {
        throw new Error("ConfigMap name must be a lowercase DNS subdomain.");
      }
      if (!tenant) throw new Error("Select a Tenant.");
      const pemValue = cert.trim();
      if (!pemValue) throw new Error("Paste a PEM CA certificate bundle.");
      if (!pemValue.includes("-----BEGIN CERTIFICATE-----")) {
        throw new Error("CA bundle must contain PEM CERTIFICATE blocks.");
      }
      const object: KubeObject = {
        apiVersion: "v1",
        kind: "ConfigMap",
        metadata: {
          name: caName,
          labels: { "edge.example.com/origin-ca-tenant": tenant },
        },
        data: { "ca.crt": `${pemValue}\n` },
      };
      await onApply(object);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const duplicateCA = Boolean(name.trim() && existingNames.includes(name.trim()));

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-4 text-primary" />
            New Origin CA source
          </DialogTitle>
          <DialogDescription>
            Creates a public CA certificate ConfigMap in <code className="font-mono text-xs">edge-platform-system</code>.
            The Namespace initializer replicates it into every Namespace of the selected Tenant.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <Alert variant="destructive">
            <AlertTitle>Origin CA not applied</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {duplicateCA ? (
          <Alert variant="destructive">
            <AlertTitle>Origin CA source already exists</AlertTitle>
            <AlertDescription>
              A ConfigMap named <code className="font-mono">{name.trim()}</code> already exists in{" "}
              <code className="font-mono">edge-platform-system</code>. Creating with this name would replace it; choose a
              different name or edit the existing source.
            </AlertDescription>
          </Alert>
        ) : null}
        {tenantNames.length === 0 ? (
          <Alert>
            <AlertTitle>No Tenants available</AlertTitle>
            <AlertDescription>Create a Tenant before adding origin CA bundles.</AlertDescription>
          </Alert>
        ) : null}
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="ConfigMap name" hint="same name in Tenant Namespaces">
              <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="partner-origin-ca" spellCheck={false} />
            </Field>
            <Field label="Tenant">
              <SelectInput
                value={tenant}
                onValueChange={setTenant}
                options={tenantNames.map((tenantName) => ({ value: tenantName, label: tenantName }))}
              />
            </Field>
          </div>
          <Field label="CA certificate bundle (PEM)" hint="public certificates only — never a private key">
            <Textarea
              value={cert}
              onChange={(event) => setCert(event.target.value)}
              placeholder={"-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----"}
              spellCheck={false}
              className="min-h-56 font-mono text-xs leading-relaxed"
            />
          </Field>
          <div className="rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
            The admin API fixes the namespace to <code className="font-mono">edge-platform-system</code>, sets{" "}
            <code className="font-mono">edge.example.com/origin-ca=true</code>, requires only a{" "}
            <code className="font-mono">ca.crt</code> data key and rejects private-key or non-certificate PEM blocks.
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" type="button" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={submitting || tenantNames.length === 0 || duplicateCA}>
            {submitting ? "Applying…" : "Create Origin CA"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
