import { parse, stringify } from "yaml";

import type { KubeObject } from "./portal";

export function toYaml(value: unknown): string {
  return stringify(value, { indent: 2, lineWidth: 0 }).trimEnd();
}

export function toYamlInline(value: unknown): string {
  return toYaml(value).replace(/\n\s*/g, " ");
}

export function parseKubeYaml(text: string): KubeObject {
  let parsed: unknown;
  try {
    parsed = parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message.split("\n")[0] : "syntax error";
    throw new Error(`Invalid YAML: ${message}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("YAML document must be a Kubernetes object");
  }
  const object = parsed as KubeObject;
  if (!object.metadata || typeof object.metadata !== "object") {
    throw new Error("metadata.name is required");
  }
  if (typeof object.metadata.name !== "string" || !object.metadata.name) {
    throw new Error("metadata.name is required");
  }
  return object;
}
