---
name: add-block
description: Add or change a Site Builder block in packages/blocks - folder layout, props schema, component, inspector, fallback, tests, registration and demo content. Use when creating a new section type such as content.hero, scene.orbit or motion.marquee, or changing an existing block's props.
---

# Add a block

A block renders one section type. `content.nav` is the reference: copy `packages/blocks/content-nav/`.

## Files

Create `packages/blocks/<name>/`, where `<name>` is the type with a hyphen: `content.nav` is `content-nav`.

| File | Contents |
| --- | --- |
| `schema.ts` | Zod 4 object `schema` and `type Props`. Cap every string and array. Default arrays to `[]`. Links use `LinkSchema` from `../link`; other URLs use `SafeUrlSchema`. |
| `Block.tsx` | `Block({ id, props }: BlockProps<Props>)`. Put `id` on the root element. |
| `inspector.ts` | `inspector: Inspector<Props>` with a label for the block and for every prop and nested field (dotted path, e.g. `items.title`), plus optional `tab`, `control`, `help`, `order`, `itemLabel`. A registry test fails on a missing label or a stray path. |
| `fallback.tsx` | `Fallback`: what shows without WebGL or with reduced motion. A static block re-exports `Block`. |
| `block.test.tsx` | Renders the demo section, parses empty props, rejects unsafe input. |

## Steps

1. Write the test and schema, then the component.
2. Register it in `packages/blocks/index.ts` with `defineBlock`. Set `outsideMain: true` only for page chrome (header, footer).
3. Give its section real copy in `templates/demo.json`. Never invent testimonials, customers or figures presented as real.
4. A new runtime dependency goes in `packages/blocks/package.json`.
5. Run `npm run check` and `npm run build`. The build log must not report the new type as unknown or invalid.

## Rules

- Follow the `accessibility` skill: semantic elements, keyboard support, visible focus, headings in order.
- UI primitives come from `packages/ui`. Colours come from theme variables (`bg-background`, `text-muted-foreground`, `bg-primary`), never hex values.
- No data fetching in a block, and no imports from `apps/`.
- 3D and scroll blocks also follow `scroll-3d-orbit-site`: lazy-load three.js, and give a real no-WebGL and reduced-motion fallback. No GSAP.
- Thumbnail: after the block has demo copy, run `npm run build` then `npm run thumbnails`, and add the block to `packages/blocks/thumbnails.ts` (a test fails until both are done).
