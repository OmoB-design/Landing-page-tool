-- The waitlist switch (B15.0, D161).
-- Sign-up open: a new workspace is open. Sign-up closed: a new workspace waits, an invited
-- sign-up still joins its workspace, and nobody signed in can read or flip the switch.
-- Run with: pnpm test:db  (runs on the linked cloud project; everything rolls back at the end)
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

update platform_settings set signup_open = true;
select ok(signup_open(), 'sign-up reads as open');

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'ana@example.test', '{"full_name": "Ana"}');
select is(
  (select o.waitlisted_at from orgs o join org_members m on m.org_id = o.id
   where m.user_id = '00000000-0000-4000-8000-0000000000a1'),
  null, 'while sign-up is open, a new workspace is open');

-- Ana invites Ben; then sign-up closes.
insert into invites (id, org_id, email, role, invited_by)
select '00000000-0000-4000-8000-00000000a001', m.org_id, 'ben@example.test', 'member',
       '00000000-0000-4000-8000-0000000000a1'
from org_members m where m.user_id = '00000000-0000-4000-8000-0000000000a1';
update platform_settings set signup_open = false;
select ok(not signup_open(), 'sign-up reads as closed');

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a2', 'cal@example.test', '{"full_name": "Cal"}'),
  ('00000000-0000-4000-8000-0000000000a3', 'ben@example.test',
   '{"full_name": "Ben", "invite_id": "00000000-0000-4000-8000-00000000a001"}');
select isnt(
  (select o.waitlisted_at from orgs o join org_members m on m.org_id = o.id
   where m.user_id = '00000000-0000-4000-8000-0000000000a2'),
  null, 'while sign-up is closed, a new workspace waits');
select is(
  (select o.waitlisted_at from orgs o join org_members m on m.org_id = o.id
   where m.user_id = '00000000-0000-4000-8000-0000000000a3'),
  null, 'an invited sign-up still joins its (open) workspace');

-- Signed in as Cal: the switch is out of reach, and so is his own waitlist mark.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "00000000-0000-4000-8000-0000000000a2", "role": "authenticated"}', true);
select is((select count(*)::int from platform_settings), 0, 'a user can''t read the switch');
select throws_ok(
  $$update orgs set waitlisted_at = null where waitlisted_at is not null$$,
  '42501', null, 'a user can''t let their own workspace in');
select ok(not signup_open(), 'but a user can ask whether sign-up is open');

select * from finish();
rollback;
