-- The waitlist switch (B15.0, D161).
--
--   platform_settings        one row of platform-wide switches; signup_open is the waitlist switch.
--                            Read and written by the service role (the owner, in the SQL editor)
--                            only; signup_open() tells anyone whether sign-up is open.
--   orgs.waitlisted_at       set on a workspace made while sign-up was closed: it starts no work
--                            (the worker refuses its jobs, 403) and the app shows the waitlist
--                            screen until the owner clears it. Null: open (every workspace so far).
--
-- An invited sign-up still joins its workspace at once: the waitlist is for new workspaces only.
-- Sign-up ships open, so nothing changes until the switch is turned off.

create table platform_settings (
  id          boolean primary key default true check (id),  -- exactly one row
  signup_open boolean not null default true,
  updated_at  timestamptz not null default now()
);
insert into platform_settings default values;
alter table platform_settings enable row level security;  -- no policies: service role only
create trigger platform_settings_updated before update on platform_settings
  for each row execute function set_updated_at();

create or replace function signup_open() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select signup_open from platform_settings where id), true)
$$;
grant execute on function signup_open() to anon, authenticated;

alter table orgs add column waitlisted_at timestamptz;

-- Sign-up: an invited sign-up joins the inviting workspace; any other makes its own workspace,
-- on the waitlist while sign-up is closed.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  new_org uuid;
  base_name text := coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1), 'My workspace');
  invite_ref text := new.raw_user_meta_data->>'invite_id';
  invite invites%rowtype;
begin
  if invite_ref ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    select * into invite from invites
    where id = invite_ref::uuid
      and email = lower(new.email)
      and accepted_at is null and revoked_at is null and expires_at > now()
    for update;
    if found then
      insert into org_members (org_id, user_id, role) values (invite.org_id, new.id, invite.role);
      insert into profiles (user_id, display_name, default_org_id) values (new.id, base_name, invite.org_id);
      update invites set accepted_at = now(), accepted_by = new.id where id = invite.id;
      return new;
    end if;
  end if;

  insert into orgs (name, slug, waitlisted_at)
  values (
    base_name,
    lower(regexp_replace(base_name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(new.id::text, 1, 6),
    case when signup_open() then null else now() end
  )
  returning id into new_org;

  insert into org_members (org_id, user_id, role) values (new_org, new.id, 'owner');
  insert into profiles (user_id, display_name, default_org_id) values (new.id, base_name, new_org);
  return new;
end $$;
