import { NextResponse } from "next/server";

import { WorkerError, deleteSplitTest, getSplitTest } from "@/lib/api/worker";
import { getApiSession, unauthorized } from "@/lib/auth/api-session";

function fail(error: unknown) {
  if (error instanceof WorkerError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  throw error;
}

/** GET /api/split-tests/[testId] (B8.1a, D151): the test, each version's counts, its days. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/split-tests/[testId]">,
) {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const { testId } = await params;
  try {
    return NextResponse.json(
      await getSplitTest(session.accessToken, session.orgId, testId),
    );
  } catch (error) {
    return fail(error);
  }
}

/** DELETE: removes a test that didn't start. */
export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/split-tests/[testId]">,
) {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const { testId } = await params;
  try {
    await deleteSplitTest(session.accessToken, session.orgId, testId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return fail(error);
  }
}
