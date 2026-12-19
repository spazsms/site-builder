-- Schema version 3: canvas pages and modals.
--
-- 1. The link and text limits cover the whole document, not only block props, and the rules that a
--    JSON Schema cannot say are checked here. The same rules are in SiteDocumentSchema
--    (packages/schema), which the other adapters run.
-- 2. Stored documents move to version 3, as MIGRATIONS[2] does on read. publish and rollback check
--    the stored document again, so a draft or a version left at version 2 would be refused.
create or replace function private.validate_document(site_id text, doc jsonb)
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
  -- Shapes, items and modals share one set of ids, so an action can name its target by id alone.
  if exists (
    select 1
    from (
      select jsonb_path_query(doc, 'lax $.pages[*].canvas.shapes[*].id')
      union all select jsonb_path_query(doc, 'lax $.pages[*].canvas.shapes[*].items[*].id')
      union all select jsonb_path_query(doc, 'lax $.modals[*].id')
      union all select jsonb_path_query(doc, 'lax $.modals[*].frame.shapes[*].id')
      union all select jsonb_path_query(doc, 'lax $.modals[*].frame.shapes[*].items[*].id')
    ) as used(id)
    group by id
    having count(*) > 1
  ) then
    perform private.invalid('', 'Duplicate canvas id', 'Invalid site document');
  end if;
  if jsonb_path_exists(doc, 'lax $.pages[*] ? (exists(@.canvas) && exists(@.sections[*]))') then
    perform private.invalid('/pages', 'A canvas page has no sections', 'Invalid site document');
  end if;
  if jsonb_path_exists(doc, 'lax $.pages[*].canvas.shapes[*].items[*].action ? (@.type == "close")') then
    perform private.invalid('/pages', 'Only an item in a modal can close it', 'Invalid site document');
  end if;
  -- Every `href`, in a block's props or in an action: a safe scheme (or a path that is not
  -- `//host`), at most 2048 long.
  if exists (
    select 1
    from jsonb_path_query(doc, 'lax $.**.href') as link
    where jsonb_typeof(link) = 'string'
      and ((link #>> '{}') !~ '^(https?://|/([^/]|$)|mailto:|tel:)' or length(link #>> '{}') > 2048)
  ) then
    perform private.invalid('', 'Unsafe link address', 'Invalid site document');
  end if;
  if exists (
    select 1
    from jsonb_path_query(doc, 'lax $.** ? (@.type() == "string")') as text
    where length(text #>> '{}') > 10000
  ) then
    perform private.invalid('', 'Text is too long', 'Invalid site document');
  end if;
end;
$$;

update public.sites
set draft = '{"modals": []}'::jsonb || draft || '{"schemaVersion": 3}'::jsonb
where draft -> 'schemaVersion' = '2'::jsonb;
update public.sites
set published = '{"modals": []}'::jsonb || published || '{"schemaVersion": 3}'::jsonb
where published -> 'schemaVersion' = '2'::jsonb;
update public.versions
set doc = '{"modals": []}'::jsonb || doc || '{"schemaVersion": 3}'::jsonb
where doc -> 'schemaVersion' = '2'::jsonb;
