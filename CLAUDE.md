# Site Builder

Builder for 3D/motion marketing sites. A page is either a stack of sections (v1) or a free-form canvas of shapes (v2, in progress). A site is a JSON document (packages/schema).
The builder edits it, the renderer renders it, backends store it via the SDK contract.

Full plan, decisions, phases and exit criteria: docs/PLAN.md, and docs/v2/PLAN.md for phases 6 to 12 (it wins on canvas pages). Read the one that applies before starting a phase.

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

## Git workflow for phase work

Follow the git-workflow skill (Conventional Commits and branch names). A section is one lettered group of steps in docs/phase-N.md. In docs/v2/phase-N.md the whole phase is one section, and the file names its branch.

- Before a section's first step: switch to main, `git pull --ff-only`, then create `feat/phase-<n>-<section-name>`. If the previous section's pull request is still open, say so and wait for the merge.
- Commit each finished step on that branch, only after its check and `npm run check` pass.
- Do not push while any step in the section is unfinished.
- When every step in the section is ticked and committed, without waiting to be asked: run `npm run check`, `npm run format:check` and `npm run build`; fetch, and rebase onto origin/main if it moved; push the branch; open one pull request into main with `gh pr create`, using .github/pull_request_template.md. Tick only the checklist items that were verified. If a check fails, do not push; report it.
- Review fixes go on the same branch while its pull request is open. Never add commits to a branch whose pull request is merged or closed.
- Never approve, merge or enable auto-merge, and never push to main. The user reviews and merges. Force-push only with `--force-with-lease`, and only to the section branch after a rebase.

## Stack

npm workspaces + Turborepo · React Router v8 (framework mode; studio in SPA mode, site prerendered) · React · TypeScript strict
· TanStack Query · shadcn/ui + Tailwind v4 · three.js / React Three Fiber / drei · Lenis + Motion · Zod 4 · Zustand + Immer + zundo · dnd-kit
· Vitest + Playwright + Lighthouse CI · backend: Supabase (the Hono and Laravel reference backends in docs/PLAN.md are dropped)

## Commands

- npm run dev run studio (3001) + site (3000) with the memory adapter
- npm test vitest across packages
- npm run e2e playwright, incl. screenshots of every scene viewpoint
- npm run conformance -- --adapter=supabase|rest --base-url=...
- npm run e2e:supabase studio sign-in specs, studio specs and the gate on local Supabase (npm run start -w backends/supabase first)
- npm run thumbnails regenerate each block's thumbnail.webp and each template's from the built site (run npm run build first)
- npm run template -- --adapter=json-file|rest|supabase --site=<id> --template=<id> load a starter template into a site's draft (--force replaces a non-empty one)
- npm run check (lint + typecheck + test) before every commit
- npm install <pkg> -w packages/<name> add a dependency to one package (declare it there, not only at the root)
