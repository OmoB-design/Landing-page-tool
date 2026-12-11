import { NextResponse } from "next/server";

import { WorkerError, getFonts } from "@/lib/api/worker";
import { getApiSession, unauthorized } from "@/lib/auth/api-session";

/** GET /api/fonts: the Google Fonts families a brand font is picked from (B15.4b, D168). */
export async function GET() {
  const session = await getApiSession();
  if (!session) return unauthorized();
  try {
    return NextResponse.json(await getFonts(session.accessToken), {
      headers: { "Cache-Control": "private, max-age=86400" },
    });
  } catch (error) {
    if (error instanceof WorkerError)
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    throw error;
  }
}
