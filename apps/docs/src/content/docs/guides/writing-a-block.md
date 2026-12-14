---
title: Writing a block
description: Add a new section type to packages/blocks.
---

A block draws one section type. The studio builds its editing form from the block's Zod schema, the renderer draws it, and the [block reference](/reference/blocks/) lists it, all from the same definition. The `content.nav` block is the smallest complete example: copy `packages/blocks/content-nav/` and change it.

## Files

Create `packages/blocks/<name>/`, where `<name>` is the type with a hyphen: `content.nav` is `content-nav`.

| File             | Contents                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------- |
| `schema.ts`      | A Zod 4 object `schema` and `type Props`. Cap every string and array. Default arrays to `[]`.   |
| `Block.tsx`      | `Block({ id, props })`. Put `id` on the root element.                                           |
| `inspector.ts`   | `inspector: Inspector<Props>`: a label for the block and for every prop and nested field.       |
| `fallback.tsx`   | `Fallback`: what shows without WebGL or with reduced motion. A static block re-exports `Block`. |
| `block.test.tsx` | Renders the demo section, parses empty props, rejects unsafe input.                             |

### The schema

```ts
import { z } from "zod";
import { LinkSchema } from "../link";

export const schema = z.object({
  eyebrow: z.string().min(1).max(60).optional(),
  title: z.string().min(1).max(120).optional(),
  body: z.string().min(1).max(300).optional(),
  actions: z.array(LinkSchema).max(2).default([]),
});

export type Props = z.infer<typeof schema>;
```

The limits are the block's contract. The studio stops typing at them and the server refuses a document that exceeds them. Links use `LinkSchema` from `../link`, which only accepts `http:`, `https:`, `mailto:`, `tel:` and paths. Other URLs use `SafeUrlSchema`. Never accept raw HTML: a prop is text, and React escapes it.

### The inspector

The inspector gives every field a label and, where it helps, a hint. A nested field is named by its dotted path without list indexes, such as `actions.label`. Optional settings are `tab`, `control` (`slider`, `colour`, `asset` and others), `help`, `order` and `itemLabel`. A test over the registry fails on a missing label and on a path that matches nothing.

```ts
export const inspector: Inspector<Props> = {
  label: "Hero",
  fields: {
    eyebrow: { label: "Eyebrow", help: "A short line above the heading." },
    title: { label: "Heading", help: "The page's main heading." },
    body: { label: "Text" },
    actions: { label: "Buttons", itemLabel: "Button" },
    "actions.label": { label: "Button text" },
    "actions.href": { label: "Link" },
  },
};
```

The labels and hints appear in the reference page, so write them for a person.

## Steps

1. Write the test and the schema, then the component.
2. Register the block in `packages/blocks/index.ts` with `defineBlock({ type, schema, component })`. Set `outsideMain: true` only for page chrome such as a header or footer.
3. Give a section of the new type real copy in `templates/demo.json`. Never invent testimonials, customers or figures and present them as real.
4. A new runtime dependency goes in `packages/blocks/package.json`.
5. Run `npm run check` and `npm run build`. The build log must not report the new type as unknown or invalid.
6. Make the thumbnail: run `npm run build`, then `npm run thumbnails`, and add the block to `packages/blocks/thumbnails.ts`. A test fails until both are done.
7. Run `npm run docs:generate` and commit the result. The reference page and its thumbnail come from the block, and the test in `apps/docs` fails on a stale page.

## Rules

- **Accessibility.** Use semantic elements, support the keyboard, keep a visible focus ring and keep headings in order. See [Budgets, accessibility and security](/guides/budgets-accessibility-security/).
- **Theme.** UI primitives come from `packages/ui`. Colours come from theme variables (`bg-background`, `text-muted-foreground`, `bg-primary`), never hex values.
- **No data access.** A block never fetches data and never imports from `apps/`. Data reaches a block as props.
- **3D and scroll.** A block that uses three.js loads it lazily and ships a real fallback for no WebGL and for reduced motion. The scene's code must not load until its section is near the screen, or the page's initial script budget and load time suffer. Do not use GSAP: its licence excludes visual animation builders. The scroll engine in `packages/renderer/scroll`, Lenis and Motion cover it.
- **Changing a schema later.** A section whose props fail its block's schema is not drawn. Loosening a limit is safe. Tightening one, renaming a prop or removing one makes existing sections invalid, so it needs a migration: bump `schemaVersion` in `packages/schema` and add the migration and its test in `packages/schema/migrations`.
