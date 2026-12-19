# 3D Website Template Builder: Technical Plan

Nov 27, 2026 · exported from the plan doc (diagrams converted to text)

## Summary

We build a **section-based website builder** whose output is a modern, 3D-and-motion-heavy marketing site, and whose data layer sits behind a published API contract so any backend can power it. An admin uploads a 3D model, picks a scroll mode (orbit, journey, text-behind reveal, exploded view), arranges sections, edits copy and theme, previews on desktop and mobile, and publishes.

The core idea: **a site is a JSON document**. The builder edits that document, the renderer turns it into pages, and a backend only has to store and serve it. That one decision is what makes the project backend-agnostic and SaaS-ready.

**Goals for v1**

- A renderer with a library of 3D, motion and standard sections, driven entirely by a validated site schema
- An admin builder: section tree, live preview, auto-generated settings panels, 3D viewpoint capture, model upload
- A backend contract (OpenAPI + TypeScript SDK) with a conformance test suite and a reference backend (Supabase)
- Roles and permissions (owner, admin, editor, viewer), drafts, version history, publish and rollback
- Static export, so a published site can be served by any web server or framework

**Not in v1** (designed for, built later): multi-tenant workspaces, billing, custom domains, a template marketplace. Free-form canvas editing was also left out of v1; it is planned as v2 in [v2/PLAN.md](v2/PLAN.md).

## Decisions to confirm

The plan below assumes the recommended option in each row. Changing one changes the phases it touches, so settle these before Phase 0.

| Decision                | Recommended                                                                                            | Alternative                    | Why the recommendation                                                                                                                                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product shape           | One site per install with an admin panel, data model tenant-ready                                      | Multi-tenant SaaS from day one | Ships months sooner; a `workspaceId` on every record makes the SaaS step a feature, not a rewrite                                                                                                                                             |
| Editing model           | Section-based (stack and configure sections) in v1; free-form canvas pages next to section pages in v2 | Sections only                  | Sections keep a site well designed and responsive. The owner added the canvas on 2026-12-19, after v1 shipped. Its cost is that a layout can look poor on a phone, so the narrow layout is automatic and tested: see [v2/PLAN.md](v2/PLAN.md) |
| Frontend                | React Router v8 (framework mode) + React + TypeScript + TanStack Query + shadcn/ui                     | Next.js (App Router)           | Vite-based and runtime-agnostic: the studio ships as static SPA files any backend can serve, public pages prerender for SEO, and TanStack Query handles the studio's caching and autosave                                                     |
| First reference backend | Supabase (Postgres, auth, storage)                                                                     | Node (Hono) + Postgres         | Fastest path to real auth, storage and data. The Hono and Laravel reference APIs were dropped on 2026-12-09: the contract and the conformance suite prove portability, and Supabase is the one reference backend                              |
| Hosting                 | Vercel or Netlify for apps; static export anywhere                                                     | Self-hosted Docker             | Zero-ops start; Docker images come with the reference API. Note: Vercel's free Hobby plan is non-commercial only                                                                                                                              |
| 3D assets for demos     | Placeholder models built in code + CC0 assets                                                          | Bought or commissioned models  | No licensing risk in templates                                                                                                                                                                                                                |

## Product scope

Four roles cover v1. Permissions are checked on the server by the backend; the builder only hides what a role can't do.

| Permission                                | Owner | Admin            | Editor | Viewer |
| ----------------------------------------- | ----- | ---------------- | ------ | ------ |
| View drafts and preview                   | Yes   | Yes              | Yes    | Yes    |
| Edit copy, images, section settings       | Yes   | Yes              | Yes    | No     |
| Add, remove, reorder sections and pages   | Yes   | Yes              | Yes    | No     |
| Upload and replace 3D models and media    | Yes   | Yes              | Yes    | No     |
| Draw and edit shapes and modals (v2)      | Yes   | Yes              | Yes    | No     |
| Ask Claude to fill a shape (v2)           | Yes   | Yes              | Yes    | No     |
| Change theme, fonts, global settings, SEO | Yes   | Yes              | No     | No     |
| Publish and roll back                     | Yes   | Yes              | No     | No     |
| Manage users and roles                    | Yes   | Yes (not owners) | No     | No     |
| Connect backend, domains, delete site     | Yes   | No               | No     | No     |

**What the admin can do**

- Set the theme as design tokens: colours, fonts, radius, spacing, motion intensity (off / subtle / full)
- Build pages from the section library and reorder them by drag and drop
- Upload a model, pick a scroll mode and set viewpoints by orbiting the model in the preview and clicking _Add viewpoint_
- Manage a media library (models, images, video, Lottie files) with automatic optimisation
- Preview on desktop, tablet and phone, with reduced-motion and no-WebGL previews
- Publish, see version history, roll back; view form submissions

**What visitors get**

- Fast first paint: copy and layout render before any 3D loads
- The full experience on capable devices, a lighter one on low-end phones, a static fallback without WebGL
- Reduced-motion support and readable, indexable text everywhere

## Architecture

Four layers, with dependencies pointing down only. Swapping the backend means swapping one adapter; the apps and blocks never change. Apps reach data only through the SDK, so any backend can plug in.

```
┌──────────────────────────────┐     ┌──────────────────────────────┐
│ Studio (admin builder)       │     │ Public site                  │
│ edit sections, theme, models │     │ renders the published doc    │
│ live preview, viewpoints     │     │ prerendered / static export  │
└──────────────┬───────────────┘     └──────────────┬───────────────┘
               │ uses                               │ uses
┌──────────────▼────────────────────────────────────▼───────────────┐
│ Shared packages                                                   │
│  Schema (Zod site doc,     Renderer + blocks (3D     SDK          │
│  block types, migrations)  scenes, motion, sections) (SiteData-   │
│                                                      Provider:    │
│                                                      only door    │
│                                                      to data)     │
└──────────────────────────────────────────────────────┬────────────┘
                                                       │ picks one adapter
┌──────────────────────────────────────────────────────▼────────────┐
│ Adapters:  Memory / JSON file    REST (any OpenAPI    Supabase    │
│            (local dev, tests)    backend)             (hosted)    │
└───────────────────────────────────┬────────────────────┬──────────┘
                                    │ OpenAPI contract   │ supabase-js
┌──────────────────┐   on upload   ┌▼──────────────────┐ ┌▼──────────────────┐
│ Asset pipeline   │◄──────────────│ Your backend      │ │ Supabase project  │
│ validate,        │               │ Any server that   │ │ Postgres + RLS,   │
│ compress, poster │               │ follows the spec  │ │ Auth, Storage     │
└──────────────────┘               └───────────────────┘ └───────────────────┘
```

The studio and the public site share the same renderer, so the preview is exactly the published page. Uploads go straight to storage, then the backend hands the file to the asset pipeline to be optimised.

## Tech stack

Pin exact versions at kickoff (latest stable) and let Dependabot propose upgrades (majors are held back and taken on purpose); the 3D and animation libraries change often. Every dependency is open source (MIT, Apache 2.0 or similar), so the builder can be sold without licence fees.

| Layer                     | Choice                                                                                                                                           | Why                                                                                                                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Monorepo                  | npm workspaces + Turborepo                                                                                                                       | Shared packages (schema, renderer, SDK) used by several apps, cached builds; local packages listed as "*" in package.json, one workspace targeted with -w                                                                            |
| Language                  | TypeScript (strict)                                                                                                                              | The site schema's types flow from backend contract to inspector panels                                                                                                                                                               |
| Apps                      | React Router v8 framework mode, React, Vite                                                                                                      | Studio in SPA mode, public site prerendered; output is static files or a server on any JS runtime                                                                                                                                    |
| UI components and styling | shadcn/ui (Radix primitives) on Tailwind CSS v4                                                                                                  | Accessible components copied into the repo and fully ours; shadcn's CSS variables (--background, --primary, --radius) double as each site's theme tokens, so the theme editor restyles studio previews and content blocks at runtime |
| 3D                        | three.js via React Three Fiber + drei                                                                                                            | Declarative scenes, GLTF loading, environment lighting, helpers                                                                                                                                                                      |
| Scroll and motion         | Own scroll engine (CSS sticky pinning + scroll progress) on Lenis smooth scroll                                                                  | Pinned, scrubbed scenes with no licence strings: GSAP's free licence excludes no-code visual animation builders that compete with Webflow, which this product is                                                                     |
| UI motion                 | Motion (formerly Framer Motion), CSS scroll-driven animations, View Transitions API                                                              | Text reveals, counters, springs and gestures (MIT); native APIs as progressive enhancement                                                                                                                                           |
| Vector animation          | Lottie (lottie-web) and Rive                                                                                                                     | Designer-made animations as blocks                                                                                                                                                                                                   |
| Schema and validation     | Zod 4, with its built-in JSON Schema export (OpenAPI 3.0 target)                                                                                 | One source of truth for types, validation, docs and generated forms                                                                                                                                                                  |
| Builder state             | TanStack Query for server data (drafts, assets, versions); Zustand + Immer for the open document, zundo for undo/redo, dnd-kit for drag and drop | Simple, fast, well-suited to a document editor                                                                                                                                                                                       |
| 3D asset pipeline         | glTF Transform (Meshopt/Draco, KTX2/WebP textures)                                                                                               | Compress uploads to web budgets automatically                                                                                                                                                                                        |
| Testing                   | Vitest, Playwright (with screenshot checks), Lighthouse CI                                                                                       | Unit, end-to-end, visual and performance gates                                                                                                                                                                                       |
| Reference backends        | Supabase adapter (the reference backend); any REST server built from the contract (the Hono and Laravel references were dropped on 2026-12-09)   | Hosted Supabase, or any server that passes the same conformance suite                                                                                                                                                                |

## Site schema

Every site is one versioned JSON document, defined in Zod in `packages/schema`. The builder writes it, the renderer reads it, the backend stores it as an opaque blob plus a few indexed fields. Each block type registers its own props schema, so adding a block never touches the backend.

```json
{
  "schemaVersion": 1,
  "site": { "id": "site_123", "workspaceId": "ws_1", "name": "Kestrel", "locale": "en" },
  "theme": {
    "colors": { "bg": "#131415", "ink": "#f1efea", "accent": "#ff4a3d" },
    "fonts": { "heading": "Manrope", "body": "Inter" },
    "radius": 16,
    "motion": "full"
  },
  "pages": [
    {
      "id": "home",
      "path": "/",
      "seo": { "title": "Kestrel", "description": "…" },
      "sections": [
        {
          "id": "s1",
          "type": "scene.orbit",
          "props": {
            "model": { "assetId": "ast_9" },
            "stations": [
              {
                "az": -35,
                "polar": 68,
                "radius": 10,
                "target": [0, 0.05, 0],
                "side": "left",
                "heading": "Walk all the way around it",
                "body": "…"
              }
            ]
          }
        },
        { "id": "s2", "type": "content.features", "props": { "items": [] } },
        { "id": "s3", "type": "form.contact", "props": { "formId": "contact" } }
      ]
    }
  ],
  "assets": {
    "ast_9": { "kind": "model", "url": "…/model.glb", "poster": "…/poster.webp", "bytes": 3400000 }
  }
}
```

Rules:

- **Section = `type` + `props`.** `type` names a registered block; `props` must pass that block's Zod schema. Unknown types render a harmless placeholder instead of crashing.
- **Assets are referenced by id**, never by raw URL in props, so storage can move without editing sites.
- **`schemaVersion` + migrations.** Every breaking change ships a migration function in `packages/schema/migrations`; the SDK upgrades documents on read.
- **Draft and published are two copies** of the same document; publishing snapshots the draft into an immutable version.

## Backend-ready contract

"Backend-ready" means three concrete things: the frontend never talks to a database directly, every data call goes through one TypeScript interface, and any backend that implements the published OpenAPI spec and passes the conformance suite is supported.

**1. The adapter interface** (`packages/sdk`), the only thing the apps import for data:

```ts
export interface SiteDataProvider {
  getPublishedSite(siteId: string): Promise<SiteDocument>;
  getDraft(siteId: string): Promise<{ doc: SiteDocument; etag: string }>;
  saveDraft(siteId: string, doc: SiteDocument, etag: string): Promise<{ etag: string }>; // optimistic locking
  publish(siteId: string, note?: string): Promise<Version>;
  listVersions(siteId: string): Promise<Version[]>;
  rollback(siteId: string, versionId: string): Promise<Version>;
  createUpload(siteId: string, file: UploadIntent): Promise<SignedUpload>; // direct-to-storage
  completeUpload(siteId: string, uploadId: string): Promise<Asset>; // triggers optimisation
  listAssets(siteId: string): Promise<Asset[]>;
  submitForm(siteId: string, formId: string, data: Record<string, unknown>): Promise<void>;
  me(): Promise<{ user: User; role: Role } | null>;
  listMembers(siteId: string): Promise<Member[]>;
  setRole(siteId: string, userId: string, role: Role): Promise<void>;
}
```

**2. The REST contract** (`packages/contract/openapi.yaml`), generated from the same Zod schemas:

| Method    | Path                                                             | Role needed          |
| --------- | ---------------------------------------------------------------- | -------------------- |
| GET       | `/sites/{id}/published`                                          | Public               |
| GET / PUT | `/sites/{id}/draft` (PUT needs `If-Match` etag)                  | Viewer / Editor      |
| POST      | `/sites/{id}/publish`                                            | Admin                |
| GET       | `/sites/{id}/versions`                                           | Viewer               |
| POST      | `/sites/{id}/versions/{versionId}/rollback`                      | Admin                |
| POST      | `/sites/{id}/uploads`, `/sites/{id}/uploads/{uploadId}/complete` | Editor               |
| GET       | `/sites/{id}/assets`                                             | Viewer               |
| POST      | `/sites/{id}/forms/{formId}/submissions`                         | Public, rate-limited |
| GET       | `/me`                                                            | Signed in            |
| GET / PUT | `/sites/{id}/members`, `/sites/{id}/members/{userId}`            | Admin                |

**3. Adapters that ship with the repo**

| Adapter                | Use                                                                         |
| ---------------------- | --------------------------------------------------------------------------- |
| `memory` / `json-file` | Local development and tests, no backend needed                              |
| `rest`                 | Any backend implementing the OpenAPI spec: Laravel, Django, Rails, .NET, Go |
| `supabase`             | Reference hosted backend (Postgres + row-level security, Auth, Storage)     |

The **conformance suite** (`packages/contract/conformance`) runs the same tests against any adapter or base URL: save and reload a draft, reject a stale etag, block an editor from publishing, roll back, upload and optimise a model. A backend is "supported" when it passes. Teams on other stacks generate a server stub from the OpenAPI file and work until the suite is green.

**4. Laravel and other non-Node backends.** Any framework that speaks HTTP is supported: generate a server stub from `openapi.yaml`, implement it, run the conformance suite against its base URL. The project ships no Laravel backend (it was dropped on 2026-12-09); this is the sketch an implementer would follow:

| Contract piece      | Laravel implementation                                                                 |
| ------------------- | -------------------------------------------------------------------------------------- |
| Endpoints           | `routes/api.php` + controllers, starting from an OpenAPI Generator stub                |
| Site document       | `sites` table with JSON `draft` and `published` columns; `versions` table of snapshots |
| Roles               | Policies / Gates checked in every action                                               |
| Sign-in             | Sanctum (SPA cookie auth or API tokens)                                                |
| Draft conflicts     | `ETag` on GET; `PUT` with a stale `If-Match` returns 412                               |
| Uploads             | S3 / R2 disk issuing presigned upload URLs                                             |
| Document validation | The exported JSON Schema, checked with a PHP JSON Schema validator                     |
| Model optimisation  | Queue job posts the file to the asset-pipeline service                                 |
| Studio hosting      | Static SPA files in `public/` or on a CDN                                              |

**Contract additions that make this work for every stack:**

- **Asset pipeline as a service.** glTF Transform is a JavaScript library, so the pipeline also ships as a Docker image with one HTTP endpoint (send a model, get the optimised file and poster back). PHP, Python or Go backends call it from a queue job.
- **Pluggable auth in the `rest` adapter:** cookie + CSRF (Sanctum, Django sessions), bearer token, or a custom header, chosen by config, so no backend needs its own adapter.
- **One error format:** Problem Details (RFC 9457) with a documented shape for field validation errors, so a Laravel 422 and a Django 400 look the same to the studio.
- **Test reset hook:** a `POST /__test/reset` endpoint (or a documented seed command) enabled only in test environments, so the conformance suite runs repeatably against any backend.

## Section and block library

The library is the product. Each block is a self-contained folder, so blocks can be added without touching the builder or backend:

```
packages/blocks/scene-orbit/
├── schema.ts       Zod props schema + defaults
├── Block.tsx       the renderer component (lazy-loads 3D)
├── inspector.ts    panel layout, labels, custom controls
├── fallback.tsx    no-WebGL / reduced-motion version
├── thumbnail.webp  shown in the "Add section" picker
└── block.test.tsx  schema + render tests
```

| Block                                                          | Type id                          | Built with                        | Phase |
| -------------------------------------------------------------- | -------------------------------- | --------------------------------- | ----- |
| Orbit showcase (camera circles the object, text at viewpoints) | `scene.orbit`                    | R3F + scroll engine               | 1     |
| Journey (object travels a route to a destination)              | `scene.journey`                  | R3F, CatmullRom curve             | 1     |
| Text-behind reveal (object covers giant text between sections) | `scene.reveal`                   | R3F + scroll engine keyframes     | 1     |
| Exploded view (parts separate and reassemble)                  | `scene.exploded`                 | R3F, named meshes                 | 2     |
| Model viewer (drag to rotate, AR on phones)                    | `scene.viewer`                   | model-viewer                      | 2     |
| Image-sequence scrub (pre-rendered frames)                     | `scene.sequence`                 | Canvas 2D                         | 2     |
| Layered parallax hero                                          | `hero.parallax`                  | CSS transforms + pointer          | 1     |
| Video hero with scroll scrub                                   | `hero.video`                     | Video + scroll engine             | 2     |
| Split-text reveal, marquee, counters                           | `motion.*`                       | Motion                            | 1     |
| Sticky stacking cards, horizontal scroll gallery               | `motion.stack`, `motion.hscroll` | Scroll engine / CSS scroll-driven | 2     |
| Lottie and Rive animation                                      | `media.lottie`, `media.rive`     | lottie-web, Rive runtime          | 2     |
| Nav, hero, features, pricing, FAQ, CTA, footer                 | `content.*`                      | React + Tailwind + shadcn/ui      | 1     |
| Testimonials and logos (admin-supplied only)                   | `content.testimonials`           | React                             | 2     |
| Contact and signup forms                                       | `form.*`                         | SDK `submitForm`                  | 3     |
| Blog list and post                                             | `cms.*`                          | SDK collections                   | Later |

Site-wide features, not blocks: page transitions (View Transitions API), Lenis smooth scroll, a global motion level, opt-in custom cursor, and dark/light themes from tokens.

**The scroll engine** (`packages/renderer/scroll`) replaces GSAP ScrollTrigger in about 200 tested lines. A scene section is a tall track with a `position: sticky` stage; `useScrollProgress(trackRef)` returns 0–1 from the track's position, read once per frame from Lenis; `keyframes(progress, frames, { hold, ease })` interpolates camera or object poses with pauses at each keyframe, which covers Modes A–D. Reduced motion snaps to the nearest keyframe.

## Admin builder UX

The builder (`apps/studio`) is a three-pane editor around a live preview. **Design reference:** `docs/design/studio/` (screenshot, static HTML and build notes in `docs/design/README.md`). The preview is the real renderer in an iframe, fed the draft over `postMessage`, so what the admin sees is exactly what visitors get.

- **Left: structure.** Pages, the section tree (drag to reorder), and an _Add section_ picker with thumbnails.
- **Centre: live preview.** Device toggles (desktop / tablet / phone), plus toggles for reduced motion and no-WebGL. A scroll scrubber jumps to any viewpoint.
- **Right: inspector.** Generated from the block's Zod schema (text, rich text, colour, number, select, asset), with custom controls where a form can't do the job.

**The signature control: capture a viewpoint.** In a scene block the admin switches the preview to _orbit mode_, drags the model to the angle they want, and clicks _Add viewpoint_. The builder reads the camera's azimuth, height, distance and target and writes a new station. No one types angles.

**Model upload flow**

1. Drop a .glb / .gltf (or .fbx / .obj, converted on the server) or paste a direct link.
2. The asset pipeline validates it, compresses meshes and textures, measures the bounding box and renders a poster image.
3. The admin sees before/after file size and a warning if it's still over budget.
4. The model appears centred and scaled in the preview, ready for viewpoints.

**Editing safety:** autosave every few seconds with etag conflict detection, undo/redo across the session, _Publish_ showing a diff summary (sections added, changed, removed), and one-click rollback from version history.

## Repository structure

Apps are thin; the value lives in packages that any app or backend can reuse. Dependencies point one way: apps → renderer/blocks → schema, and apps → sdk → contract. Nothing in `packages/` imports from `apps/`.

```
site-builder/
├── apps/
│   ├── studio/              admin builder (React Router, SPA mode): editor, auth screens, media library
│   ├── site/                public site (React Router, prerendered): renders published docs, static export
│   └── docs/                developer docs (Astro Starlight): guides, and reference pages generated from the code
├── packages/
│   ├── schema/              Zod site schema, block registry types, migrations
│   ├── renderer/            SiteRenderer, theme tokens, scroll engine, fallbacks
│   ├── blocks/              one folder per block (scene-orbit, scene-journey, …)
│   ├── three-kit/           shared 3D: loader, normaliser, damping, camera rigs, placeholders
│   ├── editor-kit/          inspector controls, viewpoint capture, postMessage bridge
│   ├── sdk/                 SiteDataProvider + adapters; sdk/react = TanStack Query hooks
│   ├── contract/            openapi.yaml (generated), conformance test suite
│   ├── asset-pipeline/      glTF Transform library + Docker HTTP service any backend can call
│   ├── security-headers/    Content Security Policy and header helpers for the export and the studio build
│   └── ui/                  shadcn/ui components (components.json), used by studio and content blocks
├── backends/
│   └── supabase/            SQL migrations, RLS policies, storage buckets, edge functions
├── templates/               starter site documents (JSON) + their assets
├── e2e/                     Playwright specs and the gate scripts (size, lhci, export, release-check)
├── .claude/
│   ├── skills/              scroll-3d-orbit-site, add-block, backend-adapter, README + update_readme.py
│   └── settings.json        hooks: typecheck after edits
├── CLAUDE.md
└── turbo.json · package.json (workspaces) · .github/workflows/
```

## Roadmap

Thirteen weeks to v1 for one developer working with Claude Code. Each phase ends at a gate you can check, and each leaves something usable behind. A phase doesn't start until the previous gate passes.

| Phase                                             | Weeks    | Deliverables                                                                                 | Exit gate                                                                         | Status      |
| ------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------- |
| 0 · Foundations                                   | 1        | Monorepo, CI, CLAUDE.md, skills; site schema v1 + sample document                            | CI green on typecheck and tests                                                   | Done        |
| 1 · Renderer + 3D blocks                          | 2–4      | Renderer, three-kit, scroll engine; orbit, journey, reveal, parallax, motion, content blocks | **Demo site renders, every viewpoint passes** (milestone: sellable site template) | Done        |
| 2 · Builder MVP                                   | 5–7      | Studio editor, generated inspector, live preview, viewpoint capture                          | **Demo rebuilt in the studio, no code** (milestone: usable builder)               | Done        |
| 3 · Backend contract                              | 8–10     | OpenAPI, SDK, conformance, roles; Supabase backend (Hono and Laravel dropped, 2026-12-09)    | Supabase passes conformance                                                       | Done        |
| 4 · Publish + assets                              | 11–12    | Versions, publish, rollback, static export, asset pipeline service, forms                    | Publish, roll back and export a real site                                         | Done        |
| 5 · Hardening                                     | 13       | Accessibility, performance, security, docs, three starter templates                          | All quality gates green, tag v1                                                   | Done        |
| [6 · Foundations](v2/phase-6.md)                  | v2       | Canvas decision, design export, schema version 3, drafts kept out of the site                | Version 3 documents load, save and export on every backend                        | Not started |
| [7 · Drawing canvas pages](v2/phase-7.md)         | v2       | `packages/canvas`: text, buttons, media, floating shapes and modals on the public site       | The canvas fixture passes the site gates at five widths                           | Not started |
| [8 · The canvas editor](v2/phase-8.md)            | v2       | Drawing, moving, resizing and filling shapes in the studio                                   | A page is built by mouse and by keyboard alone                                    | Not started |
| [9 · Pages, modals and publishing](v2/phase-9.md) | v2       | New pages, modals, connections, forms, theme, preview and publish checks                     | A page with a form in a modal is published and rolled back on Supabase            | Not started |
| [10 · 3D and scrolling items](v2/phase-10.md)     | v2       | 3D objects, sliders, swatches, sideways and stacked panels                                   | All work on the site, with a still or plain version                               | Not started |
| [11 · The prompt box, without AI](v2/phase-11.md) | v2       | The prompt box with scripted answers behind `fillShape`                                      | Works on memory and json-file, hidden on Supabase                                 | Not started |
| [12 · Templates and release](v2/phase-12.md)      | v2       | Canvas templates, docs, release gates                                                        | The exit gate in [v2/PLAN.md](v2/PLAN.md)                                         | Not started |
| Later · SaaS                                      | after v1 | Workspaces, billing, custom domains, template marketplace                                    | —                                                                                 | Not started |

## Running it in Claude Code

Work one phase at a time: start each in plan mode, approve the plan, let Claude build in small commits, and finish with the phase's exit criteria as the test. Keep phases on separate branches (or git worktrees) and open a PR per milestone.

**1. `CLAUDE.md` at the repo root** (Claude Code reads it every session). It's in this repo already.

**2. Project skills** in `.claude/skills/` (with the skills README and `update_readme.py`):

| Skill                  | What it does                                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `scroll-3d-orbit-site` | The 3D scroll modes, quality bar and verification (already written)                                                    |
| `add-block`            | Scaffolds a block folder: schema, component, inspector, fallback, thumbnail, tests; registers it (create in Phase 1)   |
| `backend-adapter`      | Implements a `SiteDataProvider` adapter or REST backend and runs the conformance suite until green (create in Phase 3) |
| `release-check`        | Runs typecheck, tests, e2e screenshots, Lighthouse CI and the bundle-size check before a PR (create in Phase 5)        |

**3. Hooks** (`.claude/settings.json`): run `npm run -s typecheck` after file edits so type errors surface immediately.

**4. Tools to connect:** the GitHub CLI for PRs, and Playwright MCP (or Claude in Chrome) so Claude can open the dev server and screenshot each viewpoint itself.

**5. Phase prompts** (paste one per phase with Claude Code in plan mode; Shift+Tab switches modes):

1. _Phase 0:_ "Read CLAUDE.md and docs/PLAN.md. Scaffold the npm workspaces + Turborepo monorepo exactly as in the repository structure, with strict TypeScript, ESLint (including import/no-extraneous-dependencies), Prettier, Vitest and a GitHub Actions CI. Create packages/schema with the site schema v1 in Zod 4, JSON Schema export and a sample site document in templates/. Stop when `npm run typecheck && npm test` passes in CI."
2. _Phase 1:_ "Using the scroll-3d-orbit-site skill, build packages/renderer (including the scroll engine) and packages/three-kit, then the blocks scene.orbit, scene.journey, scene.reveal, hero.parallax, motion.* and content.* with the add-block skill (create that skill first). apps/site renders templates/demo.json via the memory adapter. Verify every viewpoint with Playwright screenshots on desktop and mobile."
3. _Phase 2:_ "Read docs/design/README.md and look at docs/design/studio/studio-editor.png first. Build apps/studio to match that design: three-pane editor with shadcn/ui, Zod-generated inspector, live preview iframe over postMessage, undo/redo, autosave to the json-file adapter, and viewpoint capture for scene blocks. Exit: I can rebuild templates/demo.json from scratch without editing code."
4. _Phase 3:_ "Generate openapi.yaml from the schemas, write the conformance suite (Problem Details errors, pluggable auth in the rest adapter, a test-only reset hook), then implement the rest and supabase adapters (the Hono and Laravel backends were dropped on 2026-12-09). Add auth and the role matrix enforced server-side. Use the backend-adapter skill (create it first); stop when the Supabase backend passes conformance."
5. _Phase 4:_ "Add versions, publish with diff summary, rollback, static export from apps/site, the asset pipeline as a library plus a Docker HTTP service (validate, compress, poster) and form submissions."
6. _Phase 5:_ "Create and run the release-check skill. Fix accessibility, performance and security findings, write apps/docs, and ship three starter templates."

## Quality bar

These are CI gates, not aspirations: a PR that breaks one doesn't merge.

| Area          | Gate                                                                                             | Checked by                               |
| ------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| Load speed    | LCP under 2.5 s, CLS under 0.1 on a mid-range phone profile                                      | Lighthouse CI on templates               |
| JavaScript    | Initial JS under 200 KB gzip; three.js and scene code in lazy chunks                             | Bundle-size check                        |
| 3D assets     | Model under 5 MB after optimisation; texture max 2048 px                                         | Asset pipeline (warns in studio)         |
| Frame rate    | Smooth on desktop; adaptive pixel ratio and lighter scenes on low-end phones                     | Manual + perf monitor in dev             |
| Accessibility | WCAG 2.2 AA: all copy in the DOM, keyboard-usable builder, reduced-motion and no-WebGL fallbacks | axe in Playwright, manual pass per phase |
| Correctness   | Schema, migration and block tests; every scene viewpoint screenshotted                           | Vitest, Playwright                       |
| Backends      | Conformance suite green for every shipped adapter                                                | CI matrix                                |

**Security**

- Roles enforced on the server (Postgres row-level security in Supabase, middleware in the REST API); the builder's hiding is only cosmetic
- Uploads go direct to storage through signed URLs, with type and size limits; models are parsed and validated before use, never executed
- Rich text sanitised on save and on render; a strict Content Security Policy on the public site
- Form endpoints rate-limited, with a honeypot field; secrets live only in backend environment variables
- Draft saves use etags, so two editors can't silently overwrite each other

## Risks and mitigations

| Risk                                     | Impact                               | Mitigation                                                                                                                                   |
| ---------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 3D is slow on low-end phones             | Visitors bounce; poor search ranking | Copy renders first; device tiering (full / light / static poster); hard model budgets; adaptive pixel ratio                                  |
| The canvas editor (v2) grows without end | v2 never ships; v1 sites break       | v1 shipped with sections only. v2 is limited to the steps in [v2/PLAN.md](v2/PLAN.md); section pages keep their editor and are not converted |
| Route loaders or queries bypass the SDK  | "Backend-ready" stops being true     | Loaders and TanStack Query hooks call SDK functions only, never fetch or a database directly; conformance suite in CI                        |
| Schema changes break existing sites      | Published sites fail to render       | `schemaVersion` + tested migrations; unknown blocks render a placeholder, never crash                                                        |
| Large or broken model uploads            | Slow pages, crashed previews         | Validate and compress in the pipeline; size warnings in the studio; poster fallback                                                          |
| Model licensing                          | Legal exposure for templates         | Templates use code-built placeholders and CC0 assets; licence field on every asset                                                           |
| Fast-moving 3D and animation libraries   | Upgrade breakage                     | Exact version pins, Dependabot PRs, visual screenshot tests catch regressions                                                                |
| One developer carrying the whole roadmap | Timeline slips                       | Phases are independently useful: after Phase 1 there's a working site template, after Phase 2 a usable builder                               |
