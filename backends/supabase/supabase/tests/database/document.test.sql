-- What save_draft refuses in a document (see migrations/20261219110000_canvas_documents.sql).
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- The seed's home page is a canvas page, which holds no sections: these tests make it a section page.
create function pg_temp.with_props(props jsonb) returns jsonb
language sql stable as $$
  select jsonb_set(
    published #- '{pages,0,canvas}',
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

-- Canvas pages: the same bad documents that packages/schema/src/canvas.test.ts refuses.
create function pg_temp.button(id text, action jsonb) returns jsonb
language sql immutable as $$
  select jsonb_build_object('id', id, 'x', 0, 'y', 0, 'w', 160, 'h', 46, 'type', 'button', 'label', 'x',
    'look', 'filled', 'size', 'm', 'bg', null, 'fg', null, 'radius', 16, 'action', action)
$$;
create function pg_temp.shape(id text, variadic items jsonb[] default '{}') returns jsonb
language sql immutable as $$
  select jsonb_build_object('id', id, 'x', 0, 'y', 0, 'w', 480, 'h', 360, 'type', 'rect', 'name', id,
    'pinned', true, 'fill', null, 'points', '[]'::jsonb, 'items', to_jsonb(items))
$$;
-- The seed's home page as a canvas page with `shapes`, and one modal `m` with `modal_shapes`.
create function pg_temp.canvas(shapes jsonb, modal_shapes jsonb default '[]') returns jsonb
language sql stable as $$
  select published
    || jsonb_build_object('pages', jsonb_build_array((published #> '{pages,0}')
      || jsonb_build_object('canvas', jsonb_build_object('w', 960, 'h', 1200, 'shapes', shapes))))
    || jsonb_build_object('modals', jsonb_build_array(jsonb_build_object('id', 'm', 'name', 'Modal',
      'frame', jsonb_build_object('w', 480, 'h', 360, 'shapes', modal_shapes))))
  from public.sites where id = 'site_blank'
$$;
create function pg_temp.check_canvas(shapes jsonb, modal_shapes jsonb default '[]') returns void
language sql stable as $$ select private.validate_document('site_blank', pg_temp.canvas(shapes, modal_shapes)) $$;

select lives_ok(
  $$select pg_temp.check_canvas(
    jsonb_build_array(pg_temp.shape('a', pg_temp.button('b', '{"type":"modal","modalId":"m"}'), pg_temp.button('c', '{"type":"link","href":"/specs"}'))),
    jsonb_build_array(pg_temp.shape('d', pg_temp.button('e', '{"type":"close"}'))))$$,
  'a canvas page with a modal is accepted'
);
select lives_ok(
  $$select pg_temp.check_canvas(jsonb_build_array(pg_temp.shape('a', pg_temp.button('b', '{"type":"page","pageId":"gone"}'))))$$,
  'an action with a missing target is accepted'
);
select lives_ok(
  $$select pg_temp.check_canvas(jsonb_build_array(pg_temp.shape('a') || '{"fill":"#C6CEDB"}'))$$,
  'a colour in capitals is accepted, as in the Zod schema'
);
select throws_ok(
  $$select pg_temp.check_canvas(jsonb_build_array(pg_temp.shape('a', pg_temp.button('b', '{"type":"link","href":"javascript:alert(1)"}'))))$$,
  'PT422', null, 'a javascript: link in an action is refused'
);
select throws_ok(
  $$select pg_temp.check_canvas(jsonb_build_array(pg_temp.shape('a'), pg_temp.shape('a')))$$,
  'PT422', null, 'a shape id used twice is refused'
);
select throws_ok(
  $$select pg_temp.check_canvas(jsonb_build_array(pg_temp.shape('a', pg_temp.button('a', '{"type":"none"}'))))$$,
  'PT422', null, 'an item with the id of a shape is refused'
);
select throws_ok(
  $$select pg_temp.check_canvas(jsonb_build_array(pg_temp.shape('m')))$$,
  'PT422', null, 'a shape with the id of a modal is refused'
);
select throws_ok(
  $$select pg_temp.check_canvas(jsonb_build_array(pg_temp.shape('a')), jsonb_build_array(pg_temp.shape('b', pg_temp.button('a', '{"type":"none"}'))))$$,
  'PT422', null, 'an id used on a page and in a modal is refused'
);
select throws_ok(
  $$select pg_temp.check_canvas(jsonb_build_array(pg_temp.shape('a', pg_temp.button('b', '{"type":"close"}'))))$$,
  'PT422', null, 'a close action outside a modal is refused'
);
select throws_ok(
  $$select private.validate_document('site_blank', jsonb_set(pg_temp.canvas('[]'), '{pages,0,sections}', '[{"id":"s","type":"content.nav","props":{}}]'))$$,
  'PT422', null, 'a canvas page with sections is refused'
);
select throws_ok(
  $$select pg_temp.check_canvas((select jsonb_agg(pg_temp.shape('s' || i)) from generate_series(1, 201) i))$$,
  'PT422', null, 'more than 200 shapes are refused'
);
select throws_ok(
  $$select pg_temp.check_canvas(jsonb_build_array(pg_temp.shape('a') || '{"x": 20001}'))$$,
  'PT422', null, 'a shape beyond 20 000 px is refused'
);
select throws_ok(
  $$select private.validate_document('site_blank', jsonb_set(published, '{site,name}', to_jsonb(repeat('x', 10001)))) from public.sites where id = 'site_blank'$$,
  'PT422', null, 'a text over 10000 characters outside the props is refused'
);

select * from finish();
rollback;
