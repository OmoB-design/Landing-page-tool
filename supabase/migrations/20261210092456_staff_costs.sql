-- Costs out of sight (B15.2, D164).
--
--   staff           Lander staff: the people who see what the AI costs us (the ledger, each
--                   page's cost, prices, brand budgets) until the admin page exists (B10.2).
--                   Added by the service role (the owner, in the SQL editor); nobody signed in
--                   can read or change the list.
--   is_staff()      whether the signed-in user is staff. The app asks it to show costs; the
--                   worker reads the table itself.
--   ledger_entries  readable by staff only, and still only for workspaces they belong to.
--
-- A page's total (builds.cost_usd and the cost in builds.report) stays readable by its workspace
-- through the database API; the app no longer shows it to customers. That closes with the admin
-- page (B10.2), before Lander has prices.

create table staff (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table staff enable row level security;  -- no policies: service role only

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where user_id = auth.uid())
$$;
grant execute on function is_staff() to authenticated;

drop policy ledger_select on ledger_entries;
create policy ledger_select on ledger_entries for select
  using (is_org_member(org_id) and is_staff());
