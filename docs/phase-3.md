# Phase 3 work steps

Backend contract, split into small steps. Scope and exit gate come from [PLAN.md](PLAN.md) ("Backend-ready contract", "Roadmap", "Security"). Read [phase-2.md](phase-2.md) "Notes" for steps 1 to 5, 19 and 23 before section A: they describe the SDK, the dev middleware, uploads and role gating that this phase grows.

Exit gate: all three backends (Supabase, Hono + Postgres, Laravel) pass the conformance suite.

## How to run a step

1. Start a fresh session (`/clear`) and say: "Read docs/phase-3.md and do step N."
2. Do that step only. Use plan mode first for steps 1, 5, 7, 9, 12, 14 and 16.
3. The step is done when its check passes and `npm run check` is green.
4. Tick the box and add one line under "Notes" if a later step needs to know something.
5. After a successful step, run `/graphify . --update` if the code structure changed (files, exports or package dependencies added, removed, moved or renamed). Skip it for docs, copy, styling and small fixes.
6. Claude Code works on the group's local branch and commits each finished step there. When every step in the group is done, it pushes the branch and opens the pull request (see "Git workflow for phase work" in [CLAUDE.md](../CLAUDE.md)). You review and merge it.

## Steps

Each group is one local branch and one pull request. Branch names: `feat/phase-3-<section-name>`.

### A. Contract

| Done | Step | Build                                                                                                                                                                                                                                                                        | Check                                                                            | Skill                        |
| ---- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------- |
| [ ]  | 1    | `packages/contract`: Zod schemas for every request and response (`User`, `Role`, `Member`, `Version`, `Asset`, `UploadIntent`, `SignedUpload`, Problem Details with field errors); `SiteDataProvider` grows to the full interface in PLAN.md; one SDK error class per status | Schema unit tests; `packages/sdk` imports types from `contract`, not the reverse | api-design, input-validation |
| [ ]  | 2    | Memory and json-file adapters implement versions, `publish`, `listVersions`, `rollback`, `listMembers`, `setRole` (admin cannot change an owner) and `submitForm` (stored, honeypot field dropped)                                                                           | Unit tests per method on both adapters                                           | testing                      |
| [ ]  | 3    | Uploads become `createUpload` then `completeUpload` (signed URL, then validation with `prepareUpload` and SVG sanitising on complete), plus `listAssets`; `uploadAsset` is removed and the studio media library moves to the new pair                                        | Unit tests; `npm run e2e:studio` still passes (the gate uploads through it)      | file-upload-security         |
| [ ]  | 4    | `npm run contract:build` writes `packages/contract/openapi.yaml` from the Zod schemas (`z.toJSONSchema`, OpenAPI 3.0 target): every path in PLAN.md, cookie and bearer security schemes, Problem Details responses; CI fails when the file is stale                          | The spec passes an OpenAPI validator; a schema edit without a rebuild fails CI   | api-design, ci-cd-deployment |

### B. Reference REST and conformance

| Done | Step | Build                                                                                                                                                                                                                                                                                                                                       | Check                                                                                           | Skill                           |
| ---- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------- |
| [ ]  | 5    | The `sdk/node` middleware serves every route in the contract with the role checks from PLAN.md on the server, Problem Details on every error, 429 on form spam, and `POST /__test/reset` only when the test flag is set                                                                                                                     | Middleware tests: each route for each role (401, 403 or allowed); reset is 404 without the flag | backend-security, rate-limiting |
| [ ]  | 6    | The `rest` adapter covers every route, with auth chosen by config: `cookie` (credentials plus a CSRF header read from a cookie), `bearer`, or a custom header; every Problem Details status maps to its SDK error                                                                                                                           | Tests per auth mode and per status                                                              | api-design, auth                |
| [ ]  | 7    | `packages/contract/conformance`: one Vitest suite run against an adapter or a base URL (`npm run conformance -- --adapter=memory\|json-file\|rest --base-url=...`): draft round trip, stale etag 412, 422 field errors, the role matrix, publish, versions and rollback, upload and list assets, form submit with honeypot and 429, members | Green on memory, json-file and rest against the dev middleware                                  | testing                         |
| [ ]  | 8    | `backend-adapter` skill in `.claude/skills/backend-adapter/`: implement an adapter or a REST backend from `openapi.yaml`, run conformance until green; README regenerated with `update_readme.py`                                                                                                                                           | Skill follows the template of the other skills; README lists it                                 | api-design                      |

### C. Hono + Postgres

| Done | Step | Build                                                                                                                                                                                                                                                      | Check                                                                           | Skill                                  |
| ---- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------- |
| [ ]  | 9    | `backends/hono-postgres`: Hono app, Drizzle schema (workspaces, users, members, sites with `draft` and `published` JSON and etag, versions, assets, form submissions; `workspaceId` on every record), migrations, Dockerfile, docker-compose with Postgres | `docker compose up` migrates and serves; draft round trip with the rest adapter | project-structure, query-handling      |
| [ ]  | 10   | Sign-in: session cookie with CSRF token and bearer API tokens, Argon2id passwords, role middleware, a seed command creating one user per role                                                                                                              | Conformance role-matrix cases pass                                              | auth, hashing, backend-security        |
| [ ]  | 11   | Uploads to S3-compatible storage (MinIO in docker-compose) with presigned PUT and validation on complete; form rate limit; CI job with Postgres and MinIO services                                                                                         | Full conformance green against `backends/hono-postgres` in CI                   | file-upload-security, ci-cd-deployment |

### D. Supabase

| Done | Step | Build                                                                                                                                                                                                      | Check                                                                        | Skill                               |
| ---- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------- |
| [ ]  | 12   | `backends/supabase`: SQL migrations, row-level security for the role matrix, storage bucket and its policies, Postgres functions for etag save, publish and rollback (each atomic), seed users per role    | SQL tests per role against `supabase start` (pgTAP or the conformance cases) | auth, backend-security              |
| [ ]  | 13   | `supabase` adapter in `packages/sdk` (supabase-js, signed upload URLs), errors mapped to the SDK classes; edge functions for upload completion and rate-limited form submissions; CI job on local Supabase | Full conformance green against local Supabase in CI                          | file-upload-security, rate-limiting |

### E. Laravel

| Done | Step | Build                                                                                                                                                                                                                                            | Check                                                                                  | Skill                                  |
| ---- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- | -------------------------------------- |
| [ ]  | 14   | `backends/laravel` from an OpenAPI Generator stub: migrations, models, policies and gates for every action, Sanctum SPA cookie auth, `ETag` and `If-Match` (412), Problem Details renderer, documents validated against the exported JSON Schema | PHPUnit feature tests per route and role                                               | api-design, auth                       |
| [ ]  | 15   | S3 disk (MinIO) presigned uploads, throttled forms with honeypot, `__test/reset` in the testing environment only, Dockerfile; CI job                                                                                                             | Full conformance green against `backends/laravel` with the rest adapter in cookie mode | file-upload-security, ci-cd-deployment |

### F. Studio sign-in, members and gate

| Done | Step | Build                                                                                                                                                                                                 | Check                                                                      | Skill                     |
| ---- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------- |
| [ ]  | 16   | Studio picks its adapter from env (`json-file`, `rest`, `supabase`); sign-in and sign-out screens; route guard when `me()` is null; a 401 mid-session returns to sign-in without losing unsaved edits | Playwright against `backends/hono-postgres`: sign in, edit, save, sign out | auth, frontend-security   |
| [ ]  | 17   | Members panel for owners and admins: list members, change a role (owners locked for admins), server errors shown inline; step 23's gating now reads the server's role                                 | Tests per role; an editor sees no members panel; a forced call gets 403    | auth, accessibility       |
| [ ]  | 18   | Phase gate: CI matrix runs conformance against memory, json-file, hono-postgres, supabase and laravel; the studio e2e specs run against one real backend                                              | Every matrix job green                                                     | testing, ci-cd-deployment |

## Decisions

- Phase 3 builds the whole contract at the data level, because the conformance cases in PLAN.md need it ("block an editor from publishing", "roll back"). Publish copies the draft to published and stores a version; rollback restores a version to both. Phase 4 adds the studio side: Publish with a diff summary, version history, static export.
- Uploads (to confirm): `uploadAsset` is replaced by `createUpload` and `completeUpload` from PLAN.md, because Supabase and S3 storage take the file directly. `completeUpload` validates (type by magic bytes, size, SVG sanitising) and records the asset as sent. Optimisation and generated posters stay in Phase 4's asset pipeline; conformance checks "optimise" from Phase 4.
- Forms (to confirm): PLAN.md's block table puts `form.*` in Phase 3, its roadmap puts forms in Phase 4. Here the contract and every backend accept `submitForm` (rate-limited, honeypot), so conformance covers it. The `form.contact` block, its inspector and the submissions view in the studio wait for Phase 4. The submissions list endpoint is added then.
- Members (to confirm): `listMembers` and `setRole` only. Inviting a new user is not in the PLAN.md interface; backends create users with a seed command. Add invites as a later step if you want them in v1.
- Sign-in and members screens have no design in `docs/design/` (to confirm): design them on the canvas first, or build them plainly with shadcn/ui.
- `packages/contract` owns the request and response schemas; `packages/sdk` depends on it, as PLAN.md's "apps → sdk → contract".
- The rest of the tenant-ready model: every backend table carries `workspaceId`, with one workspace per install. No workspace UI.
- No `schemaVersion` bump expected: the site document does not change. If a step needs one, add a migration and a test (CLAUDE.md).
- New libraries (Hono, Drizzle, supabase-js, the S3 client, the Argon2 package, Laravel and its packages) are pinned to the latest stable when first installed. Record the versions here.
- Docker is needed for steps 9 to 15 (Postgres, MinIO, local Supabase). PHP and Composer are needed for steps 14 and 15.
- No GSAP.

## Notes
