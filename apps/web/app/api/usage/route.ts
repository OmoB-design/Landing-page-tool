import { NextResponse } from "next/server";

import { WorkerError, getUsage } from "@/lib/api/worker";
import { getApiSession, unauthorized } from "@/lib/auth/api-session";

/** GET /api/usage: pages made this month and Buddy requests left this hour (B15.2, D164). */
export async function GET() {
  const session = await getApiSession();
  if (!session) return unauthorized();
  try {
    return NextResponse.json(
      await getUsage(session.accessToken, session.orgId),
    );
  } catch (error) {
    if (error instanceof WorkerError)
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    throw error;
  }
}
