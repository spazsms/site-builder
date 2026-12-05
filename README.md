# Site Builder

Section-based builder for 3D/motion marketing sites. Plan: [docs/PLAN.md](docs/PLAN.md). Rules for Claude Code: [CLAUDE.md](CLAUDE.md).

```
apps/site/              public site: React Router, prerendered from the demo (port 3000)
packages/schema/        Zod 4 site document v1, migrations, JSON Schema export
packages/ui/            Tailwind v4, shadcn/ui components, site theme to shadcn variables
packages/renderer/      block registry, SiteRenderer, theme variables, asset context
packages/sdk/           SiteDataProvider contract + memory adapter
templates/demo.json     sample site (Kestrel drone), validated by the schema tests
docs/                   plan + UI design references
.claude/                skills (team web-dev standards + scroll-3d-orbit-site), typecheck hook
```

## Setup

```bash
nvm use            # Node 24+
npm ci
npm run check      # lint + typecheck + test
```

Hooks (husky): pre-commit runs lint-staged, commit-msg runs commitlint (Conventional Commits),
pre-push checks the branch name (`feat/…`, `fix/…`, `chore/…`).

## Status

Phase 0 done. Phase 1 in progress: foundations (section A) done, see [docs/phase-1.md](docs/phase-1.md).
