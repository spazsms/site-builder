-- The two operations that run in edge functions (supabase/functions): completing an upload (the file
-- must be read to check its type) and submitting a form (rate-limited per client). The role check
-- stays here; the functions call these RPCs.

/** As the caller: the pending upload to check, if they may complete it. */
create function public.begin_complete_upload(site_id text, upload_id text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  upload public.uploads;
begin
  perform private.require('editor');
  perform private.site(site_id);
  select * into upload from public.uploads u
    where u.id::text = upload_id and u.site_id = begin_complete_upload.site_id and u.expires_at > now();
  if upload.id is null then perform private.fail(404, 'Upload not found'); end if;
  return json_build_object(
    'path', upload.path, 'name', upload.name, 'contentType', upload.content_type, 'bytes', upload.bytes
  );
end;
$$;

/** Service role only: records the checked file and forgets the pending upload. */
create function public.finish_upload(upload_id text, kind text, path text, url text, bytes integer, content_type text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  upload public.uploads;
  asset public.assets;
begin
  delete from public.uploads u where u.id::text = upload_id returning * into upload;
  if upload.id is null then perform private.fail(404, 'Upload not found'); end if;
  insert into public.assets (id, site_id, workspace_id, kind, path, url, bytes, content_type)
  values (upload.id, upload.site_id, upload.workspace_id, kind, path, url, bytes, content_type)
  returning * into asset;
  return json_build_object(
    'id', asset.id::text, 'kind', asset.kind, 'url', asset.url, 'bytes', asset.bytes,
    'contentType', asset.content_type,
    'createdAt', to_char(asset.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  );
end;
$$;

/**
 * Service role only: stores a submission unless this client already sent `max` in the last
 * `window_seconds`. Returns null when stored, else the seconds until the client may send again.
 */
create function public.record_submission(
  site_id text, form_id text, data jsonb, client_key text, max integer, window_seconds integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  site public.sites;
  oldest timestamptz;
begin
  site := private.site(site_id);
  -- One client at a time per site, so two requests cannot both pass the count.
  perform pg_advisory_xact_lock(hashtext(site_id || '|' || client_key));
  select min(created_at) into oldest from (
    select s.created_at from public.form_submissions s
    where s.site_id = record_submission.site_id and s.client_key = record_submission.client_key
      and s.created_at > now() - make_interval(secs => window_seconds)
    order by s.created_at desc limit max
  ) recent
  having count(*) >= max;
  if oldest is not null then
    return greatest(1, ceil(extract(epoch from oldest + make_interval(secs => window_seconds) - now()))::integer);
  end if;
  insert into public.form_submissions (site_id, workspace_id, form_id, data, client_key)
  values (site.id, site.workspace_id, form_id, data, client_key);
  return null;
end;
$$;

revoke execute on function public.begin_complete_upload(text, text), public.finish_upload(text, text, text, text, integer, text),
  public.record_submission(text, text, jsonb, text, integer, integer) from public;
grant execute on function public.begin_complete_upload(text, text) to authenticated, service_role;
grant execute on function public.finish_upload(text, text, text, text, integer, text),
  public.record_submission(text, text, jsonb, text, integer, integer) to service_role;
