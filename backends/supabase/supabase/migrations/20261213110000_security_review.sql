-- Phase 5 step 7, the backend review.
--
-- 1. Supabase's default privileges grant EXECUTE on every new function in `public` straight to
--    anon and authenticated, so `revoke ... from public` never took it away. The two service-role
--    functions (finish_upload, record_submission) could be called by any client: an editor could
--    register any URL as a checked asset, and anyone could skip the form rate limit. Revoke them
--    for real, close the `private` helpers the same way, and stop the default for later functions.
-- 2. publish and rollback released whatever was stored without a second check. A version saved
--    before a rule existed (such as the unsafe link rule) went live unchecked.
-- 3. The public `assets` bucket accepted any content type; it now takes only what the upload
--    check can produce.

revoke execute on function
  public.finish_upload(text, text, text, text, integer, integer, text),
  public.record_submission(text, text, jsonb, text, integer, integer),
  public.begin_complete_upload(text, text)
  from anon, authenticated;
grant execute on function public.begin_complete_upload(text, text) to authenticated;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_role(), private.rank(text), private.my_pending_upload(text)
  to anon, authenticated;

-- Postgres also grants EXECUTE to PUBLIC on every new function; later migrations grant what they need.
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;

create or replace function private.release(site public.sites, doc jsonb, note text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  version public.versions;
begin
  perform private.validate_document(site.id, doc);
  update public.sites set published = doc, updated_at = now() where id = site.id;
  insert into public.versions (site_id, workspace_id, doc, note, created_by)
  values (site.id, site.workspace_id, doc, nullif(note, ''), auth.uid())
  returning * into version;
  return private.version_json(version);
end;
$$;

update storage.buckets
set allowed_mime_types = array['model/gltf-binary', 'image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
where id = 'assets';
