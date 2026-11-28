# Site Builder

Section-based builder for 3D/motion marketing sites. A site is a JSON document (packages/schema).
The builder edits it, the renderer renders it, backends store it via the SDK contract.

Full plan, decisions, phases and exit criteria: docs/PLAN.md. Read it before starting a phase.

## Rules

- All data access goes through packages/sdk (SiteDataProvider). Never call a DB or fetch an API from apps directly.
- Blocks live in packages/blocks/<name>/ with schema.ts, Block.tsx, inspector.ts, fallback.tsx, tests. Use the add-block skill.
- 3D/scroll work follows the scroll-3d-orbit-site skill. Every scene block needs a no-WebGL and reduced-motion fallback.
- No GSAP: its licence excludes no-code visual animation builders. Use the scroll engine in packages/renderer/scroll, Lenis and Motion.
- Schema changes: bump schemaVersion and add a migration + test in packages/schema/migrations. Zod 4; JSON Schema via z.toJSONSchema.
- Studio data: TanStack Query hooks from packages/sdk/react; route clientLoaders prefetch with queryClient.ensureQueryData. Public site: route loaders only, no Query.
- UI: shadcn/ui components live in packages/ui (add them with the shadcn CLI there, never hand-copy). Site themes map onto shadcn's CSS variables.
- UI design references live in docs/design/ (read docs/design/README.md before building any screen). Match their layout and copy; build with shadcn/ui, never by copying the mockup's inline styles.
- packages/* must never import from apps/*.
- Budgets: initial JS < 200 KB gzip (3D loaded lazily), model < 5 MB, LCP < 2.5 s on mid-range mobile.

- Team standards live in .claude/skills/ (from web-dev-skills). Pick skills per task with the lookup table in docs/web-dev-standards.md (section 5); on conflict, this file and docs/PLAN.md win (e.g. no GSAP, Problem Details errors).

## Stack

npm workspaces + Turborepo · React Router v8 (framework mode; studio in SPA mode, site prerendered) · React · TypeScript strict
· TanStack Query · shadcn/ui + Tailwind v4 · three.js / React Three Fiber / drei · Lenis + Motion · Zod 4 · Zustand + Immer + zundo · dnd-kit
· Vitest + Playwright + Lighthouse CI · backends: Supabase, Hono + Postgres (Drizzle), Laravel

## Commands

- npm run dev run studio (3001) + site (3000) with the memory adapter
- npm test vitest across packages
- npm run e2e playwright, incl. screenshots of every scene viewpoint
- npm run conformance -- --adapter=supabase|rest --base-url=...
- npm run check (lint + typecheck + test) before every commit
- npm install <pkg> -w packages/<name> add a dependency to one package (declare it there, not only at the root)
