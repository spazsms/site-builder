/** A JSON Schema node, as far as the reference pages read it (Zod 4 draft 2020-12 or OpenAPI 3.0). */
export interface JsonSchema {
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  prefixItems?: JsonSchema[];
  additionalProperties?: JsonSchema | boolean;
  anyOf?: JsonSchema[];
  /** A discriminated union: each member has a `type` of its own. */
  oneOf?: JsonSchema[];
  enum?: unknown[];
  const?: unknown;
  default?: unknown;
  description?: string;
  nullable?: boolean;
  format?: string;
  pattern?: string;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
  $ref?: string;
}

/** What a block's inspector says about one field, by dotted path without list indexes. */
export type FieldNotes = Record<string, { label: string; help?: string }>;

const SAFE_INT = Number.MAX_SAFE_INTEGER;
const cell = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ");
const code = (text: string) => `\`${cell(text)}\``;

export function typeOf(s: JsonSchema): string {
  if (s.$ref) return s.$ref.split("/").pop() ?? s.$ref;
  const orNull = s.nullable ? " | null" : "";
  if (s.const !== undefined) return JSON.stringify(s.const) + orNull;
  if (s.enum) return s.enum.map((v) => JSON.stringify(v)).join(" | ") + orNull;
  if (s.anyOf) return s.anyOf.map(typeOf).join(" | ") + orNull;
  if (s.oneOf) return `object${orNull}`;
  if (s.prefixItems) return `[${s.prefixItems.map(typeOf).join(", ")}]${orNull}`;
  if (s.type === "array") return `${s.items ? typeOf(s.items) : "unknown"}[]${orNull}`;
  if (s.type === "object" && !s.properties) {
    const value =
      typeof s.additionalProperties === "object" && Object.keys(s.additionalProperties).length > 0
        ? typeOf(s.additionalProperties)
        : "unknown";
    return `record<string, ${value}>${orNull}`;
  }
  return (Array.isArray(s.type) ? s.type.join(" | ") : (s.type ?? "unknown")) + orNull;
}

export function limitsOf(s: JsonSchema): string {
  const out: string[] = [];
  const range = (min: number | undefined, max: number | undefined, unit: string) => {
    const lo = min !== undefined && Math.abs(min) < SAFE_INT ? min : undefined;
    const hi = max !== undefined && Math.abs(max) < SAFE_INT ? max : undefined;
    if (lo !== undefined && hi !== undefined) out.push(`${lo} to ${hi}${unit}`);
    else if (hi !== undefined) out.push(`at most ${hi}${unit}`);
    else if (lo !== undefined) out.push(`at least ${lo}${unit}`);
  };
  range(s.minLength, s.maxLength, " characters");
  range(s.minimum, s.maximum, "");
  range(s.minItems, s.maxItems, " items");
  if (s.format) out.push(s.format);
  else if (s.pattern) out.push(`pattern ${s.pattern.length > 60 ? "(see the schema)" : s.pattern}`);
  return out.join(", ");
}

function valueOf(value: unknown): string {
  const text = JSON.stringify(value);
  return text.length > 60 ? `${text.slice(0, 57)}...` : text;
}

/**
 * One row per field, nested fields as `parent.child`, list entries as `parent[].child`, and the
 * fields of one member of a union as `parent<type>.child`.
 */
export function fieldTable(schema: JsonSchema, notes: FieldNotes = {}): string {
  const rows: string[] = [];
  const walk = (node: JsonSchema, path: string) => {
    if (node.type === "array" && node.items) walk(node.items, `${path}[]`);
    for (const member of node.oneOf ?? []) {
      const type = member.properties?.type;
      walk(member, `${path}<${(type?.enum ?? [type?.const]).join(" or ")}>`);
    }
    if (typeof node.additionalProperties === "object")
      walk(node.additionalProperties, `${path}.{key}`);
    for (const [name, child] of Object.entries(node.properties ?? {})) {
      const at = path ? `${path}.${name}` : name;
      const note = notes[at.replaceAll("[]", "")];
      const required = node.required?.includes(name) ?? false;
      const text = [note?.label && `**${note.label}.**`, note?.help ?? child.description]
        .filter(Boolean)
        .join(" ");
      const fallback = required ? "required" : "optional";
      rows.push(
        `| ${code(at)} | ${code(typeOf(child))} | ${cell(child.default !== undefined ? code(valueOf(child.default)) : fallback)} | ${cell(limitsOf(child))} | ${cell(text)} |`,
      );
      walk(child, at);
    }
  };
  walk(schema, "");
  if (rows.length === 0) return "";
  return [
    "| Field | Type | Default | Limits | Description |",
    "| --- | --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
}
