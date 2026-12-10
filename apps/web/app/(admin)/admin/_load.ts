import { connection } from "next/server";

import { getAdminWorkspaces, getStaff } from "@/lib/api/worker";
import { createClient } from "@/lib/supabase/server";

async function accessToken() {
  // Request-time from here on: the session read below checks the clock.
  await connection();
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

/** Every workspace, unfiltered (B10.2a, D165), or null when the worker can't be reached. */
export async function loadAdminWorkspaces() {
  const token = await accessToken();
  if (!token) return null;
  return getAdminWorkspaces(token, "all", "").catch(() => null);
}

/** The staff list, or null when the worker can't be reached. */
export async function loadStaff() {
  const token = await accessToken();
  if (!token) return null;
  return getStaff(token).catch(() => null);
}
