---
title: Backends
description: The backend contract, running Supabase locally, a hosted project and the asset pipeline.
---

The studio and the public site never talk to a database. They talk to a `SiteDataProvider` from `@site-builder/sdk`, and a backend sits behind it. Three adapters ship:

| Adapter     | Use it for                                                                 |
| ----------- | -------------------------------------------------------------------------- |
| `json-file` | Local development: files under `apps/studio/.data`. No sign-in, one owner. |
| `supabase`  | The reference production backend: Postgres, Auth and Storage on Supabase.  |
| `rest`      | Any HTTP server that implements the contract.                              |

## The contract

A backend is the set of operations in the [contract reference](/reference/contract/): read the published site, read and save the draft, publish, list versions and roll back, upload files, list assets, submit and list forms, and manage members. The machine-readable file is `packages/contract/openapi.yaml`.

Three rules shape everything else:

- **Roles are checked on the server.** A visitor reads the published site. A viewer reads drafts. An editor saves them. An admin publishes and rolls back. An owner can do all of it.
- **Saving a draft uses an etag.** A save with a stale `If-Match` fails with 412 and changes nothing. That is how two editors avoid overwriting each other.
- **Errors are Problem Details** (RFC 9457, `application/problem+json`), and a 422 lists a JSON pointer and a message for each bad field.

A backend counts as supported when the conformance suite passes against it. Writing one is covered in [Writing an adapter](/guides/writing-an-adapter/).

## Supabase on your machine

You need Docker (for example Colima) and the Supabase CLI.

```sh
npm run start -w backends/supabase     # build the edge functions, start the stack and the asset pipeline
npm run reset -w backends/supabase     # re-apply the migrations and the seed
npm run test:db -w backends/supabase   # database tests (pgTAP)
npm run conformance -- --adapter=supabase
npm run stop -w backends/supabase
```

The seed creates four users, `owner@`, `admin@`, `editor@` and `viewer@site-builder.test`, all with the password `local-only-password`, and one site, `site_blank`. The seed runs only on your machine. Never apply it to a hosted project.

To make the studio use the local stack, copy `apps/studio/.env.example` to `apps/studio/.env.local` and set:

```sh
VITE_DATA_ADAPTER=supabase
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_KEY=<ANON_KEY from `supabase status` in backends/supabase>
```

The studio then asks you to sign in. The anon key is public by design.

To load a template into the Supabase site:

```sh
npm run template -- --adapter=supabase --site=site_blank --template=demo
```

It signs in as the seed owner. Set `SITE_EMAIL` and `SITE_PASSWORD` to use another account.

## A hosted Supabase project

This is the standard Supabase CLI flow. The repository's tests run against the local stack; they have not been run against a hosted project.

1. Create a project and note its URL and keys. Link the folder: `supabase link --project-ref <ref>` from `backends/supabase`.
2. Apply the migrations: `supabase db push`. This does not run `seed.sql`.
3. Build and deploy the two edge functions: `npm run build:functions -w backends/supabase`, then `supabase functions deploy complete-upload` and `supabase functions deploy submit-form`.
4. Set their secrets: copy `backends/supabase/.env.example` to `backends/supabase/.env`, fill it in, then `supabase secrets set --env-file backends/supabase/.env`. `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are set by the platform. Keep the service role key out of the repo and out of every `VITE_` variable.
5. In the dashboard, turn on email confirmation and keep the minimum password length at 12. The local config turns confirmation off only because it has no mail server.
6. Create the first site and owner. The contract has no "create site" call, so a site is created with SQL. Create a user in the dashboard (Authentication), copy their id, then run this from the repo root. It writes a blank site and makes that user its owner:

```js
// bootstrap.mjs: node bootstrap.mjs <site id> <workspace id> <user id> | psql "<database url>"
import { readFileSync } from "node:fs";
const [site, workspace, user] = process.argv.slice(2);
const doc = JSON.parse(readFileSync("templates/blank.json", "utf8"));
doc.site.id = site;
doc.site.workspaceId = workspace;
const json = JSON.stringify(doc).replaceAll("'", "''");
console.log(`insert into public.workspaces (id, name) values ('${workspace}', 'My workspace');
insert into public.sites (id, workspace_id, draft, published) values ('${site}', '${workspace}', '${json}', '${json}');
insert into public.members (workspace_id, user_id, role) values ('${workspace}', '${user}', 'owner');`);
```

7. Build the studio with `VITE_DATA_ADAPTER=supabase`, `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` set to the project's, and deploy it (see [Export and deploy](/guides/export-and-deploy/)).

One workspace per install: a person's role is their membership in it. Anyone can sign up, but a person with no membership can call nothing.

### Behind a proxy

The form function limits each client by the first value of `x-forwarded-for`. If your platform appends to that header instead of replacing it, a client can send its own value and dodge the limit. Look at the headers an edge function receives on your platform before you rely on the limit.

## The asset pipeline

When a model or an image is uploaded, an optional service optimises it: meshopt compression and a 2048 px texture limit for models, and a 2048 px limit with metadata stripped for images. Locally `npm run start -w backends/supabase` builds and runs it as a container. Without it, uploads are stored as sent.

For a hosted project, run the image on a container host the edge functions can reach (Fly.io and Cloud Run both fit):

```sh
docker build -t site-builder-asset-pipeline packages/asset-pipeline
docker run --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges \
  -p 8080:8080 -e PIPELINE_TOKEN=<a long random token> -e ALLOWED_HOSTS=<project>.supabase.co \
  site-builder-asset-pipeline
```

`ALLOWED_HOSTS` is the Storage host the service may fetch from and write to; it refuses any other. Then set `ASSET_PIPELINE_URL` and `ASSET_PIPELINE_TOKEN` as secrets of the `complete-upload` function. A failing pipeline fails the upload. The container runs as a non-root user and `GET /healthz` answers when it is up.

## The prompt box

The studio's "Ask Claude" box calls one optional method of the provider, `fillShape(siteId, request, signal)`, and shows only when the provider has it. The request and answer are `FillRequestSchema` and `FillResultSchema` in `packages/contract/src/fill.ts`. The memory adapter and the local studio answer from a fixed script (`packages/sdk/src/fill-script.ts`). There is no REST route and no Supabase function yet.

A real service implements `fillShape` in the adapter and keeps its API key on the server, never in the browser or the document. Parse its answer with `FillResultSchema`, check the caller's role and limit the rate. The answer chooses content, not positions: the studio places the items.

## A REST backend

Any server that implements `packages/contract/openapi.yaml` works. Generate a server stub from the file, implement each operation, and run `npm run conformance -- --adapter=rest --base-url=<url>` until it passes. `createRestProvider` in `@site-builder/sdk` is the client for it, and `npm run export` and the conformance suite use it. The studio itself connects to `json-file` or `supabase` today. [Writing an adapter](/guides/writing-an-adapter/) has the rules.
