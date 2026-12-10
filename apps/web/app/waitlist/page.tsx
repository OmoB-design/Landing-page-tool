import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AuthFrame } from "@/components/app/auth-frame";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { signOut } from "@/lib/auth/actions";
import { getWaitlistSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "You're on the waitlist",
  robots: { index: false, follow: false },
};

/**
 * The only screen a waitlisted workspace sees (B15.0, D161): every other page sends it here, and
 * the worker starts no work for it. Once the owner lets the workspace in, this page sends it home.
 */
export default function WaitlistPage() {
  return (
    <Suspense
      fallback={
        <AuthFrame title="You're on the waitlist">
          <Spinner className="mx-auto size-5" label="Loading" />
        </AuthFrame>
      }
    >
      <Waitlist />
    </Suspense>
  );
}

async function Waitlist() {
  const { user, currentOrg } = await getWaitlistSession();
  if (!currentOrg.waitlisted) redirect("/home");
  return (
    <AuthFrame
      title="You're on the waitlist"
      description="Thanks for signing up. We're letting people in a few at a time."
    >
      <p className="text-type-body-small text-sub-text">
        Your workspace, <span className="text-body">{currentOrg.name}</span>, is
        saved. We&apos;ll email <span className="text-body">{user.email}</span>{" "}
        when it opens. Then sign in again and you&apos;ll go straight in.
      </p>
      <form action={signOut}>
        <Button type="submit" variant="outline" className="w-full">
          Sign out
        </Button>
      </form>
    </AuthFrame>
  );
}
