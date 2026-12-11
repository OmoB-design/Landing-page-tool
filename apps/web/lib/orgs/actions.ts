"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";

/** Make another of the user's orgs their current org (profiles.default_org_id). A failure comes
 * back as a plain `error` for the switcher to show (B15.7: a throw took the whole screen down). */
export async function switchOrg(
  orgId: string,
): Promise<{ error: string } | undefined> {
  const parsed = z.uuid().safeParse(orgId);
  if (!parsed.success) return { error: "That workspace isn’t available." };
  const targetOrg = parsed.data;

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect("/sign-in");

  // Only orgs the user belongs to. RLS would hide other orgs' rows anyway; this makes the
  // failure explicit instead of silently pointing the profile at an unreadable org.
  const { data: membership, error: membershipError } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("org_id", targetOrg)
    .eq("user_id", userId)
    .maybeSingle();
  if (membershipError) {
    console.error("Couldn't check the membership", membershipError);
    return { error: "Couldn’t switch workspace. Try again." };
  }
  if (!membership) return { error: "You’re not a member of that workspace." };

  const { error } = await supabase
    .from("profiles")
    .update({ default_org_id: targetOrg })
    .eq("user_id", userId);
  if (error) {
    console.error("Couldn't switch workspace", error);
    return { error: "Couldn’t switch workspace. Try again." };
  }

  refresh();
}
