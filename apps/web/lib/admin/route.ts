import { NextResponse } from "next/server";
import type { z } from "zod";

import { WorkerError } from "@/lib/api/worker";
import {
  type ApiSession,
  badRequest,
  getApiSession,
  unauthorized,
} from "@/lib/auth/api-session";

/**
 * Runs an /api/admin route for Lander staff (B10.2a, D165): 401 when signed out, 404 for anyone
 * who isn't staff (the worker says the same), the worker's own message when it refuses. `run`
 * answers with the JSON to send, or a Response of its own (a bad request).
 */
export async function staffRoute(
  run: (session: ApiSession) => Promise<unknown>,
): Promise<Response> {
  const session = await getApiSession();
  if (!session) return unauthorized();
  if (!session.staff)
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  try {
    const result = await run(session);
    return result instanceof Response ? result : NextResponse.json(result);
  } catch (error) {
    if (error instanceof WorkerError)
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    throw error;
  }
}

/** The request's JSON checked against `schema`, or a 400 Response naming the first problem. */
export async function readBody<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<z.infer<S> | Response> {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return badRequest(parsed.error.issues[0]?.message ?? "Invalid request.");
  return parsed.data;
}
