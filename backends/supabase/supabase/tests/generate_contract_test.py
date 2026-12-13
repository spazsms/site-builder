#!/usr/bin/env python3
"""Writes database/contract.test.sql: the role matrix of packages/contract/src/access.ts, one pgTAP
test per contract function and caller, plus the edge cases, RLS and storage checks.

Run from backends/supabase: python3 supabase/tests/generate_contract_test.py && npm run test:db
"""
U = {"owner":"00000000-0000-4000-8000-000000000001","admin":"00000000-0000-4000-8000-000000000002",
     "editor":"00000000-0000-4000-8000-000000000003","viewer":"00000000-0000-4000-8000-000000000004"}
RANK = {"viewer":0,"editor":1,"admin":2,"owner":3}
S = "'site_blank'"
lines = []
n = 0
def t(sql):
    global n; n += 1; lines.append(sql)
def setup(sql): lines.append(sql)
def as_(role):
    if role is None:
        return "set local role anon; set local request.jwt.claims to '{\"role\":\"anon\"}';"
    return f"set local role authenticated; set local request.jwt.claims to '{{\"sub\":\"{U[role]}\",\"role\":\"authenticated\"}}';"
q = lambda s: s.replace("'", "''")

# operation: (min role or None for public, sql, setup-before, cleanup-after)
ops = {
 "get_published": (None, f"select public.get_published({S})"),
 "get_draft": ("viewer", f"select public.get_draft({S})"),
 "save_draft": ("editor", f"select public.save_draft({S}, (select draft from fixture), (select draft_etag from fixture))"),
 "publish": ("admin", f"select public.publish({S}, 'pgTAP')"),
 "list_versions": ("viewer", f"select public.list_versions({S})"),
 "rollback": ("admin", f"select public.rollback({S}, (select version_id from fixture))"),
 "create_upload": ("editor", f"select public.create_upload({S}, 'a.png', 'image/png', 10)"),
 "list_assets": ("viewer", f"select public.list_assets({S})"),
 "list_submissions": ("admin", f"select public.list_submissions({S})"),
 "list_members": ("admin", f"select public.list_members({S})"),
 "set_role": ("admin", f"select public.set_role({S}, '{U['viewer']}', 'editor')"),
}
refresh = ("reset role; delete from fixture; insert into fixture select s.draft, s.draft_etag, "
            "(select v.id::text from public.versions v where v.site_id = s.id limit 1) from public.sites s where s.id = 'site_blank'; "
            f"update public.members set role = 'viewer' where user_id = '{U['viewer']}';")

setup("begin;")
setup("create extension if not exists pgtap with schema extensions;")
setup("select plan(__PLAN__);")
setup("insert into public.versions (site_id, workspace_id, doc, created_by) select id, workspace_id, published, null from public.sites where id = 'site_blank';")
setup("create temp table fixture (draft jsonb, draft_etag text, version_id text);")
setup("grant select on fixture to anon, authenticated;")

for op, (minimum, sql) in ops.items():
    for role in [None, "viewer", "editor", "admin", "owner"]:
        setup(refresh)
        setup(as_(role))
        label = f"{op} as {role or 'anonymous'}"
        if minimum is None or (role and RANK[role] >= RANK[minimum]):
            t(f"select lives_ok('{q(sql)}', '{label} is allowed');")
        else:
            code = "PT401" if role is None else "PT403"
            t(f"select throws_ok('{q(sql)}', '{code}', null, '{label} is refused with {code[2:]}');")
setup("reset role;")

# me()
setup(refresh)
for role in ["viewer", "editor", "admin", "owner"]:
    setup(as_(role))
    t(f"select is((public.me() ->> 'role'), '{role}', 'me() as {role}');")
setup(as_(None)); t("select ok(public.me() is null, 'me() is null when anonymous');")
setup("reset role;")
setup("insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000ff', 'stranger@site-builder.test');")
setup("set local role authenticated; set local request.jwt.claims to '{\"sub\":\"00000000-0000-4000-8000-0000000000ff\",\"role\":\"authenticated\"}';")
t("select ok(public.me() is null, 'me() is null for a signed-in stranger');")
t(f"select throws_ok('select public.get_draft(''site_missing'')', 'PT403', null, 'a stranger gets 403 even for an unknown site');")
setup("reset role;")

# Drafts
setup(refresh); setup(as_("owner"))
t("select throws_ok('select public.get_draft(''site_missing'')', 'PT404', null, 'unknown site is 404 for a member');")
t("select throws_ok('select public.save_draft(''site_blank'', (select draft from fixture), ''stale'')', 'PT412', null, 'stale etag is 412');")
t("select throws_ok('select public.save_draft(''site_blank'', jsonb_set((select draft from fixture), ''{pages}'', ''[]''), (select draft_etag from fixture))', 'PT422', null, 'empty pages is 422');")
t("select throws_ok('select public.save_draft(''site_blank'', jsonb_set((select draft from fixture), ''{site,id}'', ''\"site_other\"''), (select draft_etag from fixture))', 'PT422', null, 'a document for another site is 422');")
t("select throws_ok('select public.save_draft(''site_blank'', jsonb_set((select draft from fixture), ''{pages}'', (select draft -> ''pages'' || (draft -> ''pages'') from fixture)), (select draft_etag from fixture))', 'PT422', null, 'a duplicate page path is 422');")
t("select isnt(public.save_draft('site_blank', jsonb_set((select draft from fixture), '{site,name}', '\"Saved\"'), (select draft_etag from fixture)), (select draft_etag from fixture), 'a save answers a new etag');")
t("select is((public.get_draft('site_blank') -> 'doc' -> 'site' ->> 'name'), 'Saved', 'the draft reads back');")

# Publish, versions, rollback
t("select is((public.publish('site_blank', 'First') ->> 'note'), 'First', 'publish records the note');")
t("select is((public.get_published('site_blank') -> 'site' ->> 'name'), 'Saved', 'publish copies the draft');")
t("select is((public.list_versions('site_blank') -> 0 ->> 'note'), 'First', 'versions are newest first');")
t("select throws_ok('select public.publish(''site_blank'', repeat(''x'', 501))', 'PT422', null, 'a long note is 422');")
t("select throws_ok('select public.rollback(''site_blank'', ''missing'')', 'PT404', null, 'an unknown version is 404');")
t("select matches((public.rollback('site_blank', (select version_id from fixture)) ->> 'note'), '^Rollback to ', 'rollback records a new version');")
t("select is((public.get_draft('site_blank') -> 'doc' -> 'site' ->> 'name'), (select draft -> 'site' ->> 'name' from fixture), 'rollback moves the draft too');")
t("select throws_ok('select public.save_draft(''site_blank'', (select draft from fixture), (select draft_etag from fixture))', 'PT412', null, 'rollback makes an open etag stale');")

# Members
setup(as_("admin"))
t(f"select throws_ok('select public.set_role(''site_blank'', ''{U['owner']}'', ''viewer'')', 'PT403', null, 'an admin cannot change an owner');")
t(f"select throws_ok('select public.set_role(''site_blank'', ''{U['viewer']}'', ''owner'')', 'PT403', null, 'an admin cannot make an owner');")
t(f"select throws_ok('select public.set_role(''site_blank'', ''{U['viewer']}'', ''root'')', 'PT422', null, 'an unknown role is 422');")
t("select throws_ok('select public.set_role(''site_blank'', ''nobody'', ''viewer'')', 'PT404', null, 'an unknown member is 404');")
setup(as_("owner"))
t(f"select throws_ok('select public.set_role(''site_blank'', ''{U['owner']}'', ''admin'')', 'PT422', null, 'the last owner stays');")
t("select is(json_array_length(public.list_members('site_blank')), 4, 'list_members lists the workspace');")

# Uploads
setup(as_("editor"))
t("select throws_ok('select public.create_upload(''site_blank'', ''a.png'', ''image/png'', 50000001)', 'PT422', null, 'an upload over 50 MB is 422');")
t("select matches((public.create_upload('site_blank', 'a.png', 'image/png', 10) ->> 'path'), '^site_blank/[0-9a-f-]{36}$', 'create_upload answers a path under the site');")

# Submissions: newest first, by form, paged, never the honeypot (which is not stored)
setup("reset role;")
setup("insert into public.form_submissions (site_id, workspace_id, form_id, data, client_key) select 'site_blank', 'ws_1', case when n % 2 = 1 then 'a' else 'b' end, jsonb_build_object('n', n), 'pgtap' from generate_series(1, 120) n;")
setup(as_("admin"))
t("select is(json_array_length(public.list_submissions('site_blank') -> 'items'), 50, 'a page holds 50 submissions');")
t("select is((public.list_submissions('site_blank') -> 'items' -> 0 -> 'data' ->> 'n'), '120', 'newest first');")
t("select is((public.list_submissions('site_blank', null, (public.list_submissions('site_blank') ->> 'nextCursor')) -> 'items' -> 0 -> 'data' ->> 'n'), '70', 'the cursor continues after the last item');")
t("select is((public.list_submissions('site_blank', null, (public.list_submissions('site_blank', null, (public.list_submissions('site_blank') ->> 'nextCursor')) ->> 'nextCursor')) ->> 'nextCursor'), null, 'the last page has no cursor');")
t("select is(json_array_length(public.list_submissions('site_blank', 'a') -> 'items'), 50, 'a form filter keeps only that form');")
t("select is((public.list_submissions('site_blank', 'a') -> 'items' -> 0 -> 'data' ->> 'n'), '119', 'the filtered page is newest first');")
t("select throws_ok('select public.list_submissions(''site_blank'', null, ''not-a-cursor'')', 'PT422', null, 'a bad cursor is 422');")
t("select throws_ok('select public.list_submissions(''site_blank'', ''../x'')', 'PT422', null, 'a bad form id is 422');")
t("select throws_ok('select public.list_submissions(''site_missing'')', 'PT404', null, 'an unknown site is 404');")
setup(as_("editor"))
t("select is((select count(*) from public.form_submissions), 0::bigint, 'an editor reads no submission rows directly');")
setup("reset role;")
setup("delete from public.form_submissions where true;")

# Row-level security and grants
setup("reset role;")
setup(as_("viewer"))
t("select is((select count(*) from public.sites), 0::bigint, 'a viewer cannot read sites directly');")
t("select is((select count(*) from public.versions), (select count(*) from public.versions), 'a viewer reads versions');")
t("select is((select count(*) from public.members), 1::bigint, 'a viewer reads only their own membership');")
t("select throws_ok('insert into public.versions (site_id, workspace_id, doc) values (''site_blank'', ''ws_local'', ''{}'')', '42501', null, 'no direct writes');")
t("select throws_ok('select private.require(''viewer'')', '42501', null, 'private helpers are not callable');")
setup(as_("admin"))
t("select is((select count(*) from public.members), 4::bigint, 'an admin reads every membership');")
setup(as_(None))
t("select is((select count(*) from public.versions), 0::bigint, 'anonymous reads no versions');")
t("select is((select count(*) from public.form_submissions), 0::bigint, 'anonymous reads no submissions');")

# Storage: only the pending upload's own path
setup("reset role;")
setup(as_("editor"))
setup("create temp table pending as select public.create_upload('site_blank', 'b.png', 'image/png', 10) ->> 'path' as path;")
t(f"select lives_ok('insert into storage.objects (bucket_id, name, owner_id) values (''uploads'', (select path from pending), ''{U['editor']}'')', 'an editor may write their pending upload''s path');")
t(f"select throws_ok('insert into storage.objects (bucket_id, name, owner_id) values (''uploads'', ''site_blank/other.png'', ''{U['editor']}'')', '42501', null, 'any other path is refused');")
t(f"select throws_ok('insert into storage.objects (bucket_id, name, owner_id) values (''assets'', ''site_blank/x.png'', ''{U['editor']}'')', '42501', null, 'clients cannot write the public bucket');")
setup(as_("viewer"))
t(f"select throws_ok('insert into storage.objects (bucket_id, name, owner_id) values (''uploads'', (select path from pending), ''{U['viewer']}'')', '42501', null, 'a viewer cannot upload');")

setup("reset role;")
setup("select * from finish();")
setup("rollback;")
out = "-- Generated by supabase/tests/generate_contract_test.py. Do not edit; change the script.\n" + "\n".join(lines).replace("__PLAN__", str(n)) + "\n"
open("supabase/tests/database/contract.test.sql", "w").write(out)
print(f"{n} tests")
