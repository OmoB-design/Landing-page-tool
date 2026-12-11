-- B15.6b (D172): a brand's tracking codes. Lander adds them to every page on the brand's Vercel
-- site each time the site is deployed, and to exports; never to previews or Shopify pages.
-- Members read them; owners and admins write them (D160). The formats match the app's checks
-- (apps/web/lib/validators/tracking.ts) and the worker's (app/engines/tracking.py).
create table brand_tracking (
  brand_id         uuid primary key references brands(id) on delete cascade,
  org_id           uuid not null references orgs(id) on delete cascade,
  meta_pixel_id    text check (meta_pixel_id ~ '^[0-9]{6,20}$'),
  ga4_id           text check (ga4_id ~ '^G-[A-Z0-9]{4,20}$'),
  gtm_id           text check (gtm_id ~ '^GTM-[A-Z0-9]{4,12}$'),
  tiktok_pixel_id  text check (tiktok_pixel_id ~ '^[A-Z0-9]{10,30}$'),
  head_code        text check (char_length(head_code) <= 20000),
  updated_by       uuid references auth.users(id) on delete set null,
  updated_at       timestamptz not null default now()
);
create index brand_tracking_org_idx on brand_tracking (org_id);

-- Who changed them last is whoever is signed in (the app can't name someone else).
create or replace function brand_tracking_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;
create trigger brand_tracking_touch before insert or update on brand_tracking
  for each row execute function brand_tracking_touch();

alter table brand_tracking enable row level security;
revoke all on brand_tracking from anon, authenticated;
grant select, insert, update, delete on brand_tracking to authenticated;

create policy brand_tracking_select on brand_tracking for select
  using (is_org_member(org_id));
create policy brand_tracking_insert on brand_tracking for insert
  with check (
    is_org_admin(org_id)
    and exists (select 1 from brands b where b.id = brand_id and b.org_id = brand_tracking.org_id)
  );
create policy brand_tracking_update on brand_tracking for update
  using (is_org_admin(org_id))
  with check (
    is_org_admin(org_id)
    and exists (select 1 from brands b where b.id = brand_id and b.org_id = brand_tracking.org_id)
  );
create policy brand_tracking_delete on brand_tracking for delete
  using (is_org_admin(org_id));
