import { addStaff, getStaff } from "@/lib/api/worker";
import { readBody, staffRoute } from "@/lib/admin/route";
import { addStaffSchema } from "@/lib/validators/admin";

/** /api/admin/staff (D165): GET the staff list; POST adds an existing account (admins only). */
export async function GET() {
  return staffRoute((session) => getStaff(session.accessToken));
}

export async function POST(request: Request) {
  return staffRoute(async (session) => {
    const body = await readBody(request, addStaffSchema);
    if (body instanceof Response) return body;
    return addStaff(session.accessToken, body.email, body.role);
  });
}
