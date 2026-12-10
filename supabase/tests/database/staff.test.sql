-- Costs out of sight (B15.2, D164).
-- The ledger is readable by staff only, and only for their own workspaces; a customer reads no
-- costs, no brand spend and not the staff list, and can't make themself staff.
-- Run with: pnpm test:db  (runs on the linked cloud project; everything rolls back at the end)
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Ana is staff, Bob a customer; each has a workspace with a brand and one paid call.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000b1', 'ana@example.test', '{"full_name": "Ana"}'),
  ('00000000-0000-4000-8000-0000000000b2', 'bob@example.test', '{"full_name": "Bob"}');
insert into staff (user_id) values ('00000000-0000-4000-8000-0000000000b1');

-- Staff roles (B10.2a, D165): someone added without a role is staff, not an admin.
select is((select role::text from staff where user_id = '00000000-0000-4000-8000-0000000000b1'),
  'staff', 'new staff are staff unless made admin');
select col_is_null('staff', 'added_by', 'who added someone can be empty (the first was added by hand)');

insert into brands (id, org_id, name, prefix)
select ('00000000-0000-4000-8000-00000000b0b' || right(m.user_id::text, 1))::uuid, m.org_id, 'Brand', 'TST'
from org_members m
where m.user_id in ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000b2');
insert into ledger_entries (org_id, brand_id, kind, provider, model, cost_usd)
select b.org_id, b.id, 'copy', 'anthropic', 'claude-test', 0.12
from brands b
where b.id in ('00000000-0000-4000-8000-00000000b0b1', '00000000-0000-4000-8000-00000000b0b2');

set local role authenticated;

-- Bob, a customer.
select set_config('request.jwt.claims',
  '{"sub": "00000000-0000-4000-8000-0000000000b2", "role": "authenticated"}', true);
select ok(not is_staff(), 'a customer is not staff');
select is((select count(*)::int from ledger_entries), 0, 'a customer reads no ledger entries');
select is(
  (select count(*)::int from brand_month_spend(
     (select org_id from org_members where user_id = '00000000-0000-4000-8000-0000000000b2'))),
  0, 'a customer reads no brand spend');
select is((select count(*)::int from staff), 0, 'a customer can''t read the staff list');
select throws_ok(
  $$insert into staff (user_id) values ('00000000-0000-4000-8000-0000000000b2')$$,
  '42501', null, 'a customer can''t make themself staff');

-- Ana, staff.
select set_config('request.jwt.claims',
  '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select ok(is_staff(), 'staff reads as staff');
select is((select count(*)::int from ledger_entries), 1,
  'staff reads the ledger of their own workspace');
select is(
  (select count(*)::int from ledger_entries
   where org_id = (select org_id from org_members
                   where user_id = '00000000-0000-4000-8000-0000000000b2')),
  0, 'staff still can''t read another workspace''s ledger');
select is(
  (select spend_usd from brand_month_spend(
     (select org_id from org_members where user_id = '00000000-0000-4000-8000-0000000000b1'))),
  0.12::numeric, 'staff reads their brand''s spend');

select * from finish();
rollback;
