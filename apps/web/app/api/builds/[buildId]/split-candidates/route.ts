import { NextResponse } from "next/server";

import { WorkerError, getSplitCandidates } from "@/lib/api/worker";
import { getApiSession, unauthorized } from "@/lib/auth/api-session";

/** GET /api/builds/[buildId]/split-candidates (B8.1a, D151): the brand's other live pages to
 * test the page against (its copies first), or why it can't start a test, and its test now. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/builds/[buildId]/split-candidates">,
) {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const { buildId } = await params;
  try {
    return NextResponse.json(
      await getSplitCandidates(session.accessToken, session.orgId, buildId),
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
