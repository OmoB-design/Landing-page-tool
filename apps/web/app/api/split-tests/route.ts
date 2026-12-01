import { NextResponse } from "next/server";

import { WorkerError, listSplitTests, startSplitTest } from "@/lib/api/worker";
import {
  badRequest,
  getApiSession,
  unauthorized,
} from "@/lib/auth/api-session";
import { splitStartBodySchema } from "@/lib/validators/split-test";

/** POST /api/split-tests (B8.1a, D151): starts a test of 2 to 4 live pages of one brand (the
 * first is version A); its link goes up on the brand's Vercel site in the background. */
export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const parsed = splitStartBodySchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return badRequest("Choose 2 to 4 pages.");
  try {
    return NextResponse.json(
      await startSplitTest(session.accessToken, {
        org_id: session.orgId,
        ...parsed.data,
      }),
      { status: 201 },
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

/** GET /api/split-tests (B8.1b): the workspace's tests with their verdicts. */
export async function GET() {
  const session = await getApiSession();
  if (!session) return unauthorized();
  try {
    return NextResponse.json(
      await listSplitTests(session.accessToken, session.orgId),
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
