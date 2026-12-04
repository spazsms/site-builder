# Web Dev Skills: Team Standards Library

**Start here for every new project.** This library contains 23 standalone skills: 22 core standards (one per topic, each with rules, copy-ready code patterns, anti-patterns and a checklist) plus 1 specialized skill for scroll-driven 3D pages. Together they give you a standard process for building a compact, secure, well-structured web app and codebase.

Each skill works on its own; you only open the ones a task needs. This README tells you **which skills to open, and in what order**.

---

## 1. Assumed stack

The examples target the stack used in the team's Git & GitHub training:

- **Frontend:** React + TypeScript (Vite or Next.js), shadcn/ui or MUI, TanStack Query, React Hook Form + Zod
- **Backend:** Node.js + TypeScript (Express shown; the ideas carry over to Fastify, Hono or Next.js route handlers), PostgreSQL, Redis
- **Delivery:** GitHub (PRs, Actions), Vercel or similar

The **rules and checklists are stack-agnostic**. Only the code snippets need translating if you use another stack.

---

## 2. Folder layout

```
web-dev-skills/
├── README.md                     ← you are here
├── templates/
│   └── SKILL_TEMPLATE.md         ← copy to add a new skill
└── skills/
    ├── project-structure/        ├── api-design/
    ├── code-standards/           ├── input-validation/
    ├── config-and-secrets/       ├── auth/
    ├── git-workflow/             ├── backend-security/
    │   └── references/           ├── rate-limiting/
    │       ├── git-github-presentation.pdf
    │       ├── git-essentials.md ├── hashing/
    │       └── repo-setup.md     ├── file-upload-security/
    ├── component-building/       ├── error-handling-logging/
    ├── hook-building/            ├── caching/
    ├── state-management/         ├── performance-optimization/
    ├── query-handling/           ├── testing/
    ├── frontend-security/        ├── ci-cd-deployment/
    ├── accessibility/            └── scroll-3d-orbit-site/   (specialized)
```

Every skill is a folder with a `SKILL.md` (YAML front matter with `name` and `description`, then the content). That's the standard Agent Skills format, so the same folders work for people and AI coding agents.

---

## 3. Installing the skills

**Claude Code (recommended for projects)**

```bash
# Per project: the whole team shares it through Git
mkdir -p .claude/skills
cp -r web-dev-skills/skills/* .claude/skills/

# Or for yourself, across all projects
mkdir -p ~/.claude/skills
cp -r web-dev-skills/skills/* ~/.claude/skills/
```

Claude reads each skill's `description` and loads the full skill when a task matches. You can also ask for one by name ("use the rate-limiting skill").

**Claude app (claude.ai / desktop):** add the skills you want to your account (zip a skill folder and upload it in your skills settings, or ask Claude to save it for you).

**Other AI tools (Cursor, Copilot, Codex):** point the tool's rules/instructions file at the relevant `SKILL.md` files, or paste the checklist sections into it.

**Humans:** read the skill before starting a task, and use its checklist in PR reviews.

---

## 4. New project kickoff: the order to follow

Work through the phases in order. Each phase lists the skills to open.

### Phase 0: Repository & tooling (day 1, before any feature code)

| Step | Skill                | Outcome                                                                                                   |
| ---- | -------------------- | --------------------------------------------------------------------------------------------------------- |
| 0.1  | `git-workflow`       | Repo created, `main` protected, PR template, CODEOWNERS, commit/branch hooks (`references/repo-setup.md`) |
| 0.2  | `project-structure`  | Folder layout, path aliases, `app.ts`/`server.ts` split                                                   |
| 0.3  | `code-standards`     | TS strict, ESLint, Prettier, husky + lint-staged + commitlint, `npm run check`                            |
| 0.4  | `config-and-secrets` | Validated `config/env.ts`, `.env.example`, secret scanning                                                |
| 0.5  | `ci-cd-deployment`   | CI workflow, required checks, preview + production deploys                                                |
| 0.6  | `testing`            | Vitest + Testing Library + MSW (+ Supertest/test DB for APIs) wired in, one passing test                  |

### Phase 1: Backend foundations (before the first real endpoint)

| Step | Skill                    | Outcome                                                                                     |
| ---- | ------------------------ | ------------------------------------------------------------------------------------------- |
| 1.1  | `api-design`             | URL conventions, response/error shapes, frontend `api-client.ts`                            |
| 1.2  | `input-validation`       | Shared Zod schemas folder, `validate()` middleware                                          |
| 1.3  | `error-handling-logging` | `AppError` classes, error handler, pino logger, request IDs, health checks                  |
| 1.4  | `backend-security`       | Hardened app setup (helmet, CORS, body limits, trust proxy)                                 |
| 1.5  | `rate-limiting`          | Global limiter + Redis store                                                                |
| 1.6  | `auth` + `hashing`       | Sessions, login/logout, permissions module, password hashing (only if the app has accounts) |

### Phase 2: Frontend foundations

| Step | Skill                | Outcome                                                                        |
| ---- | -------------------- | ------------------------------------------------------------------------------ |
| 2.1  | `component-building` | `components/ui` primitives wrapping shadcn/MUI, empty/error/loading components |
| 2.2  | `query-handling`     | QueryClient defaults, first feature's keys/options/hooks                       |
| 2.3  | `state-management`   | Decide URL vs form vs global state; set up RHF + Zod                           |
| 2.4  | `hook-building`      | Shared hooks folder (`useDebouncedValue`, `useMediaQuery`, ...)                |
| 2.5  | `accessibility`      | Landmarks, skip link, jsx-a11y lint, axe in E2E                                |
| 2.6  | `frontend-security`  | Security headers/CSP in deploy config, safe URL/redirect helpers               |

### Phase 3: Building features (repeat per feature)

For each issue/feature: `git-workflow` (branch + commits) → the relevant skills from the **lookup table** below → `testing` → PR with the skill checklists.

### Phase 4: Before launch

| Skill                      | Do                                                                |
| -------------------------- | ----------------------------------------------------------------- |
| `performance-optimization` | Lighthouse + bundle analysis, fix LCP/INP/CLS, check API p95      |
| `caching`                  | Cache-Control headers verified; Redis caching only where measured |
| `backend-security`         | Run the pre-release security review checklist                     |
| `frontend-security`        | Verify headers on the production URL (securityheaders.com)        |
| `accessibility`            | Keyboard + screen reader pass over key pages                      |
| `ci-cd-deployment`         | Post-deploy checklist, rollback tested, release tagged            |

---

## 5. "I'm building X": which skills to open

| Task                                         | Open these skills                                                                                        |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| New page or section                          | `component-building`, `accessibility`, `performance-optimization`                                        |
| Reusable UI component                        | `component-building`, `accessibility`, `testing`                                                         |
| Custom hook                                  | `hook-building`, `testing`                                                                               |
| Showing data from the API                    | `query-handling`, `api-design`, `component-building`                                                     |
| Creating/editing data (forms)                | `state-management`, `input-validation`, `query-handling`, `api-design`                                   |
| Search / filters / pagination                | `state-management` (URL state), `query-handling`, `hook-building` (debounce), `performance-optimization` |
| New API endpoint                             | `api-design`, `input-validation`, `backend-security`, `error-handling-logging`, `testing`                |
| Database query or schema change              | `query-handling` (Part B), `ci-cd-deployment` (migrations)                                               |
| Login / signup / logout                      | `auth`, `hashing`, `rate-limiting`, `input-validation`, `frontend-security`                              |
| Password reset / email verification          | `auth`, `hashing`, `rate-limiting`                                                                       |
| Roles and permissions                        | `auth`, `backend-security`, `testing`                                                                    |
| API keys for integrations                    | `auth`, `hashing`, `rate-limiting`                                                                       |
| File / image upload                          | `file-upload-security`, `input-validation`, `rate-limiting`, `backend-security`                          |
| Contact form / public form                   | `input-validation`, `rate-limiting`, `frontend-security`, `accessibility`                                |
| Calling a third-party API                    | `api-design` (Part B), `config-and-secrets`, `backend-security` (SSRF), `caching`                        |
| Receiving webhooks                           | `backend-security`, `hashing` (HMAC), `input-validation`                                                 |
| Rendering user-generated HTML/Markdown       | `frontend-security`                                                                                      |
| 3D product showcase / scroll-driven 3D hero  | `scroll-3d-orbit-site`, `performance-optimization`, `accessibility`                                      |
| Scroll storytelling or parallax landing page | `scroll-3d-orbit-site` (journey, text-reveal or layered-parallax modes), `performance-optimization`      |
| Slow page                                    | `performance-optimization`, `caching`, `query-handling`                                                  |
| Slow endpoint                                | `query-handling` (Part B), `caching`, `performance-optimization`                                         |
| Global app state (theme, sidebar, cart)      | `state-management`                                                                                       |
| Storing sensitive data (IDs, bank info)      | `hashing` (encryption section), `config-and-secrets`                                                     |
| Adding an env var / API key                  | `config-and-secrets`                                                                                     |
| Error pages, error messages, logging         | `error-handling-logging`, `api-design`                                                                   |
| Committing, branching, PRs, conflicts        | `git-workflow`                                                                                           |
| Hotfix / release                             | `git-workflow`, `ci-cd-deployment`                                                                       |
| Reviewing a PR                               | `code-standards` (review checklist) + the checklists of the skills the PR touches                        |
| Writing tests                                | `testing`                                                                                                |

---

## 6. Skill index

| Skill                      | One-line purpose                                                                                                                    |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Foundation**             |                                                                                                                                     |
| `project-structure`        | Feature-first folders, layered backend, naming conventions, path aliases                                                            |
| `code-standards`           | TS strictness, lint/format, function design, review checklist, Definition of Done                                                   |
| `config-and-secrets`       | Validated env config, public vs secret vars, secret storage and leak response                                                       |
| `git-workflow`             | Conventional Commits/Branch, issue → PR flow, merges, undo, releases (training PDF attached)                                        |
| **Frontend**               |                                                                                                                                     |
| `component-building`       | Building and reusing components: props API, variants, composition, 4 UI states                                                      |
| `hook-building`            | Building and reusing hooks: when to extract, cleanup, deps, SSR safety, testing                                                     |
| `state-management`         | Server vs URL vs form vs local vs global state, and the tool for each                                                               |
| `query-handling`           | TanStack Query patterns + safe, fast database queries                                                                               |
| `frontend-security`        | XSS, URLs/redirects, CSP and headers, token storage, CSRF, third-party scripts                                                      |
| `accessibility`            | WCAG 2.2 AA: semantics, keyboard, focus, labels, contrast, testing                                                                  |
| **Backend & security**     |                                                                                                                                     |
| `api-design`               | REST conventions, status codes, response/error envelopes, typed fetch client                                                        |
| `input-validation`         | Zod schemas shared FE/BE, validate middleware, 422 field errors                                                                     |
| `auth`                     | Sessions, login/logout, password policy, reset tokens, RBAC, route guards                                                           |
| `backend-security`         | OWASP Top 10: access control/IDOR, injection, SSRF, mass assignment, webhooks                                                       |
| `rate-limiting`            | Per-IP/user/account limits, Redis stores, 429 handling, brute-force defense                                                         |
| `hashing`                  | Argon2id/bcrypt passwords, token hashing, HMAC, checksums, AES-GCM encryption                                                       |
| `file-upload-security`     | Type/size checks, random keys, private storage, signed URLs, re-encoding, scanning                                                  |
| `error-handling-logging`   | AppError + error handler, pino logs with redaction, error boundaries, health checks                                                 |
| **Quality & operations**   |                                                                                                                                     |
| `caching`                  | HTTP/CDN headers, Redis cache-aside, invalidation, stampede protection                                                              |
| `performance-optimization` | Core Web Vitals, code splitting, images, renders, backend throughput                                                                |
| `testing`                  | Testing trophy, RTL + MSW, Supertest + real DB, Playwright, security tests                                                          |
| `ci-cd-deployment`         | GitHub Actions, required checks, preview/prod deploys, migrations, rollback                                                         |
| **Specialized**            |                                                                                                                                     |
| `scroll-3d-orbit-site`     | Scroll-driven 3D pages around a model: orbit showcase, journey, text-behind reveal, exploded view (three.js + sticky scroll engine) |

**Topics added beyond the original list** (they're essential for a well-built codebase): `project-structure`, `config-and-secrets`, `state-management`, `accessibility`, `input-validation`, `auth`, `error-handling-logging`, `testing`, `ci-cd-deployment`. "Optimization" and "performance optimization" are combined in `performance-optimization`; reusing hooks and components is covered inside `hook-building` and `component-building`.

---

## 7. Pre-launch master checklist

Copy into the release issue. Each line links back to a skill's detailed checklist.

**Repo & process**

- [ ] `main` protected; all changes via reviewed PRs; CI required (`git-workflow`, `ci-cd-deployment`)
- [ ] Conventional commits and branch names throughout; release tagged (`git-workflow`)
- [ ] `npm run check` green; Definition of Done met (`code-standards`)

**Security**

- [ ] Env validated; no secrets in client bundle or Git; secret scanning on (`config-and-secrets`)
- [ ] All inputs schema-validated; DTOs returned (`input-validation`, `api-design`)
- [ ] Object-level authorization on every route, with tests (`backend-security`, `auth`)
- [ ] Passwords Argon2id/bcrypt; tokens hashed (`hashing`)
- [ ] Rate limits on auth, forms, uploads, expensive endpoints (`rate-limiting`)
- [ ] Uploads type-checked, size-limited, privately stored (`file-upload-security`)
- [ ] CSP + security headers live; no unsafe HTML rendering (`frontend-security`)

**Reliability**

- [ ] Consistent error responses; no stack traces in prod; logs redacted; monitoring on (`error-handling-logging`)
- [ ] Critical flows covered by integration + E2E tests (`testing`)
- [ ] Health checks, rollback path, migrations in deploy flow (`ci-cd-deployment`)

**Experience**

- [ ] Core Web Vitals in the "good" range on mobile (`performance-optimization`)
- [ ] Correct caching headers (`caching`)
- [ ] Keyboard and screen reader usable; axe clean (`accessibility`)
- [ ] Every data view handles loading, empty and error states (`component-building`, `query-handling`)

---

## 8. Maintaining this library

- Keep the library in its own Git repository and change it with the same `git-workflow` rules (e.g. `docs(rate-limiting): add OTP limits`).
- To add a skill: copy `templates/SKILL_TEMPLATE.md` to `skills/<kebab-name>/SKILL.md`, fill it in, and add it to the index (section 6) and lookup table (section 5).
- Write the `description` front matter with care: it's what AI agents use to decide when to load the skill. Say _what_ it covers and _when_ to use it.
- Review the library about every 6 months: library versions, security guidance (OWASP, NIST) and framework changes move quickly.
- After editing any skill or this README, rebuild the single-file handbook: `python3 templates/build-handbook.py . WEB-DEV-STANDARDS.md` (add new skills to the `parts` list at the top of the script first).
- Keep each skill focused; if a skill grows past ~500 lines, move detail into a `references/` file inside that skill folder (as `git-workflow` does).
