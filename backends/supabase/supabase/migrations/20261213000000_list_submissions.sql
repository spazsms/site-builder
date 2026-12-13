-- listSubmissions: owners and admins read the stored form submissions, newest first, 50 a page.
-- The cursor is the id of the last submission of the previous page (ids grow with each insert).
-- Entries that filled the honeypot are never stored, so they never appear here.
create function public.list_submissions(site_id text, form_id text default null, page_cursor text default null)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  after_id bigint;
  page json;
  last_id bigint;
  more boolean;
begin
  perform private.require('admin');
  perform private.site(site_id);
  if form_id is not null and form_id !~ '^[A-Za-z0-9_-]{1,100}$' then
    perform private.invalid('/formId', 'Not a valid form id');
  end if;
  if page_cursor is not null then
    if page_cursor !~ '^[0-9]{1,18}$' then perform private.invalid('/cursor', 'Unknown cursor'); end if;
    after_id := page_cursor::bigint;
  end if;

  with rows as (
    select s.id, s.form_id, s.data, s.created_at
    from public.form_submissions s
    where s.site_id = list_submissions.site_id
      and (list_submissions.form_id is null or s.form_id = list_submissions.form_id)
      and (after_id is null or s.id < after_id)
    order by s.id desc
    limit 51
  ), numbered as (
    select r.*, row_number() over (order by r.id desc) as n from rows r
  )
  select
    coalesce(json_agg(json_build_object(
      'id', n.id::text, 'formId', n.form_id, 'data', n.data,
      'createdAt', to_char(n.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    ) order by n.id desc) filter (where n.n <= 50), '[]'::json),
    min(n.id) filter (where n.n <= 50),
    count(*) > 50
  into page, last_id, more
  from numbered n;

  return json_build_object(
    'items', page,
    'nextCursor', case when more then last_id::text else null end
  );
end;
$$;

revoke execute on function public.list_submissions(text, text, text) from public;
grant execute on function public.list_submissions(text, text, text) to anon, authenticated, service_role;
