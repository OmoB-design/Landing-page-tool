import { setWorkspaceDailyLimit } from "@/lib/api/worker";
import { readBody, staffRoute } from "@/lib/admin/route";
import { dailyLimitRequestSchema } from "@/lib/validators/admin";

/** PATCH /api/admin/workspaces/[orgId]: its daily AI limit, or null for the default (D165). */
export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/admin/workspaces/[orgId]">,
) {
  const { orgId } = await params;
  return staffRoute(async (session) => {
    const body = await readBody(request, dailyLimitRequestSchema);
    if (body instanceof Response) return body;
    return setWorkspaceDailyLimit(
      session.accessToken,
      orgId,
      body.daily_ai_limit_usd,
    );
  });
}
