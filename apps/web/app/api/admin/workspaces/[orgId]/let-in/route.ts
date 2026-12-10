import { letWorkspaceIn } from "@/lib/api/worker";
import { staffRoute } from "@/lib/admin/route";

/** POST /api/admin/workspaces/[orgId]/let-in: lets a waiting workspace in (D161, D165). */
export async function POST(
  _request: Request,
  { params }: RouteContext<"/api/admin/workspaces/[orgId]/let-in">,
) {
  const { orgId } = await params;
  return staffRoute((session) => letWorkspaceIn(session.accessToken, orgId));
}
