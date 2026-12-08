-- What people may change in their notifications (B0.2; the tray's Archive, D154): mark their own
-- read and archive or unarchive them; nothing else, and nobody else's.
-- Run with: pnpm test:db  (runs on the linked cloud project; everything rolls back at the end)
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000c1', 'ada@example.test', '{"full_name": "Ada"}'),
  ('00000000-0000-4000-8000-0000000000c2', 'bo@example.test', '{"full_name": "Bo"}');
insert into notifications (id, org_id, user_id, kind, title)
select '00000000-0000-4000-8000-0000000000d1', org_id, user_id, 'job_succeeded', 'Page build finished'
from org_members where user_id = '00000000-0000-4000-8000-0000000000c1';
insert into notifications (id, org_id, user_id, kind, title)
select '00000000-0000-4000-8000-0000000000d2', org_id, user_id, 'job_failed', 'Page build failed'
from org_members where user_id = '00000000-0000-4000-8000-0000000000c2';

-- ── As Ada ──────────────────────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}';

select lives_ok(
  $$ update notifications set archived_at = now() where id = '00000000-0000-4000-8000-0000000000d1' $$,
  'Ada can archive her notification');
select isnt((select archived_at from notifications where id = '00000000-0000-4000-8000-0000000000d1'),
  null, 'and it is archived');
select lives_ok(
  $$ update notifications set archived_at = null where id = '00000000-0000-4000-8000-0000000000d1' $$,
  'Ada can bring it back');
select throws_ok(
  $$ update notifications set title = 'Changed' where id = '00000000-0000-4000-8000-0000000000d1' $$,
  '42501', null, 'Ada cannot change its title');
select is((select count(*)::int from notifications), 1, 'Ada reads only her own notifications');

update notifications set archived_at = now() where id = '00000000-0000-4000-8000-0000000000d2';

reset role;
select is((select archived_at from notifications where id = '00000000-0000-4000-8000-0000000000d2'),
  null, 'Ada cannot archive Bo''s');
select is((select archived_at from notifications where id = '00000000-0000-4000-8000-0000000000d1'),
  null, 'Ada''s is back in her inbox');

select * from finish();
rollback;
