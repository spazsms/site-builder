-- The backend review of phase 5 (see migrations/20261213110000_security_review.sql).
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- 1. Functions a client must not call.
select is(
  has_function_privilege('anon', 'public.finish_upload(text,text,text,text,integer,integer,text)', 'execute')
    or has_function_privilege('authenticated', 'public.finish_upload(text,text,text,text,integer,integer,text)', 'execute'),
  false, 'finish_upload is not executable by anon or authenticated'
);
select is(
  has_function_privilege('anon', 'public.record_submission(text,text,jsonb,text,integer,integer)', 'execute')
    or has_function_privilege('authenticated', 'public.record_submission(text,text,jsonb,text,integer,integer)', 'execute'),
  false, 'record_submission is not executable by anon or authenticated'
);
select is(
  has_function_privilege('service_role', 'public.finish_upload(text,text,text,text,integer,integer,text)', 'execute')
    and has_function_privilege('service_role', 'public.record_submission(text,text,jsonb,text,integer,integer)', 'execute'),
  true, 'the service role still runs both'
);
select is(
  has_function_privilege('anon', 'private.site_document_schema()', 'execute'),
  false, 'a private helper is not executable by anon'
);
select is(
  has_function_privilege('authenticated', 'private.my_role()', 'execute'),
  true, 'the helpers the row policies call still are'
);
create function public.zz_probe() returns void language sql as 'select 1';
select is(
  has_function_privilege('anon', 'public.zz_probe()', 'execute') or has_function_privilege('authenticated', 'public.zz_probe()', 'execute'),
  false, 'a function added to public later is not executable by clients by default'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}';
select throws_ok(
  $$select public.finish_upload('00000000-0000-4000-8000-0000000000aa', 'image', 'x/y.png', 'https://evil.example/y.png', 1, 1, 'image/png')$$,
  '42501', null, 'an editor cannot register an asset by calling finish_upload'
);
select throws_ok(
  $$select public.record_submission('site_blank', 'contact', '{"a":"b"}', 'any-key', 1000, 60)$$,
  '42501', null, 'an editor cannot store a submission past the rate limit'
);
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok(
  $$select public.record_submission('site_blank', 'contact', '{"a":"b"}', 'any-key', 1000, 60)$$,
  '42501', null, 'anonymous cannot call record_submission directly'
);
reset role;

-- 2. publish and rollback check what they release.
create function pg_temp.unsafe_doc() returns jsonb
language sql stable as $$
  select jsonb_set(
    published,
    '{pages,0,sections}',
    jsonb_build_array(jsonb_build_object('id', 'hostile', 'type', 'content.nav',
      'props', '{"brand":"x","links":[{"label":"a","href":"javascript:alert(1)"}]}'::jsonb))
  )
  from public.sites where id = 'site_blank'
$$;

update public.sites set draft = pg_temp.unsafe_doc() where id = 'site_blank';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok($$select public.publish('site_blank')$$, 'PT422', null, 'publish refuses a stored draft with an unsafe link');
reset role;

insert into public.versions (id, site_id, workspace_id, doc)
select '00000000-0000-4000-8000-0000000000bb', id, workspace_id, pg_temp.unsafe_doc() from public.sites where id = 'site_blank';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$select public.rollback('site_blank', '00000000-0000-4000-8000-0000000000bb')$$,
  'PT422', null, 'rollback refuses a stored version with an unsafe link'
);
reset role;
select is(
  (select published #>> '{pages,0,sections}' from public.sites where id = 'site_blank'), '[]',
  'and the published document did not change'
);

-- 3. The public bucket.
select is(
  (select allowed_mime_types from storage.buckets where id = 'assets'),
  array[
    'model/gltf-binary', 'image/png', 'image/jpeg', 'image/webp', 'image/svg+xml',
    'image/gif', 'video/mp4', 'video/webm', 'application/pdf'
  ],
  'the assets bucket takes only the types the upload check produces'
);

-- 4. The kinds of an asset: the new ones are allowed, and nothing else is.
select is(
  (select pg_get_constraintdef(oid) from pg_constraint where conname = 'assets_kind_check'),
  $$CHECK ((kind = ANY (ARRAY['model'::text, 'image'::text, 'gif'::text, 'video'::text, 'pdf'::text])))$$,
  'an asset is a model, an image, a GIF, a video or a PDF'
);

select * from finish();
rollback;
