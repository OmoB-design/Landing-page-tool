-- B8.2 (D153): purchases per version of a split test, read from the brand's Shopify orders. An
-- order counts for a version when the visit that led to it (or the customer's first visit) came
-- through the test's tagged store links while the test ran. Members read; the worker writes.
create table public.split_test_orders (
  test_id     uuid not null references public.split_tests(id) on delete cascade,
  org_id      uuid not null references public.orgs(id) on delete cascade,
  letter      text not null check (letter in ('a', 'b', 'c', 'd')),
  -- Shopify's order id (gid://shopify/Order/…) and its name (#1001).
  order_id    text not null,
  order_name  text not null,
  amount      numeric(12, 2) not null check (amount >= 0),
  currency    text not null check (char_length(currency) = 3),
  ordered_at  timestamptz not null,
  -- How it was traced: the referral code, lp_v in the landing page, or utm_content.
  traced_by   text not null check (traced_by in ('ref', 'landing', 'utm')),
  created_at  timestamptz not null default now(),
  primary key (test_id, order_id)
);
create index split_test_orders_version_idx on public.split_test_orders (test_id, letter);

-- The last check of the brand's orders for the test: when, why it couldn't run, and the orders in
-- the test's time that Shopify hasn't traced yet (pending) or that came from elsewhere (untraced).
alter table public.split_tests
  add column orders_checked_at timestamptz,
  add column orders_error text,
  add column orders_pending int not null default 0 check (orders_pending >= 0),
  add column orders_untraced int not null default 0 check (orders_untraced >= 0);

alter table public.split_test_orders enable row level security;
revoke all on public.split_test_orders from anon, authenticated;
grant select on public.split_test_orders to authenticated;
create policy split_test_orders_select on public.split_test_orders
  for select using (is_org_member(org_id));
