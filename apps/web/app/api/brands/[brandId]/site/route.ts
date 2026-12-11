import { NextResponse } from "next/server";

import { WorkerError, getBrandSite, updateBrandSite } from "@/lib/api/worker";
import { getApiSession, unauthorized } from "@/lib/auth/api-session";

function failed(error: unknown) {
  if (error instanceof WorkerError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  }
  throw error;
}

/** GET /api/brands/[brandId]/site: the brand's pages live on Vercel and its last Update live pages
 * (B15.6b, D172). */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/brands/[brandId]/site">,
) {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const { brandId } = await params;
  try {
    return NextResponse.json(
      await getBrandSite(session.accessToken, session.orgId, brandId),
    );
  } catch (error) {
    return failed(error);
  }
}

/** POST /api/brands/[brandId]/site: Update live pages (a job that deploys the brand's site again
 * with its tracking codes as they are now). */
export async function POST(
  _request: Request,
  { params }: RouteContext<"/api/brands/[brandId]/site">,
) {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const { brandId } = await params;
  try {
    return NextResponse.json(
      await updateBrandSite(session.accessToken, session.orgId, brandId),
    );
  } catch (error) {
    return failed(error);
  }
}
