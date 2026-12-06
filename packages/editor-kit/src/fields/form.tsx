import { Tabs, TabsContent, TabsList, TabsTrigger } from "@site-builder/ui/components/tabs";
import { useId, useMemo, useState, type ReactNode } from "react";
import type { z } from "zod";
import { Field, FormState } from "./controls";
import { describeSchema } from "./describe";
import type { AssetPickerProps, FieldNode, Hints, Tab } from "./types";
import { clean, errorsOf, update } from "./values";

const TABS: { id: Tab; label: string }[] = [
  { id: "content", label: "Content" },
  { id: "scene", label: "Scene" },
  { id: "style", label: "Style" },
];

/** Whether any error sits at or under one of these fields. */
const hasError = (errors: Record<string, string>, fields: FieldNode[]) =>
  Object.keys(errors).some((path) => {
    const top = path.split(".")[0];
    return fields.some((field) => field.key === top);
  });

/**
 * A form for a block's props, generated from its Zod schema. The form holds a draft; a change reaches
 * `onChange` only when the whole draft passes `schema`, so an invalid value never leaves the form.
 * Errors show inline until the field is fixed. `group` names the field edited, so the caller can merge
 * a burst of typing into one undo step. Give the form a `key` per section: it reads `value` once, then
 * again only when `value` changes from outside (undo, redo).
 */
export function FieldForm({
  schema,
  value,
  hints,
  bare = false,
  disabled = false,
  renderAsset,
  onChange,
}: {
  schema: z.ZodType;
  value: unknown;
  hints?: Hints;
  /** Draw the fields without a tab strip, for a form that is one panel in a larger one. */
  bare?: boolean;
  /** Show the values but refuse changes (a role that may not edit). Tabs still switch. */
  disabled?: boolean;
  /** Draws `asset` fields (the studio's media picker). Without it they are a plain text input. */
  renderAsset?: (props: AssetPickerProps) => ReactNode;
  onChange: (value: unknown, group: string) => void;
}) {
  const prefix = useId();
  const root = useMemo(() => describeSchema(schema, hints), [schema, hints]);
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(JSON.stringify(value));

  // An outside change (undo, redo, another editor) replaces the draft, even an invalid one.
  const outside = JSON.stringify(value);
  if (outside !== seen) {
    setSeen(outside);
    setDraft(value);
  }

  if (root.type !== "group") return null;
  const errors = errorsOf(schema, clean(root, draft));

  const set = (path: readonly (string | number)[], next: unknown) => {
    if (disabled) return;
    const nextDraft = update(root, draft, path, next);
    setDraft(nextDraft);
    const cleaned = clean(root, nextDraft);
    if (schema.safeParse(cleaned).success) {
      setSeen(JSON.stringify(cleaned));
      onChange(cleaned, path.filter((part) => typeof part === "string").join("."));
    }
  };

  const visible = root.children.filter((field) => !field.hidden);
  const shown = TABS.map((tab) => ({
    ...tab,
    fields: visible.filter((field) => field.tab === tab.id),
  })).filter((tab) => tab.fields.length > 0);
  // A schema with no fields still gets one tab, so the form is not blank.
  const tabs = shown.length > 0 ? shown : [{ ...TABS[0]!, fields: [] as FieldNode[] }];

  if (bare) {
    return (
      <FormState value={{ errors, set, prefix, disabled, renderAsset }}>
        <fieldset disabled={disabled} className="m-0 grid min-w-0 gap-4 border-0 p-0">
          {visible.map((field) => (
            <Field
              key={field.key}
              node={field}
              value={((draft ?? {}) as Record<string, unknown>)[field.key]}
              path={[field.key]}
            />
          ))}
        </fieldset>
      </FormState>
    );
  }

  return (
    <FormState value={{ errors, set, prefix, disabled, renderAsset }}>
      <Tabs defaultValue={tabs[0]!.id}>
        <TabsList variant="line" className="w-full justify-start">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id}>
              {tab.label}
              {hasError(errors, tab.fields) && (
                <span className="ml-1 size-1.5 rounded-full bg-destructive">
                  <span className="sr-only"> (has errors)</span>
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map((tab) => (
          <TabsContent key={tab.id} value={tab.id} className="pt-2">
            <fieldset disabled={disabled} className="m-0 grid min-w-0 gap-4 border-0 p-0">
              {tab.fields.map((field) => (
                <Field
                  key={field.key}
                  node={field}
                  value={((draft ?? {}) as Record<string, unknown>)[field.key]}
                  path={[field.key]}
                />
              ))}
              {tab.fields.length === 0 && (
                <p className="text-sm text-muted-foreground">Nothing to set here.</p>
              )}
            </fieldset>
          </TabsContent>
        ))}
      </Tabs>
    </FormState>
  );
}
