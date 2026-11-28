---
name: ci-cd-deployment
description: Continuous integration and deployment - GitHub Actions pipeline (install, lint, typecheck, test, build, audit), required status checks, preview vs production deployments (Vercel or similar), database migrations in the release flow, environment promotion, release tags, rollback, Dependabot and CodeQL. Use when setting up a new repository's pipeline, deploying a project for the first time, adding a deployment environment, or planning a release/rollback.
---

# CI/CD & Deployment

Everything practiced by hand in `git-workflow` becomes automatic here: every PR is checked, every merge to `main` ships, every release is tagged and can be rolled back.

## Core rules

1. **CI runs on every pull request and every push to `main`:** install (`npm ci`) → lint → typecheck → test → build → audit.
2. **Required status checks** on `main` (see `git-workflow` branch protection). Red CI means no merge.
3. **Preview deployment for every PR**; reviewers click through it before approving.
4. **Production deploys only from `main`** (or from release tags), never from a laptop.
5. **Same build, promoted.** Build once per commit; config differs per environment via env vars, not code changes.
6. **Migrations are part of the release:** run before the new app version takes traffic, written to be backward-compatible (expand → migrate → contract).
7. **Secrets in the platform's secret store** (GitHub Actions secrets/environments, Vercel env vars), scoped per environment (see `config-and-secrets`).
8. **Rollback in one step:** keep previous deployments available (Vercel "Instant Rollback", redeploy previous tag, or previous container image).
9. **Pin and update dependencies automatically** (Dependabot/Renovate) and scan code (CodeQL, `npm audit`).
10. **Verify after deploy:** smoke test / health check, watch error monitoring for the first minutes.
11. **Least-privilege CI:** set `permissions:` explicitly in workflows; pin third-party actions to a major version or commit SHA.

## Environments

| Environment | Source | Data | Purpose |
|---|---|---|---|
| Local | your branch | seeded local DB | development |
| Preview | every PR | preview/staging DB (never production) | review and QA |
| Staging (optional) | `main` or `release/*` | staging DB, prod-like | final checks for risky releases |
| Production | `main` / tags | production DB | real users |

## .github/workflows/ci.yml

```yaml
name: CI

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm
      - run: npm ci
      - name: lint
        run: npm run lint
      - name: typecheck
        run: npm run typecheck
      - name: test
        run: npm test -- --coverage
      - name: build
        run: npm run build
      - name: audit
        run: npm audit --omit=dev --audit-level=high

  api-integration:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_USER: app
          POSTGRES_PASSWORD: app
          POSTGRES_DB: app_test
        ports: ["5432:5432"]
        options: >-
          --health-cmd "pg_isready -U app" --health-interval 5s --health-timeout 5s --health-retries 10
    env:
      DATABASE_URL: postgres://app:app@localhost:5432/app_test
      NODE_ENV: test
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npm ci
      - run: npm run db:migrate
      - run: npm run test:integration

  conventions:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npm ci
      - name: commit messages follow Conventional Commits
        run: npx commitlint --from ${{ github.event.pull_request.base.sha }} --to ${{ github.event.pull_request.head.sha }}
      - name: branch name follows Conventional Branch
        env:
          BRANCH: ${{ github.head_ref }}
        run: |
          echo "$BRANCH" | grep -Eq '^(feat|feature|fix|bugfix|hotfix|release|chore|ai|claude|codex|copilot|cursor)/[a-z0-9]+([.-][a-z0-9]+)*$' \
            || { echo "Invalid branch name: $BRANCH"; exit 1; }
```
Mark `quality`, `api-integration` and `conventions` as required checks in the `main` ruleset. Bump action versions as new majors are released (Dependabot can do this).

## E2E on preview deployments (optional)

Run Playwright against the PR's preview URL after the platform reports a successful deployment (e.g. trigger on `deployment_status` with `state == 'success'`, then use `github.event.deployment_status.target_url` as the base URL).

## Vercel setup (frontend / full-stack)

1. Import the GitHub repo in Vercel; choose the framework preset (Vite or Next.js).
2. Set env vars per environment (Production / Preview / Development). Preview must not use production secrets or database.
3. Production branch = `main`. Every PR gets a preview URL automatically.
4. Add security headers in `vercel.json` (see `frontend-security`).
5. Rollback: Deployments → previous production deployment → Instant Rollback.

## Database migrations in the flow

```
PR adds migration file → CI runs it against a fresh test DB
merge to main → deploy pipeline: run migrations → deploy app → health check
```
- Never edit an applied migration; add a new one.
- Breaking schema changes take multiple releases: add new column (nullable) → deploy code writing both → backfill → switch reads → remove old column later.
- Back up production before risky migrations.

## Releases

```bash
# after merging to main (see git-workflow)
git switch main && git pull
git tag -a v1.2.0 -m "v1.2.0"
git push origin v1.2.0
gh release create v1.2.0 --generate-notes
```
Optional automation: `release-please` or `semantic-release` read Conventional Commits to bump versions, write the CHANGELOG and tag releases.

## .github/dependabot.yml

```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule: { interval: weekly }
    open-pull-requests-limit: 10
    groups:
      minor-and-patch:
        update-types: [minor, patch]
  - package-ecosystem: github-actions
    directory: /
    schedule: { interval: monthly }
```

## Code scanning

Enable GitHub → Security → Code scanning → **CodeQL default setup**, plus secret scanning and push protection.

## Post-deploy checklist

- [ ] `/health` and `/ready` return OK
- [ ] Smoke test of the main user journey on production
- [ ] Error monitoring shows no new spike
- [ ] Release tagged; release notes generated
- [ ] Rollback path confirmed (previous deployment available)

## Setup checklist (new repo)

- [ ] CI workflow with lint, typecheck, test, build, audit (+ integration tests, conventions)
- [ ] Required status checks + PR reviews enforced on `main`
- [ ] Preview deployments per PR; production from `main` only
- [ ] Per-environment secrets; preview never touches production data
- [ ] Migrations run automatically in the deploy flow
- [ ] Dependabot, CodeQL, secret scanning enabled

## Related skills
`git-workflow`, `testing`, `config-and-secrets`, `code-standards`, `error-handling-logging`
