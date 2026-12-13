-- What save_draft refuses inside a block's props (see migrations/20261213100000_unsafe_links.sql).
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

create function pg_temp.with_props(props jsonb) returns jsonb
language sql stable as $$
  select jsonb_set(
    published,
    '{pages,0,sections}',
    (published #> '{pages,0,sections}') || jsonb_build_array(jsonb_build_object('id', 'hostile', 'type', 'content.nav', 'props', props))
  )
  from public.sites where id = 'site_blank'
$$;

select lives_ok(
  $$select private.validate_document('site_blank', pg_temp.with_props('{"brand":"x","links":[{"label":"a","href":"https://example.com/a"},{"label":"b","href":"/specs"},{"label":"c","href":"mailto:hi@example.com"},{"label":"d","href":"tel:+15551234"}]}'))$$,
  'http, a path, mailto and tel links are accepted'
);
select throws_ok(
  $$select private.validate_document('site_blank', pg_temp.with_props('{"brand":"x","links":[{"label":"a","href":"javascript:alert(1)"}]}'))$$,
  'PT422', null, 'a javascript: link is refused'
);
select throws_ok(
  $$select private.validate_document('site_blank', pg_temp.with_props('{"brand":"x","links":[{"label":"a","href":"JaVaScRiPt:alert(1)"}]}'))$$,
  'PT422', null, 'a mixed-case javascript: link is refused'
);
select throws_ok(
  $$select private.validate_document('site_blank', pg_temp.with_props('{"brand":"x","links":[{"label":"a","href":" javascript:alert(1)"}]}'))$$,
  'PT422', null, 'a link with a leading space is refused'
);
select throws_ok(
  $$select private.validate_document('site_blank', pg_temp.with_props('{"brand":"x","links":[{"label":"a","href":"data:text/html,<script>alert(1)</script>"}]}'))$$,
  'PT422', null, 'a data: link is refused'
);
select throws_ok(
  $$select private.validate_document('site_blank', pg_temp.with_props('{"brand":"x","links":[{"label":"a","href":"//evil.example/x"}]}'))$$,
  'PT422', null, 'a protocol-relative link is refused'
);
select throws_ok(
  $$select private.validate_document('site_blank', pg_temp.with_props(jsonb_build_object('brand', 'x', 'links', jsonb_build_array(jsonb_build_object('label', 'a', 'href', 'https://example.com/' || repeat('a', 2100))))))$$,
  'PT422', null, 'a link over 2048 characters is refused'
);
select throws_ok(
  $$select private.validate_document('site_blank', pg_temp.with_props(jsonb_build_object('brand', repeat('x', 10001), 'links', '[]'::jsonb)))$$,
  'PT422', null, 'a text over 10000 characters is refused'
);

select * from finish();
rollback;
