# Supabase backend

The backend contract (`packages/contract`) on Supabase: Postgres, Auth and Storage. The `supabase` adapter in `packages/sdk` talks to it.

## How it is built

- `supabase/migrations/*_contract.sql`: tables (each with `workspace_id`), one `security definer` function per contract operation (`public.get_draft`, `public.save_draft`, `public.publish`, …), row-level security on every table, and the storage buckets. Every function checks the caller's role first (`private.require`), then works in one transaction.
- Errors are PostgREST custom codes: `PT401`, `PT403`, `PT404`, `PT412`, `PT413`, `PT422` become those HTTP statuses. A 422 has `{"errors":[{"pointer","detail"}]}` in `details`.
- `supabase/migrations/*_site_document_schema.sql`: the site document's JSON Schema. `save_draft` checks every draft against it with `pg_jsonschema`. It is generated from `SiteDocumentSchema`: after a schema change, run `npm run schema:migration -w backends/supabase` (a test fails until you do).
- Storage: `uploads` (private) holds files between `create_upload` and completion. A client may write only its own pending upload's path. `assets` (public) holds checked files; only the service role writes it.
- One workspace per install: a user's role is their membership in it.

## Local development

You need Docker (for example Colima) and the Supabase CLI.

```sh
npm run start -w backends/supabase     # supabase start, without the services we do not use
npm run reset -w backends/supabase     # re-apply migrations and supabase/seed.sql
npm run test:db -w backends/supabase   # pgTAP tests in supabase/tests/database
npm run stop -w backends/supabase
```

`supabase/seed.sql` runs only locally. It creates `owner@`, `admin@`, `editor@` and `viewer@site-builder.test` (password `local-only-password`) and `public.test_reset()`, which puts `templates/blank.json` back as site `site_blank`. Never add these to a hosted project.

The pgTAP file is generated: change `supabase/tests/generate_contract_test.py`, then run `python3 supabase/tests/generate_contract_test.py` from this folder.
