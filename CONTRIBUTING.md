# Contributing

Thank you for helping. This page is the short version of how changes get into `main`.

## Set up

```sh
nvm use        # Node 24 or newer
npm ci
npm run dev
```

`npm ci` also installs the git hooks (husky). Before the first change, read [Getting started](apps/docs/src/content/docs/guides/getting-started.md).

## Branches

`main` changes only through reviewed pull requests. Never push to it.

Name a branch `<type>/<lowercase-description>`, for example `feat/phase-5-docs` or `fix/preview-scroll`. The types are `feat`, `feature`, `fix`, `bugfix`, `hotfix`, `release` and `chore`; there is no `docs/` prefix, so documentation work goes under `chore/` or `feat/`. The description uses lowercase letters, digits and hyphens. A pre-push hook refuses any other name.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org): `<type>(<scope>): <summary>`, with the header at most 100 characters. Types: `feat`, `fix`, `docs`, `chore`, `ci`, `build`, `style`, `refactor`, `perf`, `test`. A commit-msg hook (commitlint) checks it.

Keep a commit to one change. Say why in the body when the reason is not obvious.

## Before you push

Run all three. A pull request that fails any of them does not merge.

```sh
npm run check          # lint, type check, unit tests
npm run format:check   # Prettier
npm run build
```

A change that touches the site, the studio or a scene also needs the Playwright suites (`npm run e2e:site`, `npm run e2e:studio`) and, near a budget, `npm run release-check`. The budgets are in [Budgets, accessibility and security](apps/docs/src/content/docs/guides/budgets-accessibility-security.md).

If you change a block schema, the document schema or `openapi.yaml`, regenerate what is derived from it and commit the result:

- `npm run docs:generate` for the reference pages in `apps/docs`.
- `npm run contract:build` for `packages/contract/openapi.yaml`.

CI fails on a stale file.

## Pull requests

Open the pull request against `main` and fill in the template: what and why, how to test, screenshots for a UI change, and the checklist. Tick only what you checked. Keep it small enough to review in one sitting.

Fix review comments on the same branch. The reviewer merges.

## Rules of the codebase

- **Data goes through the SDK.** Apps never call a database or `fetch` an API directly. They use `SiteDataProvider` from `packages/sdk`.
- **Packages never import from apps.** Dependencies run apps, then packages, never back.
- **Blocks** live in `packages/blocks/<name>/` with `schema.ts`, `Block.tsx`, `inspector.ts`, `fallback.tsx` and tests. See [Writing a block](apps/docs/src/content/docs/guides/writing-a-block.md).
- **Scene blocks** need a no-WebGL fallback and a reduced-motion fallback, and load three.js lazily.
- **No GSAP.** Its licence excludes visual animation builders. Use the scroll engine in `packages/renderer/scroll`, Lenis and Motion.
- **A schema change** bumps `schemaVersion` and adds a migration and a test in `packages/schema/migrations`.
- **UI** comes from `packages/ui`. Add a shadcn/ui component with the shadcn CLI there. Do not copy one by hand.
- **Dependencies** are pinned to exact versions, and a package declares what it imports in its own `package.json`.
- **No secrets** in the repo, in a `VITE_` variable or in a log.

## Skills

Team standards for this repo are written as skills in `.claude/skills/`: one folder each for testing, accessibility, security, state, caching and more. They work for a person reading them as well as for Claude Code. Section 5 of [docs/web-dev-standards.md](docs/web-dev-standards.md) is a lookup table from "I am building X" to the skills to open. Where a skill and `CLAUDE.md` or `docs/PLAN.md` disagree, those two win.

## Releases

A release is a pull request that sets the version and the changelog. After it merges, the maintainer tags it. Contributors do not tag.
