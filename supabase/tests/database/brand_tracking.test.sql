-- Brand tracking codes (B15.6b, D172).
-- Owners and admins write a brand's tracking codes; members read them; other workspaces see
-- nothing. The formats are checked in the database too.
-- Run with: pnpm test:db  (runs on the linked cloud project; everything rolls back at the end)
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Ivy signs up (she owns her workspace) and invites Jon as a member; Kay has her own workspace.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000001a1', 'ivy@example.test', '{"full_name": "Ivy"}'),
  ('00000000-0000-4000-8000-0000000001a3', 'kay@example.test', '{"full_name": "Kay"}');
create temp table ids on commit drop as
select org_id as org from org_members where user_id = '00000000-0000-4000-8000-0000000001a1';
grant select on ids to authenticated;
insert into invites (id, org_id, email, role, invited_by)
select '00000000-0000-4000-8000-0000000001e1', org, 'jon@example.test', 'member',
       '00000000-0000-4000-8000-0000000001a1' from ids;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000001a2', 'jon@example.test',
   '{"full_name": "Jon", "invite_id": "00000000-0000-4000-8000-0000000001e1"}');
insert into brands (id, org_id, name, prefix)
select '00000000-0000-4000-8000-0000000001b1', org, 'Velo', 'VEL' from ids;
insert into brands (id, org_id, name, prefix)
select '00000000-0000-4000-8000-0000000001b3', org_id, 'Kite', 'KIT' from org_members
where user_id = '00000000-0000-4000-8000-0000000001a3';

-- ── As Ivy (owner) ─────────────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-0000000001a1", "role": "authenticated"}';

select lives_ok(
  $$ insert into brand_tracking (brand_id, org_id, meta_pixel_id, ga4_id, gtm_id, tiktok_pixel_id,
                                 head_code)
     select '00000000-0000-4000-8000-0000000001b1', org, '1234567890123456', 'G-ABC123XYZ',
            'GTM-K9X2PQ', 'C4ABCDEFGHIJKLMNOPQR', '<script>/* consent */</script>' from ids $$,
  'an owner saves a brand''s tracking codes');
select is(
  (select updated_by from brand_tracking where brand_id = '00000000-0000-4000-8000-0000000001b1'),
  '00000000-0000-4000-8000-0000000001a1'::uuid, 'the codes record who saved them');
select throws_ok(
  $$ update brand_tracking set ga4_id = 'UA-12345-1'
     where brand_id = '00000000-0000-4000-8000-0000000001b1' $$,
  '23514', null, 'a code in the wrong format is refused');
select throws_ok(
  $$ insert into brand_tracking (brand_id, org_id)
     select '00000000-0000-4000-8000-0000000001b3', org from ids $$,
  '42501', null, 'an owner cannot attach codes to another workspace''s brand');

-- ── As Jon (member) ────────────────────────────────────────────────────────
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-0000000001a2", "role": "authenticated"}';

select is(
  (select meta_pixel_id from brand_tracking
   where brand_id = '00000000-0000-4000-8000-0000000001b1'),
  '1234567890123456', 'a member reads the brand''s codes');
select is_empty(
  $$ update brand_tracking set meta_pixel_id = '999999999'
     where brand_id = '00000000-0000-4000-8000-0000000001b1' returning brand_id $$,
  'a member cannot change them');
select is_empty(
  $$ delete from brand_tracking where brand_id = '00000000-0000-4000-8000-0000000001b1'
     returning brand_id $$,
  'a member cannot delete them');

-- ── As Kay (another workspace) ─────────────────────────────────────────────
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-0000000001a3", "role": "authenticated"}';

select is_empty(
  $$ select brand_id from brand_tracking $$, 'another workspace sees no codes');
select is_empty(
  $$ update brand_tracking set head_code = 'x' returning brand_id $$,
  'another workspace cannot change them');
select throws_ok(
  $$ insert into brand_tracking (brand_id, org_id)
     values ('00000000-0000-4000-8000-0000000001b1', (select org from ids)) $$,
  '42501', null, 'another workspace cannot add codes to the brand');

-- ── As the worker (service role) ───────────────────────────────────────────
reset role;
select is(
  (select tiktok_pixel_id from brand_tracking
   where brand_id = '00000000-0000-4000-8000-0000000001b1'),
  'C4ABCDEFGHIJKLMNOPQR', 'the worker reads the codes');
select is(
  (select head_code from brand_tracking where brand_id = '00000000-0000-4000-8000-0000000001b1'),
  '<script>/* consent */</script>', 'custom code is kept as written');

select * from finish();
rollback;
