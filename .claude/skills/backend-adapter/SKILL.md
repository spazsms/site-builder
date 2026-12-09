---
name: backend-adapter
description: Implement a Site Builder backend - a SiteDataProvider adapter in packages/sdk (such as supabase) or a REST backend that serves packages/contract/openapi.yaml - and run the conformance suite until it is green. Use when adding or changing an adapter, a backend, a contract route, roles or uploads.
---

# Add or change a backend

A backend is supported when the conformance suite passes against it (docs/PLAN.md). Apps only ever see `SiteDataProvider` from `@site-builder/sdk`; never call a database or fetch an API from an app.

## Two kinds of backend

| Kind | When | Where | How the suite reaches it |
| --- | --- | --- | --- |
| SDK adapter | The backend has its own client library (Supabase) | `packages/sdk/src/<name>.ts`, exported from `packages/sdk/src/index.ts` | A `ConformanceTarget` built from the adapter |
| REST backend | Any HTTP server | Its own folder; it implements `packages/contract/openapi.yaml` | `restTarget({ baseUrl, ... })`, or `npm run conformance -- --adapter=rest --base-url=...` |

## The contract

- Schemas, roles and limits: `packages/contract/src` (`schemas.ts`, `access.ts`). `ACCESS` gives the role each operation needs; `allows(operation, signedIn, role)` and `mayAssignRole(actor, from, to)` are the rules.
- Routes: `packages/contract/openapi.yaml`. Generate a REST server stub from it. After a schema change, run `npm run contract:build` and commit the file (CI fails on a stale one).
- The reference: `createProvider` in `packages/sdk/src/core.ts` (the local adapters' logic) and `createSiteDataMiddleware` in `packages/sdk/src/middleware.ts` (the REST routes). When unsure what an operation must do, read these.

## Rules every backend keeps

1. Check roles on the server (row-level security, policies or middleware). The studio hiding a button is not a check. The role check comes before the "site exists" check: a stranger gets 401 or 403, never 404.
2. Errors are Problem Details (RFC 9457), `application/problem+json`. A 422 has `errors: [{ pointer, detail }]`. A 429 has `Retry-After`. An SDK adapter throws the classes in `packages/sdk/src/errors.ts` (`errorFrom(status, body)` maps a status).
3. `saveDraft` is optimistic locking: a stale etag is 412 and changes nothing. Save, publish, rollback and set role are atomic.
4. Validate every body at the boundary: the site document with `SiteDocumentSchema` (or the exported JSON Schema), the rest with the contract schemas.
5. Uploads: `createUpload` signs one target (storage or a route of the backend) that expires; the file's bytes decide its type on `completeUpload` (`prepareUpload` in `packages/sdk/src/upload.ts`: GLB, PNG, JPEG, WebP, SVG rebuilt by the sanitiser). Never trust the name or the declared type. Refuse a file larger than announced.
6. Forms are public and rate-limited per client. Drop a submission that fills `HONEYPOT_FIELD`, answering 204 as usual.
7. A site keeps at least one owner. Admins cannot change owners or make one.
8. `POST /__test/reset` (or the target's `reset`) exists only in a test environment. It answers 404 everywhere else.
9. Secrets (service keys, database URLs) live only in the backend's environment, never in the studio bundle.

## Steps

1. Write the backend or adapter, one operation at a time, with the contract schemas.
2. Give the suite a target: an SDK adapter adds one next to the others in `packages/contract/conformance/src/targets.ts`, with a seed member per role and a `reset`. A REST backend seeds the same, turns on its test reset and sets `CONFORMANCE_TOKEN_<ROLE>`, `CONFORMANCE_USER_<ROLE>` and `CONFORMANCE_SITE_ID`.
3. Run `npm run conformance -- --adapter=<name>` (or `--adapter=rest --base-url=...`) and fix the backend until it is green. Never weaken the suite to pass: a failing case is a backend bug, or a contract change that needs its own commit (schema, `openapi.yaml`, every adapter).
4. Add a CI job that starts the backend and runs the suite against it.
5. Run `npm run check`.
