import {
  getIntegrations,
  getMembers,
  getTrash,
  getUsage,
} from "@/lib/api/worker";
import { createClient } from "@/lib/supabase/server";

/** The org's connections and testing switch, or null when the worker can't be reached. */
export async function loadIntegrations(orgId: string) {
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;
  return getIntegrations(session.access_token, orgId).catch(() => null);
}

/** Pages made this month (B15.2, D164), or null when the worker can't be reached. */
export async function loadUsage(orgId: string) {
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;
  return getUsage(session.access_token, orgId).catch(() => null);
}

/** The workspace's Trash, or null when the worker can't be reached. */
export async function loadTrash(orgId: string) {
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;
  return getTrash(session.access_token, orgId).catch(() => null);
}

/** The workspace's members (and open invites for owners and admins), or null when the worker
 * can't be reached. */
export async function loadMembers(orgId: string) {
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;
  return getMembers(session.access_token, orgId).catch(() => null);
}
