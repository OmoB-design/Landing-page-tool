-- B8.2 (D153): no count of untraced orders after all. A check reads only the last few days of the
-- store's orders, so the count drifted between checks, and it mixed in every order from the
-- store's other traffic. Orders that can't be traced (other sources, no tracking consent) simply
-- aren't counted; the test's screen says so.
alter table public.split_tests drop column orders_untraced;
