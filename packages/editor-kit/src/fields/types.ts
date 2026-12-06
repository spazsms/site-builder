export type Tab = "content" | "scene" | "style";

export type Control =
  "text" | "textarea" | "colour" | "url" | "asset" | "number" | "slider" | "select" | "toggle";

/** What a block says about one field. Keys are dotted schema paths without list indexes: `stations.heading`. */
export interface FieldHint {
  label?: string;
  help?: string;
  tab?: Tab;
  /** Overrides the control chosen from the schema. */
  control?: Control;
  /** Lower comes first within a tab. Fields without one keep schema order, after those with one. */
  order?: number;
  /** Keeps the field out of the form while its value stays in the document (the studio draws it elsewhere). */
  hidden?: boolean;
  /** For `control: "asset"`: which kind of asset the picker offers. Without it, any. */
  assetKind?: AssetKind;
  /** Singular name of a list's entries, for "Add <name>" and "<name> 2". */
  itemLabel?: string;
}

export type AssetKind = "model" | "image" | "video" | "lottie";

/** What a studio-supplied asset picker receives for one `asset` field. */
export interface AssetPickerProps {
  id: string;
  label: string;
  kind?: AssetKind;
  /** The chosen asset id, or empty. */
  value: string;
  onChange: (assetId: string) => void;
  invalid: boolean;
  describedBy: string;
}

export type Hints = Record<string, FieldHint>;

interface Common {
  key: string;
  /** Dotted key path, the lookup key into `Hints`. */
  id: string;
  label: string;
  help?: string;
  tab: Tab;
  optional: boolean;
  hasDefault: boolean;
  defaultValue?: unknown;
  hidden?: boolean;
}

/** A form field described from a Zod schema. */
export type FieldNode = Common &
  (
    | {
        type: "text";
        control: "text" | "textarea" | "colour" | "url" | "asset";
        max?: number;
        assetKind?: AssetKind;
      }
    | { type: "number"; control: "number" | "slider"; min?: number; max?: number; int: boolean }
    | { type: "enum"; control: "select" | "toggle"; options: string[] }
    | { type: "boolean" }
    | { type: "group"; children: FieldNode[] }
    | { type: "list"; item: FieldNode; min?: number; max?: number; itemLabel: string }
    | { type: "tuple"; items: FieldNode[] }
    | { type: "unsupported"; zodType: string }
  );
