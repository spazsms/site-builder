-- Assets record the size as uploaded (`original_bytes`) next to the stored size (`bytes`): they
-- differ when the asset pipeline compressed the file. Files stored before this were stored as sent.
alter table public.assets add column original_bytes integer;
update public.assets set original_bytes = bytes where true;
alter table public.assets
  alter column original_bytes set not null,
  add constraint assets_original_bytes_check check (original_bytes >= 0);

drop function public.finish_upload(text, text, text, text, integer, text);

/** Service role only: records the checked file and forgets the pending upload. */
create function public.finish_upload(
  upload_id text, kind text, path text, url text, bytes integer, original_bytes integer, content_type text
)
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
  insert into public.assets (id, site_id, workspace_id, kind, path, url, bytes, original_bytes, content_type)
  values (upload.id, upload.site_id, upload.workspace_id, kind, path, url, bytes, original_bytes, content_type)
  returning * into asset;
  return json_build_object(
    'id', asset.id::text, 'kind', asset.kind, 'url', asset.url, 'bytes', asset.bytes,
    'originalBytes', asset.original_bytes, 'contentType', asset.content_type,
    'createdAt', to_char(asset.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  );
end;
$$;

revoke execute on function public.finish_upload(text, text, text, text, integer, integer, text) from public;
grant execute on function public.finish_upload(text, text, text, text, integer, integer, text) to service_role;

create or replace function public.list_assets(site_id text)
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
      'id', a.id::text, 'kind', a.kind, 'url', a.url, 'bytes', a.bytes,
      'originalBytes', a.original_bytes, 'contentType', a.content_type,
      'createdAt', to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    ) order by a.created_at, a.id)
    from public.assets a where a.site_id = list_assets.site_id
  ), '[]'::json);
end;
$$;
