import { NextResponse } from "next/server";

import { WorkerError, checkSplitOrders } from "@/lib/api/worker";
import { getApiSession, unauthorized } from "@/lib/auth/api-session";

/** POST /api/split-tests/[testId]/orders (B8.2, D153): Check now, reading the brand's Shopify
 * orders in the background; the job to follow. */
export async function POST(
  _request: Request,
  { params }: RouteContext<"/api/split-tests/[testId]/orders">,
) {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const { testId } = await params;
  try {
    return NextResponse.json(
      await checkSplitOrders(session.accessToken, testId, {
        org_id: session.orgId,
      }),
      { status: 202 },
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
