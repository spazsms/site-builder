# Site Builder

Build scroll-driven 3D and motion marketing sites from ready-made sections, or on a free-form canvas. A site is one JSON document: the studio edits it, the renderer draws it, and a backend only has to store it.

![The studio: the page list and sections on the left, a live preview in the centre, and the settings of the selection on the right.](docs/images/studio.png)

- **Sections.** Stack and configure blocks: orbit showcase, fly-through journey, text-behind-object reveal, parallax, split text, counters, pricing, FAQ, forms and more.
- **Canvas pages.** Draw shapes on a grid, fill them with text, media and 3D, and connect buttons to pages and modals.
- **3D that degrades.** Every scene block has a poster and a still layout for visitors with no WebGL or with reduced motion. Copy is in the HTML before any script runs.
- **Edit, publish, roll back.** Drafts, version history, role-based access and a publish diff in the studio.
- **Static export.** `npm run export` writes plain files, with a strict Content Security Policy, that any web server can host.
- **Any backend.** The studio and the site talk to one contract. Supabase is the reference backend, and any server that passes the conformance suite works.

## What is in the repo

| Folder                      | What it is                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------- |
| `apps/studio`               | The admin builder (React Router, single-page app): editor, media library, publish, history. |
| `apps/site`                 | The public site (React Router, prerendered), and the static export.                         |
| `apps/docs`                 | The documentation (Astro Starlight), with reference pages generated from the code.          |
| `packages/schema`           | The Zod site document, its migrations and JSON Schema.                                      |
| `packages/blocks`           | One folder per block: schema, component, inspector, fallback, tests.                        |
| `packages/canvas`           | Draws canvas pages and modals, in the studio and on the site.                               |
| `packages/renderer`         | `SiteRenderer`, the block registry, theme variables and the scroll engine.                  |
| `packages/three-kit`        | Shared 3D: scene view, camera rigs, device tiers, models built in code.                     |
| `packages/editor-kit`       | The studio's inspector helpers and the message bridge to the preview.                       |
| `packages/sdk`              | `SiteDataProvider` and its adapters (memory, json-file, rest, supabase); React Query hooks. |
| `packages/contract`         | The backend contract: Zod schemas, roles, `openapi.yaml` and the conformance suite.         |
| `packages/asset-pipeline`   | Optimises uploaded models and images; also a small HTTP service in a container.             |
| `packages/security-headers` | Content Security Policy and header helpers.                                                 |
| `packages/ui`               | shadcn/ui components and the theme-to-variables mapping.                                    |
| `backends/supabase`         | Migrations, row-level security, storage buckets and edge functions.                         |
| `templates`                 | Starter sites: `demo`, `journey`, `reveal`, `canvas` and an empty `blank`.                  |
| `e2e`                       | Playwright specs and the gate scripts (size, Lighthouse, export, release-check).            |

## Quick start

You need Node 24 or newer (`nvm use`).

```sh
git clone https://github.com/spazsms/site-builder.git
cd site-builder
npm ci
npm run template -- --adapter=json-file --site=site_blank --template=demo
npm run dev
```

Open the studio at <http://localhost:3001>, look around, and click **Publish**. The public site is at <http://localhost:3000>. The docs are at <http://localhost:4321>.

To get a static copy of the published site:

```sh
npm run export -- --adapter=json-file --site=site_blank --out=../site-export
python3 -m http.server 8080 --directory ../site-export
```

The other starter templates are `journey`, `reveal` and `canvas`. Add `--force` to replace a draft that already has sections.

## Commands

| Command                 | What it does                                                          |
| ----------------------- | --------------------------------------------------------------------- |
| `npm run dev`           | Studio (3001), site (3000) and docs (4321).                           |
| `npm run check`         | Lint, type check and unit tests. Run it before every commit.          |
| `npm run build`         | Build every app.                                                      |
| `npm run e2e`           | Playwright, including a screenshot of every scene viewpoint.          |
| `npm run release-check` | Every quality gate in order, as one table.                            |
| `npm run docs:generate` | Rewrite the generated reference pages after a schema or block change. |

## Documentation

Start with [Getting started](apps/docs/src/content/docs/guides/getting-started.md), or run `npm run dev -w apps/docs` and read it in the browser. The guides cover [using the studio](apps/docs/src/content/docs/guides/using-the-studio.md), [export and deploy](apps/docs/src/content/docs/guides/export-and-deploy.md), [backends](apps/docs/src/content/docs/guides/backends.md), [writing a block](apps/docs/src/content/docs/guides/writing-a-block.md) and [writing an adapter](apps/docs/src/content/docs/guides/writing-an-adapter.md).

The design and the decisions behind it are in [docs/PLAN.md](docs/PLAN.md), and for canvas pages in [docs/v2/PLAN.md](docs/v2/PLAN.md).

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Report a vulnerability as [SECURITY.md](SECURITY.md) describes.
