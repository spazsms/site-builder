# Phase 1 work steps

Renderer and 3D blocks, split into small steps. Scope and exit gate come from [PLAN.md](PLAN.md).

## How to run a step

1. Start a fresh session (`/clear`) and say: "Read docs/phase-1.md and do step N."
2. Do that step only. Use plan mode first for steps 2, 10, 12, 13, 15 and 16.
3. The step is done when its check passes and `npm run check` is green.
4. Tick the box and add one line under "Notes" if a later step needs to know something.
5. After a successful step, run `/graphify . --update` if the code structure changed (files, exports or package dependencies added, removed, moved or renamed). Skip it for docs, copy, styling and small fixes.
6. Claude Code works on the group's local branch and commits each finished step there. When every step in the group is done, it pushes the branch and opens the pull request (see "Git workflow for phase work" in [CLAUDE.md](../CLAUDE.md)). You review and merge it.

## Steps

Each group is one local branch and one pull request.

### A. Foundations

| Done | Step | Build                                                                                                        | Check                                         | Skill              |
| ---- | ---- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------- | ------------------ |
| [x]  | 1    | `packages/sdk`: `SiteDataProvider` with `getPublishedSite` only, plus a memory adapter that runs `migrate()` | Unit tests load `templates/demo.json`         | testing            |
| [x]  | 2    | `packages/renderer` core: block registry, `SiteRenderer`, `ThemeProvider`, asset context, `UnknownBlock`     | Unknown type or bad props shows a placeholder | component-building |
| [x]  | 3    | `apps/site`: React Router, prerendered, serving the demo through the memory adapter on port 3000             | `npm run build` prerenders all 3 pages        | project-structure  |
| [x]  | 4    | `packages/ui`: Tailwind v4, shadcn, `theme.css` mapping site tokens to shadcn variables                      | Demo theme colours show on the site           | component-building |

### B. Content blocks

| Done | Step | Build                                                                        | Check                                   | Skill         |
| ---- | ---- | ---------------------------------------------------------------------------- | --------------------------------------- | ------------- |
| [x]  | 5    | The `add-block` skill, proven by building `content.nav` and `content.footer` | Block tests pass, both render           | accessibility |
| [x]  | 6    | `content.hero`, `content.features`, `content.cta`, with demo copy            | Block tests pass, sections render       | add-block     |
| [x]  | 7    | `content.specs`, `content.pricing`, `content.faq`, with demo copy            | Block tests pass, FAQ works by keyboard | add-block     |

### C. Scroll and motion

| Done | Step | Build                                                                                                  | Check                                    | Skill         |
| ---- | ---- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------- | ------------- |
| [x]  | 8    | `packages/renderer/scroll`: `keyframes`, smoothstep, `useScrollProgress` (ref, no per-frame re-render) | Unit tests for holds and edges           | hook-building |
| [x]  | 9    | Lenis, motion level, reduced motion, device tier                                                       | Reduced motion snaps to nearest keyframe | accessibility |
| [x]  | 10   | `motion.*` blocks (split text, marquee, counters) and `hero.parallax`                                  | Block tests pass, added to the demo      | add-block     |

### D. 3D and first scene

| Done | Step | Build                                                                                                                   | Check                                    | Skill                |
| ---- | ---- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------- |
| [x]  | 11   | Placeholder drone GLB script, and the `packages/three-kit` loader and normaliser                                        | GLB under 5 MB with named meshes         | scroll-3d-orbit-site |
| [x]  | 12   | `three-kit`: one shared Canvas using drei `View`, damping, camera rigs                                                  | One WebGL context, rig tests pass        | scroll-3d-orbit-site |
| [x]  | 13   | `scene.orbit` with poster and no-WebGL / reduced-motion fallback                                                        | All 6 stations look right in the browser | scroll-3d-orbit-site |
| [x]  | 14   | Playwright: viewpoint screenshots (desktop, mobile), axe, no-WebGL, reduced motion; CI e2e job that uploads screenshots | `npm run e2e` passes                     | testing              |

### E. Remaining scenes and gate

| Done | Step | Build                                                             | Check                                 | Skill                    |
| ---- | ---- | ----------------------------------------------------------------- | ------------------------------------- | ------------------------ |
| [x]  | 15   | `scene.journey` (CatmullRom route), added to the demo and e2e     | Screenshots and fallbacks pass        | scroll-3d-orbit-site     |
| [x]  | 16   | `scene.reveal` (text behind object), added to the demo and e2e    | Screenshots and fallbacks pass        | scroll-3d-orbit-site     |
| [x]  | 17   | Phase gate: every viewpoint reviewed, initial JS and LCP measured | JS under 200 KB gzip, LCP under 2.5 s | performance-optimization |

## Decisions

- Demo model (confirmed 2026-12-06): a script builds a drone GLB from primitives with named meshes (body, arms, rotors, gimbal, battery). Build geometry with three.js and write it with `@gltf-transform/core`, because three's `GLTFExporter` needs browser APIs. The poster is a Playwright `.jpg` screenshot, so update the poster path in `demo.json`.
- `form.contact` belongs to Phase 3 and renders as `UnknownBlock` until then.
- Block thumbnails and inspector controls beyond a minimal `inspector.ts` wait for Phase 2.
- No `schemaVersion` bump: block props are validated per block.
- No GSAP.

## Versions (checked 2026-11-29)

react 19.3 · react-router and @react-router/dev 8.5.3 (peer typescript ^6, vite ^7 or ^8) · vite 8.4 · three 0.187 · @react-three/fiber 9.8.2 (peer react <19.4) · drei 10.7.9 · lenis 1.3.29 · motion 14.14 · tailwindcss 4.3.5 · shadcn 4.23 · @playwright/test 1.65 · @gltf-transform/core 4.5

## Notes

- Step 1: `createMemoryProvider([json])` from `@site-builder/sdk` takes raw documents and throws on an invalid one. Step 3 imports `templates/demo.json` and reads site id `site_kestrel`.
- Step 2: a block is `defineBlock({ type, schema, component })`; the component gets `{ id, props }` and renders its own semantic element. `SiteRenderer` takes `doc`, `page` and `createRegistry([...])`. No `<main>` landmark yet (decide in step 5).
- Step 3: the registry lives in `apps/site/app/routes/page.tsx`; register new blocks there. Loaders run only at build time. `npm run lint` runs React Router typegen first.
- Step 4: add components with `npx shadcn@4.24.1 add <name>` inside `packages/ui`, then check `package.json` there: the CLI left out `class-variance-authority` and did not pin versions. `cn` comes from shadcn's `cn` package. A new package with Tailwind classes needs an `@source` line in `apps/site/app/app.css`. Manrope and Inter are not loaded yet.
- Step 5: blocks ship from `@site-builder/blocks` (`blocks` array); follow the `add-block` skill. `SiteRenderer` renders `<main id="main-content">`, and blocks with `outsideMain` sit outside it. The nav holds the skip link. `/specs` and `/contact` have no sections yet.
- Step 6: content blocks share `Section` (labelled region with h2) and `Actions` (button links) in `packages/blocks`; tests use `renderDemo(type)`. The hero holds the page's h1.
- Step 7: the FAQ uses native `<details>`, so it works with no script. Prices and specs in the demo are labelled as examples.
- Step 8: `keyframes(progress, frames, { hold, ease })` returns `{ pose, index }`; `useScrollProgress(trackRef, onProgress)` returns a ref and never re-renders. Hook tests use jsdom via `// @vitest-environment jsdom`.
- Step 9: blocks read `useMotionLevel()` (reduced motion forces `off`) and pass `snap: level === "off"` to `keyframes`. `useDeviceTier()` returns `full`, `light` or `static` (`static` while prerendering). Lenis loads lazily at the `full` level only; an app imports `@site-builder/renderer/styles.css`.
- Step 10: `useReveal` in `packages/blocks` runs Motion (14.14.0, loaded lazily) once on scroll into view and leaves on-screen content alone. The marquee moves only at the `full` level. `hero.parallax` writes `--p`, `--mx` and `--my` to its sticky stage. An app imports `@site-builder/blocks/styles.css`. `content.hero` now sits on `/contact`.
- Step 11: `npm run build:drone -w packages/three-kit` regenerates `apps/site/public/assets/kestrel.glb`; update the asset's `bytes` in `demo.json` (a test checks it). Mesh names: body, arms, rotors, gimbal, battery. Front is +Z. `loadModel(url)` returns a group centred on the origin with a diagonal of 4 (`MODEL_SIZE`). No compression decoders yet.
- Step 12: put a `SceneView` in a section and a drei camera plus `OrbitRig`, `Model` and `StudioLight` inside it. All views share one fixed canvas at `z-index: 10`, so text goes above it. Import `three-kit` lazily (browser only), and pass data as props: React context does not cross into the scene.
- Step 13: `scene.orbit` fetches `three-kit` with `lazy()` once the section is within a screen of view, and shows each card by setting `data-active` on the DOM. The stage sits at `z-20`, above the shared canvas. `three-kit` has no Tailwind scan, so size its elements with inline styles. `npm run poster` (after `npm run build`, then build again) rewrites `kestrel-poster.jpg`; it needs Chromium: `npx playwright install --only-shell chromium`. `allowImportingTsExtensions` now lives in `tsconfig.base.json`. Initial JS is about 162 KB gzip.
- Step 14: `npm run e2e` builds, serves `apps/site/build/client` with `e2e/serve.ts` and runs desktop and phone projects with software WebGL (SwiftShader). Station screenshots go to `e2e/screenshots/` (ignored by git; CI uploads them as `e2e-screenshots`). Run `npx playwright install --only-shell chromium` once. The CI `e2e` job is separate from `check`: add it to the branch rule if you want it required. Journey and reveal scenes (steps 15-16) add their own specs.
- Step 15: `scene.journey` props are `route` (2-16 points the curve passes through), `milestones` (`at` 0-1, strictly ascending, each with a card) and a chase `camera` (`back`, `up`). Pieces shared by the scroll scene blocks live in `packages/blocks/scene-shared.tsx` (`Card`, `lazyScene`, `useNear`, `pixelRatio`, `STEP`, `NEAR`): use them for `scene.reveal`. The scene fades its fog to the page's computed `background-color`. `watchErrors` moved to `e2e/site.ts`. Two scenes on one page still share one WebGL context (tested). Initial JS is about 165 KB gzip. Banking on turns and a route line that fills in were left out.
- Step 16: `scene.reveal` props are `sections` (up to 6, each a giant `heading` of 24 characters or fewer, `align`, cumulative `turn` in degrees, `tone` of `default` or `accent`) and `cover` (scale at which the object fills the screen, default 3.4). The headlines are DOM under the shared canvas (the stage has no z-index), so the object draws over them. The object passes through a cover pose between sections and the headline swaps halfway through it; under reduced motion it cuts with no cover. On narrow screens the object shrinks and sits below the headline. The block counts its moves itself so `three-kit` stays out of the first load. Initial JS is about 160 KB gzip.
- Step 17: `e2e/perf.spec.ts` checks initial JS (160.5 KB gzip, 7 files) and, on the phone project with Lighthouse's mobile throttling (4x CPU, 1.6 Mbps, 150 ms), LCP (0.5 to 1.3 s across runs) and CLS (0.000). `e2e/serve.ts` now gzips text files, as a host would. This is not Lighthouse CI yet: add that in Phase 5 with `release-check`. All 28 viewpoint screenshots (desktop and phone) were reviewed. One thing to polish later: in the journey's third milestone the landing pad looks like it floats above the object, because it sits on the floor far ahead.
