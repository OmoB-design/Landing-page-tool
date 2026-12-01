-- B8.1a (D151): split tests on a brand's Vercel site. A test has its own link on the brand's site
-- (BRE-T1 at /bre-t1) and two to four versions, each a live page of the brand, shared evenly. The
-- site keeps each visitor on one version (a cookie) and counts, per version and day, the visitors
-- who came through the link, their views and how many of them clicked through to the store. No
-- visitor ids and no personal data: only the day's totals. Ending a test sends its link to the
-- winner. Members read their org's tests; the worker (service role) writes them.
create table public.split_tests (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.orgs(id) on delete cascade,
  brand_id        uuid not null references public.brands(id) on delete cascade,
  number          int not null check (number > 0),
  name            text not null check (char_length(btrim(name)) between 1 and 80),
  -- starting: its first deployment is on the way; running: counting; ending: the deployment that
  -- sends everyone to the winner is on the way; ended; failed: it never started (error says why).
  status          text not null default 'starting'
                  check (status in ('starting', 'running', 'ending', 'ended', 'failed')),
  url             text,
  winner_build_id uuid references public.builds(id) on delete set null,
  winner_letter   text check (winner_letter in ('a', 'b', 'c', 'd')),
  error           text,
  job_id          uuid references public.jobs(id) on delete set null,
  created_by      uuid references auth.users(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  started_at      timestamptz,
  ended_at        timestamptz,
  unique (brand_id, number),
  constraint split_tests_winner check (
    (status in ('ending', 'ended')) = (winner_letter is not null)
  )
);
create index split_tests_org_idx on public.split_tests (org_id, brand_id);
create trigger split_tests_updated before update on public.split_tests
  for each row execute function set_updated_at();

-- A version: a page of the test, by letter (A is the page the test was started from). The page's
-- key is kept so an ended test still names a page deleted for good since.
create table public.split_test_versions (
  test_id   uuid not null references public.split_tests(id) on delete cascade,
  org_id    uuid not null references public.orgs(id) on delete cascade,
  letter    text not null check (letter in ('a', 'b', 'c', 'd')),
  build_id  uuid references public.builds(id) on delete set null,
  page_key  text not null,
  primary key (test_id, letter)
);
create unique index split_test_versions_page_idx on public.split_test_versions (test_id, build_id);
create index split_test_versions_build_idx on public.split_test_versions (build_id);

-- A version's totals for a day (UTC): visitors who came through the link, their page views, and
-- the visitors who clicked through to the store (each counted once).
create table public.split_test_days (
  test_id   uuid not null references public.split_tests(id) on delete cascade,
  org_id    uuid not null references public.orgs(id) on delete cascade,
  letter    text not null check (letter in ('a', 'b', 'c', 'd')),
  day       date not null,
  visitors  int not null default 0 check (visitors >= 0),
  views     int not null default 0 check (views >= 0),
  clickers  int not null default 0 check (clickers >= 0),
  primary key (test_id, letter, day)
);

alter table public.split_tests enable row level security;
alter table public.split_test_versions enable row level security;
alter table public.split_test_days enable row level security;
revoke all on public.split_tests, public.split_test_versions, public.split_test_days
  from anon, authenticated;
grant select on public.split_tests, public.split_test_versions, public.split_test_days
  to authenticated;
create policy split_tests_select on public.split_tests
  for select using (is_org_member(org_id));
create policy split_test_versions_select on public.split_test_versions
  for select using (is_org_member(org_id));
create policy split_test_days_select on public.split_test_days
  for select using (is_org_member(org_id));
