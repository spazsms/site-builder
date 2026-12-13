-- The JSON Schema describes a document's shape but not what is inside a block's props, so an editor
-- could save `{"href": "javascript:..."}` and publish it. Refuse, on save, a link that is not http(s),
-- mailto, tel or a path on the site, a link over 2048 characters, and any text over 10000 characters.
-- The same rules are in SiteDocumentSchema (packages/schema), which the other adapters run.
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
  -- Every `href` in a block's props: a safe scheme (or a path that is not `//host`), at most 2048 long.
  if exists (
    select 1
    from jsonb_path_query(doc, 'lax $.pages[*].sections[*].props.**.href') as link
    where jsonb_typeof(link) = 'string'
      and ((link #>> '{}') !~ '^(https?://|/([^/]|$)|mailto:|tel:)' or length(link #>> '{}') > 2048)
  ) then
    perform private.invalid('/pages', 'Unsafe link address', 'Invalid site document');
  end if;
  if exists (
    select 1
    from jsonb_path_query(doc, 'lax $.pages[*].sections[*].props.** ? (@.type() == "string")') as text
    where length(text #>> '{}') > 10000
  ) then
    perform private.invalid('/pages', 'Text is too long', 'Invalid site document');
  end if;
end;
$$;
