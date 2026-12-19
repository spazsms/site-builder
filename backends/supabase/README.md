# Supabase backend

The backend contract (`packages/contract`) on Supabase: Postgres, Auth and Storage. The `supabase` adapter in `packages/sdk` talks to it.

## How it is built

- `supabase/migrations/*_contract.sql`: tables (each with `workspace_id`), one `security definer` function per contract operation (`public.get_draft`, `public.save_draft`, `public.publish`, …), row-level security on every table, and the storage buckets. Every function checks the caller's role first (`private.require`), then works in one transaction.
- Errors are PostgREST custom codes: `PT401`, `PT403`, `PT404`, `PT412`, `PT413`, `PT422` become those HTTP statuses. A 422 has `{"errors":[{"pointer","detail"}]}` in `details`.
- `supabase/migrations/*_site_document_schema.sql`: the site document's JSON Schema. `save_draft` checks every draft against it with `pg_jsonschema`. It is generated from `SiteDocumentSchema`: after a schema change, run `npm run schema:migration -w backends/supabase` (a test fails until you do). A new `schemaVersion` also needs an `update` of the stored documents in `sites` and `versions` (see `*_canvas_documents.sql`): publish and rollback check them again, and refuse an old version.
- Storage: `uploads` (private) holds files between `create_upload` and completion. A client may write only its own pending upload's path. `assets` (public) holds checked files; only the service role writes it.
- One workspace per install: a user's role is their membership in it.
- Edge functions (`src/functions/`): `complete-upload` checks a sent file with the SDK's `prepareUpload` (type from its bytes, SVG rebuilt) and moves it to `assets`; `submit-form` validates a submission, drops a filled honeypot and rate-limits each client per site (`FORM_LIMIT_MAX`, default 10, per `FORM_LIMIT_WINDOW_SECONDS`, default 60). Role checks stay in the database functions they call. `npm run build:functions` bundles them into `supabase/functions/` (git-ignored); the edge runtime loads them at `supabase start`.
- `complete-upload` hands models and images to the asset pipeline when `ASSET_PIPELINE_URL` and `ASSET_PIPELINE_TOKEN` are set (function secrets): it signs a download URL for the pending file and an upload URL for its place in `assets`, and the service (`packages/asset-pipeline`) reads, optimises and writes it. A failing pipeline fails the upload; an unset one stores the file as sent. SVG never goes to it. Locally `npm run start` also builds and runs the image as the container `site-builder-asset-pipeline` on the stack's network (`scripts/pipeline.sh`, secrets in `config.jsonc`); `npm run stop` removes it. A hosted project needs the image on a container host the edge functions can reach, with `ALLOWED_HOSTS` set to the project's Storage host.
- Asset URLs start with `PUBLIC_SUPABASE_URL` (set locally in `config.jsonc`), else `SUPABASE_URL`.

## Local development

You need Docker (for example Colima) and the Supabase CLI.

```sh
npm run start -w backends/supabase     # build the edge functions, then supabase start without the services we do not use
npm run reset -w backends/supabase     # re-apply migrations and supabase/seed.sql
npm run test:db -w backends/supabase   # pgTAP tests in supabase/tests/database
npm run conformance -- --adapter=supabase   # from the repo root: the conformance suite against the local stack
npm run stop -w backends/supabase
```

`supabase/seed.sql` runs only locally. It creates `owner@`, `admin@`, `editor@` and `viewer@site-builder.test` (password `local-only-password`) and `public.test_reset()`, which puts `templates/blank.json` back as site `site_blank`. `public.test_seed_submissions(site, form, amount)` lets the conformance suite page through more submissions than the form rate limit allows. Never add these to a hosted project.

The pgTAP file is generated: change `supabase/tests/generate_contract_test.py`, then run `python3 supabase/tests/generate_contract_test.py` from this folder.
