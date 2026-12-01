import { NextResponse } from "next/server";

import { WorkerError, endSplitTest } from "@/lib/api/worker";
import {
  badRequest,
  getApiSession,
  unauthorized,
} from "@/lib/auth/api-session";
import { splitEndBodySchema } from "@/lib/validators/split-test";

/** POST /api/split-tests/[testId]/end (B8.1a, D151): ends the test; its link sends everyone to
 * the chosen version from then on. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/split-tests/[testId]/end">,
) {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const parsed = splitEndBodySchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return badRequest("Choose the version everyone sees.");
  const { testId } = await params;
  try {
    return NextResponse.json(
      await endSplitTest(session.accessToken, testId, {
        org_id: session.orgId,
        winner: parsed.data.winner,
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
