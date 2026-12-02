-- Split tests (B8.1a, D151): members read their own org's tests, versions and daily counts, and
-- write none of them (the worker does); a test's winner is set exactly when it ends.
-- Run with: pnpm test:db  (runs on the linked cloud project; everything rolls back at the end)
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000f1', 'hana@example.test', '{"full_name": "Hana"}'),
  ('00000000-0000-4000-8000-0000000000f2', 'ivo@example.test', '{"full_name": "Ivo"}');

create temp table ids on commit drop as
select (select org_id from org_members where user_id = '00000000-0000-4000-8000-0000000000f1') as mine,
       (select org_id from org_members where user_id = '00000000-0000-4000-8000-0000000000f2') as theirs;
grant select on ids to authenticated;

insert into brands (org_id, name, prefix) select mine, 'Splitwise', 'SPW' from ids;
insert into brands (org_id, name, prefix) select theirs, 'Elsewhere', 'ELS' from ids;
insert into split_tests (org_id, brand_id, number, name, status)
select b.org_id, b.id, 1, b.prefix || '-1 vs Copy 1', 'running'
from brands b, ids where b.org_id in (ids.mine, ids.theirs);
insert into split_test_versions (test_id, org_id, letter, page_key)
select t.id, t.org_id, v.letter, v.letter || '-page'
from split_tests t, ids, (values ('a'), ('b')) v(letter) where t.org_id in (ids.mine, ids.theirs);
insert into split_test_days (test_id, org_id, letter, day, visitors, views, clickers)
select t.id, t.org_id, 'a', current_date, 10, 14, 3
from split_tests t, ids where t.org_id in (ids.mine, ids.theirs);

select throws_ok(
  $$ update split_tests set status = 'ended' where org_id = (select mine from ids) $$,
  '23514', null, 'an ended test names its winner');
insert into split_test_orders (test_id, org_id, letter, order_id, order_name, amount, currency,
                               ordered_at, traced_by)
select t.id, t.org_id, 'b', 'gid://shopify/Order/' || t.number || t.org_id, '#1001', 42.5, 'USD',
       now(), 'ref'
from split_tests t, ids where t.org_id in (ids.mine, ids.theirs);

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-0000000000f1", "role": "authenticated"}';

select is((select count(*)::int from split_tests), 1, 'a member sees only their org''s tests');
select is((select count(*)::int from split_test_versions), 2, '… and their versions');
select is((select sum(visitors)::int from split_test_days), 10, '… and their counts');
select throws_ok(
  $$ insert into split_tests (org_id, brand_id, number, name)
     select b.org_id, b.id, 2, 'Mine' from brands b where b.prefix = 'SPW' $$,
  '42501', null, 'members don''t start tests directly');
select throws_ok(
  $$ update split_test_days set visitors = 1000 $$,
  '42501', null, 'nor change the counts');
select throws_ok(
  $$ delete from split_tests $$,
  '42501', null, 'nor delete tests');
select is((select count(*)::int from split_test_orders), 1, 'a member sees only their orders');
select throws_ok($$ update split_test_orders set amount = 0 $$, '42501', null,
                 'and can''t change them');

reset role;
set local role anon;
select throws_ok($$ select count(*) from split_tests $$, '42501', null, 'signed out: nothing');

select * from finish();
rollback;
