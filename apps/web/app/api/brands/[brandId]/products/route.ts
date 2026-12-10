import { NextResponse } from "next/server";

import { WorkerError, createManualProduct } from "@/lib/api/worker";
import {
  badRequest,
  getApiSession,
  unauthorized,
} from "@/lib/auth/api-session";
import { manualProductRequestSchema } from "@/lib/validators/product";

/**
 * POST /api/brands/[brandId]/products: a product entered by hand (B15.4a, D166), when the brand's
 * store can't be read. The worker saves it (members can't create products in the database).
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/brands/[brandId]/products">,
) {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const { brandId } = await params;
  const parsed = manualProductRequestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message ?? "Invalid request.");
  }
  try {
    const created = await createManualProduct(
      session.accessToken,
      session.orgId,
      brandId,
      parsed.data,
    );
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof WorkerError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    throw error;
  }
}
