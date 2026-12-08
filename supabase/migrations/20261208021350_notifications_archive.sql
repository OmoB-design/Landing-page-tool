-- The notification tray (owner, 2026-12-08: Clearlook's tray for Lander, D154): a user can
-- archive their own notifications and bring them back. The update policy from B0.2 already limits
-- updates to the user's own rows; this lets them touch one more column.
alter table notifications add column archived_at timestamptz;
grant update (archived_at) on notifications to authenticated;
