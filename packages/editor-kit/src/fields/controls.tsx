import { Button } from "@site-builder/ui/components/button";
import { Input } from "@site-builder/ui/components/input";
import { Label } from "@site-builder/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@site-builder/ui/components/select";
import { Slider } from "@site-builder/ui/components/slider";
import { Switch } from "@site-builder/ui/components/switch";
import { Textarea } from "@site-builder/ui/components/textarea";
import { ToggleGroup, ToggleGroupItem } from "@site-builder/ui/components/toggle-group";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { createContext, use, type ReactNode } from "react";
import type { AssetPickerProps, FieldNode } from "./types";
import { blank, effective } from "./values";

type Path = readonly (string | number)[];

interface FormContext {
  errors: Record<string, string>;
  set: (path: Path, value: unknown) => void;
  prefix: string;
  /** Read-only: `set` ignores changes and the controls that a fieldset cannot disable are disabled. */
  disabled?: boolean;
  /** The studio's picker for `asset` fields; without one they are a plain text input. */
  renderAsset?: (props: AssetPickerProps) => ReactNode;
}

export const FormState = createContext<FormContext | null>(null);

function useForm() {
  const form = use(FormState);
  if (!form) throw new Error("Field used outside FieldForm");
  return form;
}

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Ids tying a control to its label, help and error text. */
function useIds(path: Path) {
  const form = useForm();
  const base = `${form.prefix}-${path.join("-")}`;
  const error = form.errors[path.join(".")];
  return {
    id: base,
    helpId: `${base}-help`,
    errorId: `${base}-error`,
    error,
    describedBy: error ? `${base}-error` : `${base}-help`,
  };
}

function Notes({ node, path }: { node: FieldNode; path: Path }) {
  const { helpId, errorId, error } = useIds(path);
  return (
    <>
      {node.help && (
        <p id={helpId} className="text-xs text-muted-foreground">
          {node.help}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </>
  );
}

/** One field, drawn by its node type. `label` replaces the node's own (list entries). */
export function Field({
  node,
  value,
  path,
  label = node.label,
  hideLegend = false,
}: {
  node: FieldNode;
  value: unknown;
  path: Path;
  label?: string;
  /** For a list entry, whose card already carries the name. */
  hideLegend?: boolean;
}) {
  switch (node.type) {
    case "group":
      return (
        <fieldset className="grid min-w-0 gap-3">
          <legend
            className={hideLegend ? "sr-only" : "mb-1 text-xs font-semibold text-muted-foreground"}
          >
            {label}
          </legend>
          {node.children.map((child) => (
            <Field
              key={child.key}
              node={child}
              value={((effective(node, value) ?? {}) as Record<string, unknown>)[child.key]}
              path={[...path, child.key]}
            />
          ))}
          <Notes node={node} path={path} />
        </fieldset>
      );
    case "list":
      return <ListField node={node} value={value} path={path} label={label} />;
    case "tuple":
      return (
        <TupleField node={node} value={value} path={path} label={label} hideLegend={hideLegend} />
      );
    case "boolean":
      return <SwitchField node={node} value={value} path={path} label={label} />;
    case "unsupported":
      return (
        <p className="text-xs text-destructive">
          {label}: no control for a {node.zodType} field.
        </p>
      );
    default:
      return (
        <div className="grid gap-1.5">
          <Leaf node={node} value={value} path={path} label={label} />
        </div>
      );
  }
}

function Leaf({
  node,
  value,
  path,
  label,
}: {
  node: Extract<FieldNode, { type: "text" | "number" | "enum" }>;
  value: unknown;
  path: Path;
  label: string;
}) {
  const form = useForm();
  const { id, error, describedBy } = useIds(path);
  const shown = effective(node, value);
  const common = { id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy };

  let control: ReactNode;
  if (node.type === "text") {
    const text = typeof shown === "string" ? shown : "";
    if (node.control === "textarea") {
      control = (
        <Textarea
          {...common}
          rows={4}
          value={text}
          onChange={(e) => form.set(path, e.target.value)}
        />
      );
    } else if (node.control === "colour") {
      control = (
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label={`${label} swatch`}
            className="size-9 shrink-0 cursor-pointer rounded-md border border-input bg-transparent p-1"
            value={/^#[0-9a-f]{6}$/i.test(text) ? text : "#000000"}
            onChange={(e) => form.set(path, e.target.value)}
          />
          <Input {...common} value={text} onChange={(e) => form.set(path, e.target.value)} />
        </div>
      );
    } else if (node.control === "asset" && form.renderAsset) {
      control = form.renderAsset({
        id,
        label,
        kind: node.assetKind,
        value: text,
        onChange: (assetId) => form.set(path, assetId),
        invalid: !!error,
        describedBy,
      });
    } else {
      control = (
        <Input
          {...common}
          type={node.control === "url" ? "url" : "text"}
          placeholder={
            node.control === "url"
              ? "https://example.com or /page"
              : node.control === "asset"
                ? "Asset id"
                : undefined
          }
          value={text}
          onChange={(e) => form.set(path, e.target.value)}
        />
      );
    }
  } else if (node.type === "number") {
    const n = typeof shown === "number" ? shown : Number.NaN;
    if (node.control === "slider") {
      const step = node.int ? 1 : ((node.max ?? 1) - (node.min ?? 0)) / 100;
      control = (
        <Slider
          aria-label={label}
          aria-describedby={describedBy}
          min={node.min}
          max={node.max}
          step={step}
          value={[Number.isNaN(n) ? (node.min ?? 0) : n]}
          disabled={form.disabled}
          onValueChange={([next]) => form.set(path, next)}
        />
      );
    } else {
      control = (
        <Input
          {...common}
          type="number"
          step={node.int ? 1 : "any"}
          min={node.min}
          max={node.max}
          value={Number.isNaN(n) ? "" : n}
          onChange={(e) => {
            const raw = e.target.value;
            form.set(path, raw === "" ? (node.optional ? undefined : Number.NaN) : Number(raw));
          }}
        />
      );
    }
  } else if (node.control === "select") {
    control = (
      <Select
        value={typeof shown === "string" ? shown : ""}
        onValueChange={(next) => form.set(path, next)}
      >
        <SelectTrigger {...common}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {node.options.map((option) => (
            <SelectItem key={option} value={option}>
              {capitalise(option)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  } else {
    control = (
      <ToggleGroup
        id={id}
        type="single"
        variant="outline"
        aria-label={label}
        aria-describedby={describedBy}
        value={typeof shown === "string" ? shown : ""}
        // Pressing the pressed item reports "": an enum always keeps a value.
        onValueChange={(next) => next && form.set(path, next)}
      >
        {node.options.map((option) => (
          <ToggleGroupItem key={option} value={option}>
            {capitalise(option)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    );
  }

  const showValue =
    node.type === "number" && node.control === "slider" && typeof shown === "number";
  return (
    <>
      <div className="flex items-baseline justify-between">
        <Label htmlFor={id} className="text-xs">
          {label}
        </Label>
        {showValue && (
          // A slider moves in 1% steps, so this is how a value off that grid (140 degrees) is typed.
          <Input
            id={`${id}-exact`}
            type="number"
            aria-label={`${label}, exact value`}
            className="h-7 w-20 px-2 text-right text-xs"
            step="any"
            min={node.min}
            max={node.max}
            value={Number(shown.toFixed(2))}
            disabled={form.disabled}
            onChange={(e) => {
              const raw = e.target.value;
              form.set(path, raw === "" ? Number.NaN : Number(raw));
            }}
          />
        )}
      </div>
      {control}
      <Notes node={node} path={path} />
    </>
  );
}

function SwitchField({
  node,
  value,
  path,
  label,
}: {
  node: FieldNode;
  value: unknown;
  path: Path;
  label: string;
}) {
  const form = useForm();
  const { id, error, describedBy } = useIds(path);
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={id} className="text-sm font-normal">
          {label}
        </Label>
        <Switch
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          checked={effective(node, value) === true}
          onCheckedChange={(next) => form.set(path, next)}
        />
      </div>
      <Notes node={node} path={path} />
    </div>
  );
}

function TupleField({
  node,
  value,
  path,
  label,
  hideLegend,
}: {
  node: Extract<FieldNode, { type: "tuple" }>;
  value: unknown;
  path: Path;
  label: string;
  hideLegend: boolean;
}) {
  const list = (effective(node, value) ?? []) as unknown[];
  const names = node.items.length === 3 ? ["x", "y", "z"] : node.items.map((_, i) => String(i + 1));
  return (
    <fieldset className="grid min-w-0 gap-1.5">
      <legend
        className={hideLegend ? "sr-only" : "mb-1 text-xs font-semibold text-muted-foreground"}
      >
        {label}
      </legend>
      <div className="grid grid-cols-3 gap-2">
        {node.items.map((item, i) => (
          <div key={item.key} className="grid gap-1">
            <Leaf
              node={item as Extract<FieldNode, { type: "number" }>}
              value={list[i]}
              path={[...path, i]}
              label={names[i] ?? String(i + 1)}
            />
          </div>
        ))}
      </div>
      <Notes node={node} path={path} />
    </fieldset>
  );
}

function ListField({
  node,
  value,
  path,
  label,
}: {
  node: Extract<FieldNode, { type: "list" }>;
  value: unknown;
  path: Path;
  label: string;
}) {
  const form = useForm();
  const list = (effective(node, value) ?? []) as unknown[];
  const full = node.max !== undefined && list.length >= node.max;
  const move = (from: number, to: number) => {
    const next = [...list];
    next.splice(to, 0, next.splice(from, 1)[0]);
    form.set(path, next);
  };
  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="mb-1 text-xs font-semibold text-muted-foreground">{label}</legend>
      {list.map((entry, i) => {
        const title = `${node.itemLabel} ${i + 1}`;
        const entryPath = [...path, i];
        return (
          <div key={i} className="grid gap-2 rounded-lg border border-border bg-card p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-semibold">{title}</span>
              <span className="flex">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move ${title} up`}
                  disabled={i === 0}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move ${title} down`}
                  disabled={i === list.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${title}`}
                  onClick={() =>
                    form.set(
                      path,
                      list.filter((_, at) => at !== i),
                    )
                  }
                >
                  <Trash2 />
                </Button>
              </span>
            </div>
            <Field node={node.item} value={entry} path={entryPath} label={title} hideLegend />
          </div>
        );
      })}
      <Notes node={node} path={path} />
      <Button
        variant="outline"
        size="sm"
        disabled={full}
        onClick={() => form.set(path, [...list, blank(node.item)])}
      >
        <Plus /> Add {node.itemLabel.toLowerCase()}
      </Button>
    </fieldset>
  );
}
