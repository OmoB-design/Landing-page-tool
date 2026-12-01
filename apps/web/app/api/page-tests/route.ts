import { NextResponse } from "next/server";

import { WorkerError, getPageTests } from "@/lib/api/worker";
import { getApiSession, unauthorized } from "@/lib/auth/api-session";

/** GET /api/page-tests (B8.1b, D152): pages in a test that's starting, running or ending, with
 * the test (the Testing tag, a page's Open split test). */
export async function GET() {
  const session = await getApiSession();
  if (!session) return unauthorized();
  try {
    return NextResponse.json(
      await getPageTests(session.accessToken, session.orgId),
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
