-- The backend contract (packages/contract) on Supabase. Clients read and write only through the
-- functions below (`supabase.rpc`), which check the caller's role first, then work in one
-- transaction. Row-level security on every table lets a signed-in member read what their role
-- allows and nothing else; no client may write a table directly.
--
-- Errors use PostgREST's custom codes: `PT<status>` becomes that HTTP status (PT401, PT403, PT404,
-- PT412, PT422). A 422 carries `{"errors":[{"pointer","detail"}]}` in its details.
--
-- shortcut: one workspace per install (as docs/PLAN.md); a user's role is their membership in it.
-- Several workspaces need the role looked up through the site's workspace.

create extension if not exists pg_jsonschema with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Tables

create domain public.contract_id as text check (value ~ '^[A-Za-z0-9_-]{1,100}$');
create domain public.member_role as text check (value in ('owner', 'admin', 'editor', 'viewer'));

create table public.workspaces (
  id public.contract_id primary key,
  name text not null check (char_length(name) between 1 and 200)
);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 200)
);

create table public.members (
  workspace_id public.contract_id not null references public.workspaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role public.member_role not null,
  primary key (workspace_id, user_id)
);
create index members_user_id on public.members (user_id);

create table public.sites (
  id public.contract_id primary key,
  workspace_id public.contract_id not null references public.workspaces on delete cascade,
  draft jsonb not null,
  draft_etag text not null default gen_random_uuid()::text,
  published jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.versions (
  id uuid primary key default gen_random_uuid(),
  site_id public.contract_id not null references public.sites on delete cascade,
  workspace_id public.contract_id not null references public.workspaces on delete cascade,
  doc jsonb not null,
  note text check (char_length(note) <= 500),
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index versions_site_created on public.versions (site_id, created_at desc);

-- A file between createUpload and completeUpload: it sits in the private `uploads` bucket at `path`.
create table public.uploads (
  id uuid primary key default gen_random_uuid(),
  site_id public.contract_id not null references public.sites on delete cascade,
  workspace_id public.contract_id not null references public.workspaces on delete cascade,
  path text not null unique,
  name text not null check (char_length(name) between 1 and 200),
  content_type text not null check (char_length(content_type) <= 100),
  bytes integer not null check (bytes between 1 and 50000000),
  created_by uuid not null references auth.users on delete cascade,
  expires_at timestamptz not null
);

-- A checked file in the public `assets` bucket.
create table public.assets (
  id uuid primary key,
  site_id public.contract_id not null references public.sites on delete cascade,
  workspace_id public.contract_id not null references public.workspaces on delete cascade,
  kind text not null check (kind in ('model', 'image')),
  path text not null unique,
  url text not null,
  bytes integer not null check (bytes >= 0),
  content_type text not null check (char_length(content_type) <= 100),
  created_at timestamptz not null default clock_timestamp()
);
create index assets_site_created on public.assets (site_id, created_at);

create table public.form_submissions (
  id bigint generated always as identity primary key,
  site_id public.contract_id not null references public.sites on delete cascade,
  workspace_id public.contract_id not null references public.workspaces on delete cascade,
  form_id public.contract_id not null,
  data jsonb not null,
  -- A hash of the client's address, for the rate limit; never the address itself.
  client_key text not null,
  created_at timestamptz not null default now()
);
create index form_submissions_limit on public.form_submissions (site_id, client_key, created_at);

-- New users get a profile named from their sign-up metadata (or their email).
create function private.create_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name)
  values (
    new.id,
    left(coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1), 'User'), 200)
  );
  return new;
end;
$$;
create trigger create_profile after insert on auth.users
  for each row execute function private.create_profile();

-- Helpers (not exposed: the API serves only the public schema)

create function private.fail(status integer, message text, details json default null)
returns void
language plpgsql
as $$
begin
  raise exception using errcode = 'PT' || status, message = message, detail = coalesce(details::text, '');
end;
$$;

create function private.rank(role text)
returns integer
language sql
immutable
as $$ select array_position(array['viewer', 'editor', 'admin', 'owner'], role) $$;

create function private.my_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$ select role from public.members where user_id = auth.uid() limit 1 $$;

/** 401 when anonymous, 403 when the role is below `minimum`. Returns the caller's role. */
create function private.require(minimum text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  role text := private.my_role();
begin
  if auth.uid() is null then perform private.fail(401, 'Not signed in'); end if;
  if role is null or private.rank(role) < private.rank(minimum) then
    perform private.fail(403, 'Not allowed for your role');
  end if;
  return role;
end;
$$;

create function private.site(site_id text, lock boolean default false)
returns public.sites
language plpgsql
security definer
set search_path = ''
as $$
declare
  found public.sites;
begin
  if lock then
    select * into found from public.sites where id = site_id for update;
  else
    select * into found from public.sites where id = site_id;
  end if;
  if found.id is null then perform private.fail(404, format('Site %s not found', site_id)); end if;
  return found;
end;
$$;

create function private.invalid(pointer text, detail text, title text default 'Invalid request')
returns void
language sql
as $$
  select private.fail(422, title, json_build_object('errors', json_build_array(json_build_object('pointer', pointer, 'detail', detail))))
$$;

create function private.user_json(user_id uuid)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select json_build_object('id', user_id::text, 'name', coalesce((select name from public.profiles where id = user_id), 'Deleted user'))
$$;

create function private.version_json(v public.versions)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select json_strip_nulls(json_build_object(
    'id', v.id::text,
    'createdAt', to_char(v.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'createdBy', private.user_json(v.created_by),
    'note', v.note
  ))
$$;

/**
 * The checks SiteDocumentSchema makes that a JSON Schema cannot: the document's own site id,
 * unique page paths and unique section ids. Then the JSON Schema itself.
 */
create function private.validate_document(site_id text, doc jsonb)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  errors text[];
begin
  if octet_length(doc::text) > 5000000 then perform private.fail(413, 'Body too large'); end if;
  errors := extensions.jsonschema_validation_errors(private.site_document_schema(), doc::json);
  if cardinality(errors) > 0 then
    perform private.fail(422, 'Invalid site document', json_build_object(
      'errors', (select json_agg(json_build_object('pointer', '', 'detail', e)) from unnest(errors) e)
    ));
  end if;
  if doc #>> '{site,id}' <> site_id then
    perform private.invalid('/site/id', format('Document is for site %s, not %s', doc #>> '{site,id}', site_id), 'Invalid site document');
  end if;
  if (select count(*) <> count(distinct p ->> 'path') from jsonb_array_elements(doc -> 'pages') p) then
    perform private.invalid('/pages', 'Duplicate page path', 'Invalid site document');
  end if;
  if (
    select count(*) <> count(distinct s ->> 'id')
    from jsonb_array_elements(doc -> 'pages') p, jsonb_array_elements(p -> 'sections') s
  ) then
    perform private.invalid('/pages', 'Duplicate section id', 'Invalid site document');
  end if;
end;
$$;

create function private.release(site public.sites, doc jsonb, note text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  version public.versions;
begin
  update public.sites set published = doc, updated_at = now() where id = site.id;
  insert into public.versions (site_id, workspace_id, doc, note, created_by)
  values (site.id, site.workspace_id, doc, nullif(note, ''), auth.uid())
  returning * into version;
  return private.version_json(version);
end;
$$;

-- The contract, one function per SiteDataProvider method (see packages/contract/src/access.ts)

create function public.me()
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select case when auth.uid() is null or private.my_role() is null then null
    else json_build_object('user', private.user_json(auth.uid()), 'role', private.my_role()) end
$$;

create function public.get_published(site_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$ select (private.site(site_id)).published $$;

create function public.get_draft(site_id text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  site public.sites;
begin
  perform private.require('viewer');
  site := private.site(site_id);
  return json_build_object('doc', site.draft, 'etag', site.draft_etag);
end;
$$;

create function public.save_draft(site_id text, doc jsonb, etag text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  site public.sites;
  next_etag text := gen_random_uuid()::text;
begin
  perform private.require('editor');
  site := private.site(site_id, lock => true);
  if site.draft_etag <> etag then
    perform private.fail(412, 'Draft changed', json_build_object('detail', 'Reload the draft and try again.'));
  end if;
  perform private.validate_document(site_id, doc);
  update public.sites set draft = doc, draft_etag = next_etag, updated_at = now() where id = site_id;
  return next_etag;
end;
$$;

create function public.publish(site_id text, note text default null)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  site public.sites;
begin
  perform private.require('admin');
  site := private.site(site_id, lock => true);
  if char_length(note) > 500 then perform private.invalid('/note', 'At most 500 characters'); end if;
  return private.release(site, site.draft, note);
end;
$$;

create function public.list_versions(site_id text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require('viewer');
  perform private.site(site_id);
  return coalesce((
    select json_agg(private.version_json(v) order by v.created_at desc, v.id)
    from public.versions v where v.site_id = list_versions.site_id
  ), '[]'::json);
end;
$$;

create function public.rollback(site_id text, version_id text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  site public.sites;
  target public.versions;
begin
  perform private.require('admin');
  site := private.site(site_id, lock => true);
  select * into target from public.versions v where v.id::text = version_id and v.site_id = rollback.site_id;
  if target.id is null then perform private.fail(404, format('Version %s not found', version_id)); end if;
  -- The draft moves too, with a new etag, so an editor with the old draft open gets a conflict.
  update public.sites set draft = target.doc, draft_etag = gen_random_uuid()::text where id = site_id;
  return private.release(site, target.doc, format('Rollback to %s', version_id));
end;
$$;

create function public.list_members(site_id text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  site public.sites;
begin
  perform private.require('admin');
  site := private.site(site_id);
  return coalesce((
    select json_agg(json_build_object('user', private.user_json(m.user_id), 'role', m.role) order by private.rank(m.role) desc, m.user_id)
    from public.members m where m.workspace_id = site.workspace_id
  ), '[]'::json);
end;
$$;

create function public.set_role(site_id text, user_id text, role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor text;
  site public.sites;
  target public.members;
  owners integer;
begin
  actor := private.require('admin');
  site := private.site(site_id, lock => true);
  if role is null or role not in ('owner', 'admin', 'editor', 'viewer') then
    perform private.invalid('/role', 'Expected owner, admin, editor or viewer');
  end if;
  select * into target from public.members m
    where m.workspace_id = site.workspace_id and m.user_id::text = set_role.user_id;
  if target.user_id is null then perform private.fail(404, format('Member %s not found', user_id)); end if;
  -- mayAssignRole: admins cannot change owners or make one.
  if actor = 'admin' and (target.role = 'owner' or role = 'owner') then
    perform private.fail(403, 'Not allowed for your role');
  end if;
  select count(*) into owners from public.members m where m.workspace_id = site.workspace_id and m.role = 'owner';
  if target.role = 'owner' and role <> 'owner' and owners = 1 then
    perform private.fail(422, 'Last owner', json_build_object('errors', json_build_array(
      json_build_object('pointer', '/role', 'detail', 'A site needs at least one owner.')
    )));
  end if;
  update public.members m set role = set_role.role
    where m.workspace_id = target.workspace_id and m.user_id = target.user_id;
end;
$$;

create function public.create_upload(site_id text, name text, content_type text, bytes integer)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  site public.sites;
  upload public.uploads;
begin
  perform private.require('editor');
  site := private.site(site_id);
  if name is null or char_length(name) not between 1 and 200 then perform private.invalid('/name', 'Use 1-200 characters'); end if;
  if char_length(coalesce(content_type, '')) > 100 then perform private.invalid('/contentType', 'At most 100 characters'); end if;
  if bytes is null or bytes not between 1 and 50000000 then perform private.invalid('/bytes', 'Expected 1 to 50000000 bytes'); end if;
  delete from public.uploads where expires_at < now();
  insert into public.uploads (site_id, workspace_id, path, name, content_type, bytes, created_by, expires_at)
  values (site.id, site.workspace_id, '', name, coalesce(content_type, ''), bytes, auth.uid(), now() + interval '15 minutes')
  returning * into upload;
  update public.uploads set path = site.id || '/' || upload.id where id = upload.id returning * into upload;
  return json_build_object(
    'uploadId', upload.id::text,
    'path', upload.path,
    'expiresAt', to_char(upload.expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  );
end;
$$;

create function public.list_assets(site_id text)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require('viewer');
  perform private.site(site_id);
  return coalesce((
    select json_agg(json_build_object(
      'id', a.id::text, 'kind', a.kind, 'url', a.url, 'bytes', a.bytes, 'contentType', a.content_type,
      'createdAt', to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    ) order by a.created_at, a.id)
    from public.assets a where a.site_id = list_assets.site_id
  ), '[]'::json);
end;
$$;

-- Clients reach the contract only through these functions.
revoke execute on all functions in schema public from public;
grant execute on function
  public.me(), public.get_published(text), public.get_draft(text), public.save_draft(text, jsonb, text),
  public.publish(text, text), public.list_versions(text), public.rollback(text, text),
  public.list_members(text), public.set_role(text, text, text),
  public.create_upload(text, text, text, integer), public.list_assets(text)
  to anon, authenticated, service_role;

-- Row-level security: reads by role, no direct writes (completeUpload and forms run as the service
-- role in edge functions).

alter table public.workspaces enable row level security;
alter table public.profiles enable row level security;
alter table public.members enable row level security;
alter table public.sites enable row level security;
alter table public.versions enable row level security;
alter table public.uploads enable row level security;
alter table public.assets enable row level security;
alter table public.form_submissions enable row level security;

revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;

create policy "members read their workspace's profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or private.my_role() is not null);
create policy "admins read members; everyone reads their own row" on public.members for select to authenticated
  using (user_id = auth.uid() or private.rank(private.my_role()) >= private.rank('admin'));
create policy "viewers read versions" on public.versions for select to authenticated
  using (private.my_role() is not null);
create policy "viewers read assets" on public.assets for select to authenticated
  using (private.my_role() is not null);
-- Sites (draft and published in one row), uploads, form submissions and workspaces: no policy, so
-- functions only.

-- Storage: pending files in a private bucket, checked files in a public one.

/** Whether `path` is a live pending upload of the caller (the uploads table is hidden from clients). */
create function private.my_pending_upload(path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.uploads u
    where u.path = my_pending_upload.path and u.created_by = auth.uid() and u.expires_at > now()
  )
$$;

insert into storage.buckets (id, name, public, file_size_limit)
values ('uploads', 'uploads', false, 50000000), ('assets', 'assets', true, 50000000);

create policy "editors upload to their pending upload's path" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'uploads'
    and private.rank(private.my_role()) >= private.rank('editor')
    and private.my_pending_upload(name)
  );

-- Policies call these helpers as the caller; nothing else in `private` is callable by clients.
revoke execute on all functions in schema private from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.my_role(), private.rank(text), private.my_pending_upload(text)
  to anon, authenticated;
