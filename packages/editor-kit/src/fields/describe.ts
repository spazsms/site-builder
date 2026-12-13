import { LinkUrlSchema, SafeUrlSchema } from "@site-builder/schema";
import { z } from "zod";
import type { Control, FieldNode, Hints, Tab } from "./types";

const humanise = (key: string) => {
  const words = key.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const singular = (label: string) => label.replace(/s$/i, "");

interface Checked {
  def: { checks?: { _zod: { def: { check: string; minimum?: number; maximum?: number } } }[] };
}

/** Length bounds of an array, read from its Zod checks. */
function lengthBounds(schema: z.ZodType): { min?: number; max?: number } {
  const bounds: { min?: number; max?: number } = {};
  for (const check of (schema as unknown as Checked).def.checks ?? []) {
    const { check: kind, minimum, maximum } = check._zod.def;
    if (kind === "min_length") bounds.min = minimum;
    if (kind === "max_length") bounds.max = maximum;
  }
  return bounds;
}

/** A long string is a text area, unless a hint says otherwise. */
const TEXTAREA_FROM = 100;

/**
 * Describes a Zod object schema as a tree of fields. Controls come from the schema (a string with a
 * long limit is a text area, `SafeUrlSchema` and `LinkUrlSchema` are URLs, a small enum is a toggle) and `hints` override.
 * A schema shape with no control (union, record, ...) becomes an `unsupported` node, so a test over the
 * registry can name it.
 */
export function describeSchema(schema: z.ZodType, hints: Hints = {}): FieldNode {
  return describe(schema, "", "", hints);
}

function children(schema: z.ZodObject, parentId: string, hints: Hints): FieldNode[] {
  const fields = Object.entries(schema.shape).map(([key, child], index) => {
    const id = parentId ? `${parentId}.${key}` : key;
    return { node: describe(child as z.ZodType, key, id, hints), index };
  });
  // Hinted order first, then schema order.
  fields.sort((a, b) => {
    const orderOf = (node: FieldNode) => hints[node.id]?.order ?? Number.POSITIVE_INFINITY;
    return orderOf(a.node) - orderOf(b.node) || a.index - b.index;
  });
  return fields.map((field) => field.node);
}

function describe(schema: z.ZodType, key: string, id: string, hints: Hints): FieldNode {
  const hint = hints[id] ?? {};
  let inner = schema;
  let optional = false;
  let hasDefault = false;
  let defaultValue: unknown;
  for (;;) {
    if (inner instanceof z.ZodOptional) {
      optional = true;
      inner = inner.unwrap() as z.ZodType;
    } else if (inner instanceof z.ZodDefault) {
      hasDefault = true;
      defaultValue = inner.def.defaultValue;
      inner = inner.unwrap() as z.ZodType;
    } else break;
  }
  const common = {
    key,
    id,
    label: hint.label ?? humanise(key),
    help: hint.help,
    tab: (hint.tab ?? "content") satisfies Tab,
    optional,
    hasDefault,
    defaultValue,
    hidden: hint.hidden,
  };

  if (inner instanceof z.ZodString) {
    const max = inner.maxLength ?? undefined;
    const chosen: Control =
      hint.control ??
      (inner === SafeUrlSchema || inner === LinkUrlSchema
        ? "url"
        : (max ?? 0) > TEXTAREA_FROM
          ? "textarea"
          : "text");
    const control = (["textarea", "colour", "url", "asset"] as const).find((c) => c === chosen);
    return { ...common, type: "text", control: control ?? "text", max, assetKind: hint.assetKind };
  }
  if (inner instanceof z.ZodNumber) {
    const min =
      inner.minValue !== null && Number.isFinite(inner.minValue) ? inner.minValue : undefined;
    const max =
      inner.maxValue !== null && Number.isFinite(inner.maxValue) ? inner.maxValue : undefined;
    return {
      ...common,
      type: "number",
      control:
        hint.control === "slider" && min !== undefined && max !== undefined ? "slider" : "number",
      min,
      max,
      int: inner.isInt,
    };
  }
  if (inner instanceof z.ZodEnum) {
    const options = inner.options.map(String);
    const control = hint.control ?? (options.length <= 3 ? "toggle" : "select");
    return {
      ...common,
      type: "enum",
      control: control === "select" ? "select" : "toggle",
      options,
    };
  }
  if (inner instanceof z.ZodBoolean) return { ...common, type: "boolean" };
  if (inner instanceof z.ZodObject) {
    return { ...common, type: "group", children: children(inner, id, hints) };
  }
  if (inner instanceof z.ZodArray) {
    const itemLabel = hint.itemLabel ?? singular(common.label);
    return {
      ...common,
      type: "list",
      // The entry shares its list's hint, so its own help would repeat the list's.
      item: {
        ...describe(inner.element as z.ZodType, "", id, hints),
        label: itemLabel,
        help: undefined,
      },
      itemLabel,
      ...lengthBounds(inner),
    };
  }
  if (inner instanceof z.ZodTuple) {
    const items = (inner.def.items as z.ZodType[]).map((item, i) => ({
      ...describe(item, String(i), `${id}.${i}`, hints),
      label: String(i),
    }));
    return { ...common, type: "tuple", items };
  }
  return { ...common, type: "unsupported", zodType: inner.def.type };
}
