import type { FieldHint } from "@site-builder/editor-kit";

/** What the studio shows for one field: a human label is required, the rest is optional. */
export type FieldInfo = FieldHint & { label: string };

/**
 * What a block tells the studio about itself. The inspector form is generated from the block's
 * Zod schema; this adds names and placement. Every top-level prop needs an entry, and so does any
 * nested field (a list entry's field, a group member) by dotted path without list indexes, such as
 * `stations.heading`. `tab`, `control` (`slider`, `colour`, `asset`, ...), `help`, `order` and
 * `itemLabel` are optional; a test over the registry fails on a path that matches nothing.
 */
export interface Inspector<Props> {
  label: string;
  fields: { [K in keyof Props]-?: FieldInfo } & Record<string, FieldInfo>;
}
