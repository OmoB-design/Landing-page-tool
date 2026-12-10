import { NextResponse } from "next/server";

import {
  WorkerError,
  addProductPhoto,
  setProductPhotos,
} from "@/lib/api/worker";
import {
  badRequest,
  getApiSession,
  unauthorized,
} from "@/lib/auth/api-session";
import {
  productPhotoOrderSchema,
  productPhotoUploadSchema,
} from "@/lib/validators/product";

type Context = RouteContext<"/api/products/[productId]/photos">;

function failed(error: unknown) {
  if (error instanceof WorkerError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  }
  throw error;
}

/**
 * POST /api/products/[productId]/photos: a photo from the user's computer (B15.4a, D166), sized
 * down in the browser first (lib/pages/images); the worker checks and stores it and adds it at the
 * end of the product's photos. Answers with the photos as they are now.
 */
export async function POST(request: Request, { params }: Context) {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const { productId } = await params;
  const parsed = productPhotoUploadSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message ?? "Invalid request.");
  }
  try {
    return NextResponse.json(
      await addProductPhoto(
        session.accessToken,
        session.orgId,
        productId,
        parsed.data.data_url,
      ),
    );
  } catch (error) {
    return failed(error);
  }
}

/**
 * PUT /api/products/[productId]/photos: the photos in a new order, by address; any left out are
 * removed. The first is the main product shot.
 */
export async function PUT(request: Request, { params }: Context) {
  const session = await getApiSession();
  if (!session) return unauthorized();
  const { productId } = await params;
  const parsed = productPhotoOrderSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message ?? "Invalid request.");
  }
  try {
    return NextResponse.json(
      await setProductPhotos(
        session.accessToken,
        session.orgId,
        productId,
        parsed.data.photos,
      ),
    );
  } catch (error) {
    return failed(error);
  }
}
