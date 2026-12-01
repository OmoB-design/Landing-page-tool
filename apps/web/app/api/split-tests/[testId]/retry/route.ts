import { NextResponse } from "next/server";

import { WorkerError, retrySplitTest } from "@/lib/api/worker";
import { getApiSession, unauthorized } from "@/lib/auth/api-session";

/** POST /api/split-tests/[testId]/retry (B8.1a, D151): tries a test that didn't start again. */
export async function POST(
  _request: Request,
  { params }: RouteContext<"/api/split-tests/[testId]/retry">,
) {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const { testId } = await params;
  try {
    return NextResponse.json(
      await retrySplitTest(session.accessToken, testId, {
        org_id: session.orgId,
      }),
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
