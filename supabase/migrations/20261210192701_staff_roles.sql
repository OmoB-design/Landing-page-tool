-- The admin page (B10.2a, D165): Lander staff manage staff, sign-ups, the waitlist and each
-- workspace's daily AI limit at /admin instead of in the SQL editor.
--
--   staff.role      admin: everything, including adding and removing staff, changing their roles
--                   and opening or closing sign-up. staff: sees costs (D164), lets workspaces in
--                   and sets their daily AI limits; reads the staff list. Nobody changes their own
--                   role or removes themself, and there is always at least one admin (the worker
--                   holds the rules; the table stays service role only).
--   staff.added_by  who added them (null for the first, added in the SQL editor).
--
-- Everyone already on the list becomes an admin: so far that is only the owner.

create type staff_role as enum ('admin', 'staff');

alter table staff
  add column role staff_role not null default 'staff',
  add column added_by uuid references auth.users(id) on delete set null;

update staff set role = 'admin';
