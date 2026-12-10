import { setSignupOpen } from "@/lib/api/worker";
import { readBody, staffRoute } from "@/lib/admin/route";
import { signupRequestSchema } from "@/lib/validators/admin";

/** PATCH /api/admin/signup: opens sign-up or turns on the waitlist (Lander admins, D165). */
export async function PATCH(request: Request) {
  return staffRoute(async (session) => {
    const body = await readBody(request, signupRequestSchema);
    if (body instanceof Response) return body;
    return setSignupOpen(session.accessToken, body.signup_open);
  });
}
