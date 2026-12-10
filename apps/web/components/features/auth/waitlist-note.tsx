import { connection } from "next/server";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { createClient } from "@/lib/supabase/server";

/**
 * On the sign-up page while sign-up is closed (B15.0, D161): new accounts go on the waitlist.
 * Shows nothing while sign-up is open, or if the switch can't be read (the trigger decides).
 */
export async function WaitlistNote() {
  await connection();
  const supabase = await createClient();
  const { data: open, error } = await supabase.rpc("signup_open");
  if (error || open !== false) return null;
  return (
    <Alert>
      <AlertTitle>New workspaces join a waitlist</AlertTitle>
      <AlertDescription>
        We&apos;re letting people in a few at a time. Create your account to
        save your place, and we&apos;ll email you when your workspace opens.
      </AlertDescription>
    </Alert>
  );
}
