import type { z } from "zod";

/** A failed /api call: the route's message, and its HTTP status (409: changed elsewhere). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/**
 * A failure worth trying again (B15.7, D173): the request didn't get through (offline, the
 * connection dropped, Lander's worker down or busy), as against a refusal (4xx: changed
 * elsewhere, not allowed, not valid), which says why and isn't sent again.
 */
export function canRetry(error: unknown): boolean {
  if (error instanceof ApiError)
    return error.status >= 500 || error.status === 429;
  // fetch itself throws a TypeError when the request can't be made at all.
  return error instanceof TypeError;
}

/** Browser fetch for our /api routes: parses the response with `schema`; throws the route's
 * `{error}` message on failure. */
export async function apiFetch<T extends z.ZodType>(
  url: string,
  schema: T,
  init?: RequestInit,
): Promise<z.infer<T>> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (json as { error?: unknown } | null)?.error;
    throw new ApiError(
      typeof message === "string" ? message : "Something went wrong.",
      response.status,
    );
  }
  return schema.parse(json);
}
