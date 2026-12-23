-- Local development and tests only: `supabase db reset` runs this file; `supabase db push` never
-- does, so nothing here reaches a hosted project. The four users sign in with their email and the
-- password `local-only-password`.

-- One user per role: owner@, admin@, editor@ and viewer@site-builder.test.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'owner@site-builder.test', extensions.crypt('local-only-password', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Local owner"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'admin@site-builder.test', extensions.crypt('local-only-password', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Local admin"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'editor@site-builder.test', extensions.crypt('local-only-password', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Local editor"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'viewer@site-builder.test', extensions.crypt('local-only-password', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Local viewer"}', now(), now(), '', '', '', '');

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', '{"sub":"00000000-0000-4000-8000-000000000001","email":"owner@site-builder.test","email_verified":true}', 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', '{"sub":"00000000-0000-4000-8000-000000000002","email":"admin@site-builder.test","email_verified":true}', 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000003', '{"sub":"00000000-0000-4000-8000-000000000003","email":"editor@site-builder.test","email_verified":true}', 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000004', '{"sub":"00000000-0000-4000-8000-000000000004","email":"viewer@site-builder.test","email_verified":true}', 'email', now(), now(), now());

-- Back to the seed: templates/blank.json as draft and published, one member per role, no versions,
-- uploads, assets or submissions. Files already in storage stay. The conformance suite calls it
-- before every test (`POST /rest/v1/rpc/test_reset`); it exists only in this local database.
-- `where true`: the API refuses a DELETE without a WHERE clause (pg_safeupdate).
create or replace function public.test_reset()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.form_submissions where true;
  delete from public.assets where true;
  delete from public.uploads where true;
  delete from public.versions where true;
  delete from public.sites where true;
  delete from public.members where true;
  delete from public.workspaces where true;
  insert into public.workspaces (id, name) values ('ws_1', 'Local workspace');
  insert into public.members (workspace_id, user_id, role) values
    ('ws_1', '00000000-0000-4000-8000-000000000001', 'owner'),
    ('ws_1', '00000000-0000-4000-8000-000000000002', 'admin'),
    ('ws_1', '00000000-0000-4000-8000-000000000003', 'editor'),
    ('ws_1', '00000000-0000-4000-8000-000000000004', 'viewer');
  insert into public.sites (id, workspace_id, draft, published)
  values ('site_blank', 'ws_1', $blank${"schemaVersion":3,"site":{"id":"site_blank","workspaceId":"ws_1","name":"Untitled site","locale":"en"},"theme":{"colors":{"bg":"#ffffff","ink":"#111111","accent":"#2563eb"},"fonts":{"heading":"Inter","body":"Inter"},"radius":12,"motion":"full"},"pages":[{"id":"home","path":"/","seo":{"title":"Untitled site","description":""},"sections":[],"canvas":{"w":960,"h":1200,"shapes":[]}}],"modals":[],"assets":{}}$blank$::jsonb, $blank${"schemaVersion":3,"site":{"id":"site_blank","workspaceId":"ws_1","name":"Untitled site","locale":"en"},"theme":{"colors":{"bg":"#ffffff","ink":"#111111","accent":"#2563eb"},"fonts":{"heading":"Inter","body":"Inter"},"radius":12,"motion":"full"},"pages":[{"id":"home","path":"/","seo":{"title":"Untitled site","description":""},"sections":[],"canvas":{"w":960,"h":1200,"shapes":[]}}],"modals":[],"assets":{}}$blank$::jsonb);
end;
$$;
grant execute on function public.test_reset() to anon, authenticated, service_role;

-- Lets the conformance suite page through more submissions than the form rate limit allows.
create or replace function public.test_seed_submissions(site_id text, form_id text, amount integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.form_submissions (site_id, workspace_id, form_id, data, client_key)
  select s.id, s.workspace_id, test_seed_submissions.form_id, jsonb_build_object('n', n), 'seed'
  from public.sites s, generate_series(1, amount) n
  where s.id = test_seed_submissions.site_id;
end;
$$;
grant execute on function public.test_seed_submissions(text, text, integer) to anon, authenticated, service_role;

select public.test_reset();
