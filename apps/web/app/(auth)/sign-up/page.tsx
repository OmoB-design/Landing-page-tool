import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthFrame, authLinkClass } from "@/components/app/auth-frame";
import { SignUpForm } from "@/components/features/auth/sign-up-form";
import { WaitlistNote } from "@/components/features/auth/waitlist-note";

export const metadata: Metadata = { title: "Sign up" };

export default function SignUpPage() {
  return (
    <AuthFrame
      title="Create your account"
      footer={
        <>
          Already have an account?{" "}
          <Link href="/sign-in" className={authLinkClass}>
            Sign in
          </Link>
        </>
      }
    >
      <Suspense fallback={null}>
        <WaitlistNote />
      </Suspense>
      <SignUpForm />
    </AuthFrame>
  );
}
