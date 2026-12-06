import type { z } from "zod";
import type { FieldNode } from "./types";

type Path = readonly (string | number)[];
type Obj = Record<string, unknown>;

/** A value to start a new list entry from. It may be invalid (an empty required string): the form shows that. */
export function blank(node: FieldNode): unknown {
  if (node.hasDefault) return structuredClone(node.defaultValue);
  if (node.optional) return undefined;
  switch (node.type) {
    case "text":
      return "";
    case "number":
      return Math.min(Math.max(0, node.min ?? 0), node.max ?? Number.POSITIVE_INFINITY);
    case "enum":
      return node.options[0];
    case "boolean":
      return false;
    case "group": {
      const out: Obj = {};
      for (const child of node.children) {
        const value = blank(child);
        if (value !== undefined) out[child.key] = value;
      }
      return out;
    }
    case "list":
      return [];
    case "tuple":
      return node.items.map(blank);
    case "unsupported":
      return undefined;
  }
}

/** The value a control shows: the stored one, else the schema default. */
export const effective = (node: FieldNode, value: unknown) =>
  value === undefined && node.hasDefault ? node.defaultValue : value;

/** Returns `root` with the value at `path` replaced, copying only what is on the way. */
export function update(node: FieldNode, value: unknown, path: Path, next: unknown): unknown {
  const [head, ...rest] = path;
  if (head === undefined) return next;
  const current = effective(node, value);
  if (node.type === "group") {
    const child = node.children.find((c) => c.key === head);
    if (!child) return current;
    const base = (current ?? {}) as Obj;
    return { ...base, [head]: update(child, base[head as string], rest, next) };
  }
  if (node.type === "list" || node.type === "tuple") {
    const list = [...((current ?? []) as unknown[])];
    const child = node.type === "list" ? node.item : node.items[head as number];
    if (!child) return current;
    list[head as number] = update(child, list[head as number], rest, next);
    return list;
  }
  return current;
}

/**
 * Turns what the form holds into what the document should store: an optional string left empty is
 * removed, and an optional group with nothing filled in is removed. Defaults are not written out.
 */
export function clean(node: FieldNode, value: unknown): unknown {
  switch (node.type) {
    case "text":
      return node.optional && value === "" ? undefined : value;
    case "group": {
      if (value === undefined && (node.optional || node.hasDefault)) return undefined;
      const source = (value ?? {}) as Obj;
      const out: Obj = {};
      for (const child of node.children) {
        const cleaned = clean(child, source[child.key]);
        if (cleaned !== undefined) out[child.key] = cleaned;
      }
      const empty = Object.values(out).every((v) => v === "");
      return node.optional && empty ? undefined : out;
    }
    case "list":
      return Array.isArray(value) ? value.map((entry) => clean(node.item, entry)) : value;
    case "tuple":
      return Array.isArray(value) ? node.items.map((item, i) => clean(item, value[i])) : value;
    default:
      return value;
  }
}

/** Field errors by dotted path with list indexes (`stations.0.heading`), in plain words. */
export function errorsOf(schema: z.ZodType, value: unknown): Record<string, string> {
  const result = schema.safeParse(value);
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join(".");
    errors[key] ??= wording(issue);
  }
  return errors;
}

function wording(issue: z.core.$ZodIssue): string {
  if (issue.code === "too_small" || issue.code === "too_big") {
    const small = issue.code === "too_small";
    const limit = Number(small ? issue.minimum : issue.maximum);
    if (issue.origin === "string") {
      if (small && limit <= 1) return "Required";
      return small ? `At least ${limit} characters` : `At most ${limit} characters`;
    }
    if (issue.origin === "array") {
      return small ? `Add at least ${limit}` : `At most ${limit} entries`;
    }
    return small ? `Must be at least ${limit}` : `Must be at most ${limit}`;
  }
  if (issue.code === "invalid_type") {
    if (issue.expected === "number") return "Enter a number";
    if (issue.message.includes("received undefined")) return "Required";
  }
  return issue.message;
}
