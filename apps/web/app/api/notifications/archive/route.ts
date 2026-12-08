import { NextResponse } from "next/server";

import {
  badRequest,
  getApiSession,
  unauthorized,
} from "@/lib/auth/api-session";
import { archiveNotificationsSchema } from "@/lib/validators/jobs";

/** Archives some of the user's notifications, or brings them back to the inbox (the tray, D154). */
export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const parsed = archiveNotificationsSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return badRequest("Invalid request.");

  const { error } = await session.supabase
    .from("notifications")
    .update({
      archived_at: parsed.data.archived ? new Date().toISOString() : null,
    })
    .eq("user_id", session.userId)
    .in("id", parsed.data.ids);
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
