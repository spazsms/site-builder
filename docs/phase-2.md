# Phase 2 work steps

Builder MVP (`apps/studio`), split into small steps. Scope and exit gate come from [PLAN.md](PLAN.md). Read [design/README.md](design/README.md) and look at `docs/design/studio/studio-editor.png` before any screen step.

Exit gate: I can rebuild `templates/demo.json` from scratch in the studio without editing code.

## How to run a step

1. Start a fresh session (`/clear`) and say: "Read docs/phase-2.md and do step N."
2. Do that step only. Use plan mode first for steps 2, 4, 15, 19, 20 and 22.
3. The step is done when its check passes and `npm run check` is green.
4. Tick the box and add one line under "Notes" if a later step needs to know something.
5. After a successful step, run `/graphify . --update` if the code structure changed (files, exports or package dependencies added, removed, moved or renamed). Skip it for docs, copy, styling and small fixes.
6. Claude Code works on the group's local branch and commits each finished step there. When every step in the group is done, it pushes the branch and opens the pull request (see "Git workflow for phase work" in [CLAUDE.md](../CLAUDE.md)). You review and merge it.

## Steps

Each group is one local branch and one pull request. Branch names: `feat/phase-2-<section-name>`.

### A. Data and bridge

| Done | Step | Build                                                                                                                                                              | Check                                                         | Skill                         |
| ---- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- | ----------------------------- |
| [x]  | 1    | `packages/sdk`: add `getDraft` and `saveDraft` (etag, optimistic locking, `ConflictError`) and `me()` to `SiteDataProvider` and the memory adapter                 | Unit tests: save and reload, stale etag rejected              | testing                       |
| [x]  | 2    | `json-file` adapter (Node) and a dev-server plugin serving `GET` and `PUT /draft` with `If-Match` and Problem Details errors; `templates/blank.json`               | Tests on a temp dir: round trip, stale etag gives 412         | api-design, backend-security  |
| [x]  | 3    | `packages/sdk/react`: TanStack Query provider, `useDraft`, `useSaveDraft`, `useMe`, query keys                                                                     | Hook tests with the memory adapter                            | query-handling, hook-building |
| [x]  | 4    | `packages/editor-kit`: typed `postMessage` bridge (Zod-validated messages, origin check) between studio and preview: `doc`, `select`, `scrollTo`, `flags`, `orbit` | Unit tests: bad origin and bad message dropped, round trip ok | frontend-security, testing    |

### B. Studio shell

| Done | Step | Build                                                                                                                                 | Check                                                       | Skill                                 |
| ---- | ---- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------- |
| [x]  | 5    | `apps/studio`: React Router v8 in SPA mode on port 3001, Tailwind and the design tokens, route `clientLoader` prefetching the draft   | `npm run dev` shows the top bar; `npm run build` passes     | project-structure, config-and-secrets |
| [x]  | 6    | The three-pane layout from `studio-editor.png`: 56 px top bar, left, centre, right; wraps below 1130 px and stacks on a phone         | Desktop and mobile screenshots match the design             | component-building, accessibility     |
| [x]  | 7    | Editor store: Zustand + Immer open document, zundo undo and redo, selection (page, section, viewpoint), top bar buttons and shortcuts | Unit tests: undo and redo history, one selection everywhere | state-management                      |

### C. Live preview

| Done | Step | Build                                                                                                                                                      | Check                                                        | Skill              |
| ---- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------ |
| [x]  | 8    | `apps/site` `/preview` route: client-only, `noindex`, renders the document it receives over the bridge with `SiteRenderer`; blocks carry `data-section-id` | Posting a new document changes the page with no reload       | frontend-security  |
| [ ]  | 9    | Studio preview pane: iframe, device switch (1440, 768, 390 px), reduced-motion and no-WebGL toggles, selection outline and label, click to select          | Toggles show the fallbacks; clicking a section selects it    | component-building |
| [ ]  | 10   | Scroll scrubber: one marker per viewpoint, jump to it over the bridge, position text; the preview reports its scroll progress                              | Marker click scrolls the preview; scrubbing moves the marker | hook-building      |

### D. Structure editing

| Done | Step | Build                                                                                                                             | Check                                                  | Skill                       |
| ---- | ---- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | --------------------------- |
| [ ]  | 11   | Left pane: pages list (add, rename, delete, path check) and the section tree with the selected section expanded to its viewpoints | Edits reach the preview; bad or duplicate path refused | component-building          |
| [ ]  | 12   | "Add section" picker: lists the registry, builds default props from the Zod schema, inserts after the selection                   | Every registered block can be added and renders        | add-block, input-validation |
| [ ]  | 13   | Block thumbnails: a Playwright script renders each block's demo content to `thumbnail.webp`; the picker shows them                | Every block has a thumbnail; script is repeatable      | add-block, testing          |
| [ ]  | 14   | Reorder with dnd-kit (pointer and keyboard), duplicate, delete with undo                                                          | Keyboard reorder works and undoes; axe has no errors   | accessibility               |

### E. Inspector

| Done | Step | Build                                                                                                                                                                                                            | Check                                                          | Skill                                |
| ---- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------ |
| [ ]  | 15   | `editor-kit` field generator: Zod schema to controls (text, textarea, number, slider, select, switch, colour, safe URL, asset, lists with add, remove and reorder), inline errors, Content, Scene and Style tabs | Tests per control; an invalid value never reaches the document | input-validation, component-building |
| [ ]  | 16   | Grow the `Inspector` type (tab, control hint, help text, order) and fill it in for every existing block; a test renders every registered block's inspector                                                       | Test over the registry passes; no block shows a raw schema     | add-block                            |
| [ ]  | 17   | Theme panel (colours, fonts, radius, motion level) and page SEO, both live in the preview                                                                                                                        | Changing accent recolours the preview and the studio badge     | component-building                   |

### F. Saving and media

| Done | Step | Build                                                                                                                                                           | Check                                                       | Skill                                    |
| ---- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------- |
| [ ]  | 18   | Autosave every few seconds with the etag, "Saving / Draft saved / Conflict" badge, conflict screen (reload or keep mine), warning on leaving with unsaved edits | Stale etag shows the conflict state; reload keeps the edits | state-management, error-handling-logging |
| [ ]  | 19   | Media library and model upload through the dev plugin: size shown, over-5 MB warning badge, asset picker control, poster image upload                           | Upload a GLB, pick it in `scene.orbit`, model appears       | file-upload-security, accessibility      |

### G. Viewpoints

| Done | Step | Build                                                                                                                                               | Check                                                            | Skill                |
| ---- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------- |
| [ ]  | 20   | Orbit mode: orbit controls inside the preview for scene blocks, and `captureCamera` returning `az`, `polar`, `radius` and `target`                  | Round-trip test: a station, orbited to, captures the same values | scroll-3d-orbit-site |
| [ ]  | 21   | `scene.orbit` viewpoints: Add viewpoint, Recapture from preview, previous and next, viewpoint card (heading, text, side), scrubber and tree in sync | Add three viewpoints by orbiting; the scene shows all three      | scroll-3d-orbit-site |
| [ ]  | 22   | `scene.journey` route points and milestones captured from the camera; `scene.reveal` sections edited with the turn slider (no capture)              | Journey route changes from the preview; reveal turn moves object | scroll-3d-orbit-site |

### H. Roles and gate

| Done | Step | Build                                                                                                                                            | Check                                                          | Skill         |
| ---- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- | ------------- |
| [ ]  | 23   | Role gating from the matrix in PLAN.md: `can(role, permission)` hides or disables theme, publish and editing; viewer is read-only                | Tests per role; viewer cannot change the document              | auth, testing |
| [ ]  | 24   | Studio Playwright specs: add, edit and reorder sections, capture a viewpoint, reload keeps the draft, axe, desktop and phone screenshots; CI job | `npm run e2e` passes with the studio specs                     | testing       |
| [ ]  | 25   | Phase gate: start from `templates/blank.json` and rebuild the demo in the studio with no code edits; compare it with `templates/demo.json`       | Rebuilt document validates and renders; screenshots match demo | testing       |

## Decisions

- Draft storage (to confirm): the studio is a browser SPA, so it cannot write files. The `json-file` adapter runs in Node and a dev-server plugin in `packages/sdk` exposes it as `GET` and `PUT /draft` in the shape of the Phase 3 REST contract (etag in `If-Match`, Problem Details errors). The studio talks to it through an SDK client, never through `fetch` in the app. The Phase 3 `rest` adapter reuses that client.
- Media (to confirm): the asset pipeline is Phase 4. In Phase 2 an upload is stored as sent, with its size and an over-5 MB warning. No compression, no generated poster; the admin uploads a poster image.
- Publish: the button is shown and disabled until Phase 4. Role gating (step 23) uses the role from `me()`; the json-file adapter returns `owner`.
- Preview: a client-only route in `apps/site`, because the preview must use the same renderer and registry as the published page. The public build must not list it for crawlers.
- Scrubber and viewpoints exist for `scene.orbit` and `scene.journey`. `scene.reveal` has no camera, so it gets a turn slider, not capture.
- No `schemaVersion` bump expected: the document shape does not change. If a step needs one, add a migration and a test (CLAUDE.md).
- The new libraries (TanStack Query, Zustand, Immer, zundo, dnd-kit) are pinned to the latest stable when first installed. Record the versions here: @tanstack/react-query 5.108.5, zustand 5.1.0, immer 11.2.14, zundo 2.3.0, lucide-react 1.88.0.
- Not in these steps, to confirm: the Phase 2 library blocks in PLAN.md (`scene.exploded`, `scene.viewer`, `scene.sequence`, `hero.video`, `motion.stack`, `motion.hscroll`, `media.lottie`, `media.rive`, `content.testimonials`). The Phase 2 prompt and the exit gate do not need them. Add a section I after the gate if you want them in this phase.
- No GSAP.

## Notes

- Step 1: `getDraft(siteId)` returns `{ doc, etag }`; `saveDraft(siteId, doc, etag)` throws `ConflictError` on a stale etag and a ZodError on an invalid document or one for another site. Unknown sites throw `NotFoundError`. `me()` returns `{ user, role }` or null. Memory etags are a counter; a draft starts as a copy of the published document.
- Step 2: Node-only code is in `@site-builder/sdk/node`: `createJsonFileProvider({ dir, documents })` (drafts in `<dir>/<siteId>.draft.json`, etag is a content hash), `createSiteDataMiddleware(provider, { base })` (step 5 dropped the `siteDataPlugin` wrapper). Routes under `base` (default `/api`): `GET` and `PUT /sites/:id/draft` (`ETag` and `If-Match`, 428 without it, 412 stale, 422 with `errors: [{ pointer, detail }]`, 413 over 5 MB, 415 not JSON) and `GET /me`. `templates/blank.json` is site `site_blank`, one empty page.
- Step 3: `@site-builder/sdk/react` exports `SiteDataRoot` (props `provider`, optional `client`), `useDraft(siteId)`, `useSaveDraft(siteId)` (`mutateAsync({ doc, etag })`; success writes `{ doc, etag }` to the cache, `ConflictError` leaves it), `useMe()`, `siteKeys`, `draftOptions(provider, siteId)` and `meOptions(provider)` for route `clientLoader`s, and `createQueryClient()` to share one client with them. The draft query never goes stale or refetches on focus: the editor store owns the open document. In tests, assert cache changes inside `waitFor`. @tanstack/react-query is pinned at 5.108.5.
- Step 4: `@site-builder/editor-kit` exports `connectHost({ iframe, previewOrigin, onMessage })` (studio) and `connectPreview({ hostOrigin, onMessage })` (preview); both return `{ send, close }`. Studio sends `doc`, `select`, `scrollTo` (`sectionId`, `progress` 0-1), `flags` (`reducedMotion`, `noWebgl`) and `orbit` (`sectionId` or null); the preview sends `ready` (studio then answers with `doc`, `flags`, `select`) and `select` (a click). Every message sits in `{ channel: "site-builder", message }`. A message is dropped unless its origin equals the exact origin given, its source is the peer window, and Zod accepts it. Origins must be exact (`*` throws), so steps 5 and 8 need both ports in config (3001 studio, 3000 site). Steps 10 and 20 extend the schemas in `messages.ts` with the scroll report and camera capture.
- Step 5: `apps/studio` runs on 3001 (SPA mode, `ssr: false`; the build is `build/client/index.html`). `vite.config.ts` serves `/api` in dev from `.data/` (gitignored), starting from `templates/blank.json`, by loading `@site-builder/sdk/node` with `server.ssrLoadModule`: the config loader runs workspace packages natively and cannot resolve their extensionless TypeScript imports, so never import them at the top of `vite.config.ts`. The SDK gained `createRestProvider({ baseUrl })` (browser-safe, maps 412 to `ConflictError`, 404 to `NotFoundError`, anything else to `ApiError`) and the middleware gained `GET /sites/:id/published`. `app/lib/data.ts` exports the shared `provider`, `queryClient` and `SITE_ID` (`site_blank`); a route `clientLoader` calls `queryClient.ensureQueryData(draftOptions(provider, SITE_ID))`. Tokens are on shadcn's variable names in `app/app.css` `:root`, plus `selection-*`, `success-*` and `preview` colours (`bg-selection`, `bg-selection-tint`, `bg-preview`, and so on). `Badge`, `Avatar` and `Tooltip` were added to `packages/ui`. `TooltipProvider` is in the root. The top bar has no draft status badge (step 18) and its undo, redo, Preview and Publish buttons are disabled until their steps; the site name is plain text, not a dropdown (one site per install). The first dev load can log a Vite "Outdated Optimize Dep" 504 once while it optimises; reload. Studio tests use jsdom, a separate `vitest.config.ts` (the React Router plugin cannot run under Vitest) and `afterEach(cleanup)`. Inter is not loaded yet.
- Step 6: `EditorLayout` (`apps/studio/app/components/editor-layout.tsx`) takes `top`, `left`, `centre`, `right` slots and renders `<nav aria-label="Pages and sections">` (248 px min), `<main>` (560 px min, grow 999, `bg-preview`, holds a screen-reader-only h1) and `<aside aria-label="Section settings">` (320 px min). The row wraps below about 1130 px and the panes stack in that order on a phone; checked with Playwright geometry at 1440 (248 / 871 / 320 px wide, 56 px top bar), 1000 and 390 px with no horizontal scroll. The top bar is `min-h-14` and wraps on a phone. The panes are empty shells: steps 9, 11 and 15 fill them. Panes own their own padding, except the preview, which has none.
- Step 7: `useEditor` (`apps/studio/app/lib/editor-store.ts`) is the one store: `doc` (the open copy), `selection` (`pageId`, `sectionId`, `viewpoint` index), and actions `open(doc)`, `edit(draft => { ... })` (an Immer recipe, one undo step), `undo`, `redo`, `selectPage`, `selectSection`, `selectViewpoint`. Read it with selectors (`useEditor(s => s.selection.sectionId)`); `useCanUndo` and `useCanRedo` read zundo's history. History holds `doc` only (selection changes are not steps, limit 100). After an edit, undo or redo the selection is reconciled: a removed section clears it, a removed page falls back to the first page; selecting an unknown page or section is ignored. `viewpoint` is not bounds-checked: its meaning depends on the block (step 21). The route `clientLoader` opens the draft into the store once (it does not reopen over unsaved edits); step 18 must write saved etags back through `useSaveDraft`, not through the store. Every edit is its own undo step, so typing makes many: coalesce with zundo's `handleSet` in step 15. `useEditorShortcuts` binds Ctrl or Cmd+Z, Shift+Ctrl or Cmd+Z and Ctrl+Y, and skips inputs, textareas and selects. Store actions are declared as properties (`undo: () => void`), not methods, to satisfy `unbound-method`. The store is a module singleton: reset it in tests with `open()`.
- Step 8: `apps/site` has a client-only `/preview` route (`app/routes/preview.tsx`, before the splat in `routes.ts`, `noindex, nofollow`, also prerendered as an empty shell so the static build serves it). It renders nothing until the studio answers its `ready` with a `doc`, then draws the page that holds the selected section (else the first page): a `page` message is needed in step 11 to show another page. The studio origin is `STUDIO_ORIGIN` (`app/lib/preview-config.ts`, env `VITE_STUDIO_ORIGIN`, default `http://localhost:3001`). The shared block registry moved to `app/lib/registry.ts`. Every block root element (and its fallback) now has `data-section-id`; `packages/blocks/section-id.test.tsx` checks every block in the demo. The preview ignores the `flags`, `scrollTo` and `orbit` messages and does not send `select` on click yet: step 9 and 10 add that. Proved with Playwright (studio origin page embedding the iframe, two `doc` posts, same frame, no reload); there is no unit test for the route because jsdom has no parent window for the bridge's source check.
