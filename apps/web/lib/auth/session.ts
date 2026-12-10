import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";

import { avatarUrl } from "@/lib/account/avatar";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export type SessionOrg = {
  id: string;
  name: string;
  role: Database["public"]["Enums"]["member_role"];
  /** Made while sign-up was closed and not let in yet (B15.0, D161): only /waitlist opens. */
  waitlisted: boolean;
};

export type SessionContext = {
  /** `avatarUrl`: the profile photo's address (B6.7), or null for the initial. */
  user: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
  };
  orgs: SessionOrg[];
  /** The org the user is working in: profiles.default_org_id, or their first org. */
  currentOrg: SessionOrg;
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** The user's display name, orgs (by name) and current org: profiles.default_org_id, or the first. */
export async function loadMembership(supabase: ServerClient, userId: string) {
  const [profileResult, membershipsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("display_name, default_org_id, avatar_url")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("org_members")
      .select("role, orgs(id, name, waitlisted_at)")
      .eq("user_id", userId),
  ]);
  if (profileResult.error)
    throw new Error(
      `Could not load your profile: ${profileResult.error.message}`,
    );
  if (membershipsResult.error) {
    throw new Error(
      `Could not load your organisations: ${membershipsResult.error.message}`,
    );
  }

  const orgs: SessionOrg[] = membershipsResult.data
    .flatMap((m) =>
      m.orgs
        ? [
            {
              id: m.orgs.id,
              name: m.orgs.name,
              role: m.role,
              waitlisted: m.orgs.waitlisted_at !== null,
            },
          ]
        : [],
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const currentOrg =
    orgs.find((org) => org.id === profileResult.data?.default_org_id) ??
    orgs[0];
  if (!currentOrg)
    throw new Error("Your account does not belong to any organisation.");
  return {
    displayName: profileResult.data?.display_name ?? null,
    avatarPath: profileResult.data?.avatar_url ?? null,
    orgs,
    currentOrg,
  };
}

/**
 * The signed-in user, their orgs and their current org, waitlisted or not: only the waitlist
 * screen reads it directly. Everything else uses getSessionContext.
 */
export const getWaitlistSession = cache(async (): Promise<SessionContext> => {
  // The Supabase client checks token expiry against the clock, which Cache Components does not
  // allow during prerendering.
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/sign-in");

  const { displayName, avatarPath, orgs, currentOrg } = await loadMembership(
    supabase,
    claims.sub,
  );
  const email = claims.email ?? "";
  return {
    user: {
      id: claims.sub,
      email,
      displayName: displayName ?? email,
      avatarUrl: avatarUrl(avatarPath),
    },
    orgs,
    currentOrg,
  };
});

/**
 * The signed-in user, their orgs and their current org. Request-time only, and loaded once per
 * request however many components ask for it. Redirects to /sign-in when there is no session,
 * and to /waitlist while the current workspace is on the waitlist (B15.0, D161).
 */
export const getSessionContext = cache(async (): Promise<SessionContext> => {
  const session = await getWaitlistSession();
  if (session.currentOrg.waitlisted) redirect("/waitlist");
  return session;
});
