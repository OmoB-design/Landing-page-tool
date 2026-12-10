import { getAdminWorkspaces } from "@/lib/api/worker";
import { staffRoute } from "@/lib/admin/route";
import { workspacesQuerySchema } from "@/lib/validators/admin";

/** GET /api/admin/workspaces?status=all|waiting&q=: every workspace, for Lander staff (D165). */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const { status, q } = workspacesQuerySchema.parse({
    status: params.get("status") ?? undefined,
    q: params.get("q") ?? undefined,
  });
  return staffRoute((session) =>
    getAdminWorkspaces(session.accessToken, status, q),
  );
}
