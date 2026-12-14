---
title: Writing an adapter
description: Implement a backend and prove it with the conformance suite.
---

A backend is supported when the conformance suite passes against it. Apps only ever see `SiteDataProvider` from `@site-builder/sdk`. They never call a database or fetch an API themselves.

## Two kinds of backend

| Kind         | When                                              | Where                                                                   | How the suite reaches it                                 |
| ------------ | ------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------- |
| SDK adapter  | The backend has its own client library (Supabase) | `packages/sdk/src/<name>.ts`, exported from `packages/sdk/src/index.ts` | A `ConformanceTarget` built from the adapter             |
| REST backend | Any HTTP server                                   | Its own folder; it implements `packages/contract/openapi.yaml`          | `npm run conformance -- --adapter=rest --base-url=<url>` |

## The contract

- Schemas, roles and limits are in `packages/contract/src` (`schemas.ts`, `access.ts`). `ACCESS` gives the role each operation needs. `allows(operation, signedIn, role)` and `mayAssignRole(actor, from, to)` are the rules.
- Routes are in `packages/contract/openapi.yaml`, rendered on the [contract reference](/reference/contract/). After a schema change, run `npm run contract:build` and commit the file; CI fails on a stale one.
- The working reference is `createProvider` in `packages/sdk/src/core.ts` (the logic of the local adapters) and `createSiteDataMiddleware` in `packages/sdk/src/middleware.ts` (the REST routes). When you are unsure what an operation must do, read these.

## Rules every backend keeps

1. **Check roles on the server** (row-level security, policies or middleware). A hidden button in the studio is not a check. The role check comes before the "site exists" check: a stranger gets 401 or 403, never 404.
2. **Errors are Problem Details** (RFC 9457, `application/problem+json`). A 422 has `errors: [{ pointer, detail }]`. A 429 has `Retry-After`. An SDK adapter throws the classes in `packages/sdk/src/errors.ts`; `errorFrom(status, body)` maps a status to one.
3. **`saveDraft` is optimistic locking.** A stale etag is 412 and changes nothing. Save, publish, rollback and set role are atomic.
4. **Validate every body at the boundary.** The site document with `SiteDocumentSchema` (or its exported JSON Schema, see the [site document reference](/reference/site-document/)), everything else with the contract schemas.
5. **Uploads.** `createUpload` signs one target that expires. On `completeUpload` the file's bytes decide its type (`prepareUpload` in `packages/sdk/src/upload.ts`: GLB, PNG, JPEG, WebP, and SVG rebuilt by the sanitiser). Never trust the name or the declared type. Refuse a file larger than announced.
6. **Forms are public and rate-limited** per client. Drop a submission that fills `HONEYPOT_FIELD`, and answer 204 as usual.
7. **A site keeps at least one owner.** Admins cannot change owners or make one.
8. **`POST /__test/reset`** (or the target's `reset`) exists only in a test environment. It answers 404 everywhere else.
9. **Secrets** (service keys, database URLs) live only in the backend's environment, never in the studio bundle.

## Steps

1. Write the backend or adapter one operation at a time, with the contract schemas.
2. Give the suite a target. An SDK adapter adds one next to the others in `packages/contract/conformance/src/targets.ts`, with a seed member for each role and a `reset`. A REST backend seeds the same members, turns on its test reset and sets `CONFORMANCE_TOKEN_<ROLE>`, `CONFORMANCE_USER_<ROLE>` and `CONFORMANCE_SITE_ID`.
3. Run `npm run conformance -- --adapter=<name>` (or `--adapter=rest --base-url=<url>`) and fix the backend until it is green. Do not weaken the suite to pass. A failing case is a backend bug, or a contract change that needs its own commit (the schema, `openapi.yaml` and every adapter).
4. Add a CI job that starts the backend and runs the suite against it.
5. Run `npm run check`.
