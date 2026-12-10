import { removeStaff, setStaffRole } from "@/lib/api/worker";
import { readBody, staffRoute } from "@/lib/admin/route";
import { staffRoleRequestSchema } from "@/lib/validators/admin";

/** /api/admin/staff/[userId] (D165, admins only): PATCH their role; DELETE takes them off staff. */
export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/admin/staff/[userId]">,
) {
  const { userId } = await params;
  return staffRoute(async (session) => {
    const body = await readBody(request, staffRoleRequestSchema);
    if (body instanceof Response) return body;
    return setStaffRole(session.accessToken, userId, body.role);
  });
}

export async function DELETE(
  _request: Request,
  { params }: RouteContext<"/api/admin/staff/[userId]">,
) {
  const { userId } = await params;
  return staffRoute((session) => removeStaff(session.accessToken, userId));
}
