"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { useWatch } from "react-hook-form";

import { AuthHeader } from "@/components/app/auth-frame";
import { Button } from "@/components/ui/button";
import { LinkIcon, LockIcon, MailIcon } from "@/components/ui/icons";
import { sendMagicLink, signIn } from "@/lib/auth/actions";
import type { AuthFormState } from "@/lib/auth/form-state";
import { useActionForm } from "@/lib/forms/use-action-form";
import { magicLinkSchema, signInSchema } from "@/lib/validators/auth";

import { AuthTextField } from "./auth-text-field";
import { AuthDivider, FormStatus, SubmitButton } from "./form-status";

const initialState: AuthFormState = {};

/** Each view fades up a little as it comes in (ease-out, 180 ms). */
const ENTER = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] as const },
};

/**
 * Sign in, in Clearlook's shape (owner, 2026-12-10): the card's header, the email and password,
 * Sign in, "or", and "Email me a sign-in link", which turns the card into the link view (its own
 * header, the email carried over, Email me a link, Back to sign in), as Clearlook's "Email me a
 * code" does. `next`: where to go once signed in (an invite brings people back to itself, B6.1).
 */
export function SignInForm({ next }: { next?: string }) {
  const [mode, setMode] = useState<"password" | "link">("password");
  const [email, setEmail] = useState("");
  if (mode === "link")
    return (
      <motion.div key="link" {...ENTER} className="flex flex-col">
        <AuthHeader
          title="Sign in with a link"
          description="We’ll email you a link that signs you in."
          className="mb-6"
        />
        <MagicLinkForm
          next={next}
          email={email}
          onBack={() => setMode("password")}
        />
      </motion.div>
    );
  return (
    <motion.div key="password" {...ENTER} className="flex flex-col">
      <AuthHeader
        title="Sign in to Lander"
        description="Welcome back."
        className="mb-6"
      />
      <PasswordForm
        next={next}
        onLink={(typed) => {
          setEmail(typed);
          setMode("link");
        }}
      />
    </motion.div>
  );
}

function NextField({ next }: { next?: string }) {
  return next ? <input type="hidden" name="next" value={next} /> : null;
}

function PasswordForm({
  next,
  onLink,
}: {
  next?: string;
  onLink: (email: string) => void;
}) {
  const { form, state, pending, formProps } = useActionForm({
    schema: signInSchema,
    action: signIn,
    initialState,
    defaultValues: { email: "", password: "" },
  });
  const { errors } = form.formState;
  const [email, password] = useWatch({
    control: form.control,
    name: ["email", "password"],
  });

  return (
    <div className="flex flex-col gap-2.5">
      <form
        {...formProps}
        aria-label="Sign in with password"
        className="flex flex-col gap-2.5"
      >
        <NextField next={next} />
        <AuthTextField
          id="email"
          label="Email"
          placeholder="Your email"
          icon={MailIcon}
          type="email"
          autoComplete="email"
          registration={form.register("email")}
          error={errors.email?.message ?? state.fieldErrors?.email?.[0]}
        />
        <AuthTextField
          id="password"
          label="Password"
          placeholder="Password"
          icon={LockIcon}
          type="password"
          autoComplete="current-password"
          registration={form.register("password")}
          error={errors.password?.message ?? state.fieldErrors?.password?.[0]}
        />
        <FormStatus error={state.error} />
        <SubmitButton
          pending={pending}
          label="Sign in"
          pendingLabel="Signing in…"
          ready={Boolean(email && password)}
        />
      </form>
      <AuthDivider />
      <Button
        type="button"
        variant="outline"
        onClick={() => onLink(form.getValues("email"))}
        className="h-9 w-full rounded-md text-type-body-large"
      >
        <LinkIcon aria-hidden className="size-3.5" />
        Email me a sign-in link
      </Button>
    </div>
  );
}

function MagicLinkForm({
  next,
  email,
  onBack,
}: {
  next?: string;
  email: string;
  onBack: () => void;
}) {
  const { form, state, pending, formProps } = useActionForm({
    schema: magicLinkSchema,
    action: sendMagicLink,
    initialState,
    defaultValues: { email },
  });
  const { errors } = form.formState;
  const typed = useWatch({ control: form.control, name: "email" });

  return (
    <div className="flex flex-col gap-2.5">
      <form
        {...formProps}
        aria-label="Email me a sign-in link"
        className="flex flex-col gap-2.5"
      >
        <NextField next={next} />
        <AuthTextField
          id="magic-link-email"
          label="Email"
          placeholder="Your email"
          icon={MailIcon}
          type="email"
          autoComplete="email"
          description="No password needed. The link works once."
          registration={form.register("email")}
          error={errors.email?.message ?? state.fieldErrors?.email?.[0]}
        />
        <FormStatus error={state.error} message={state.message} />
        <SubmitButton
          pending={pending}
          label="Email me a link"
          pendingLabel="Sending…"
          ready={Boolean(typed)}
        />
      </form>
      <button
        type="button"
        onClick={onBack}
        className="mx-auto mt-1 rounded-sm px-1.5 py-1 text-type-body-small text-sub-text transition-colors duration-150 ease-out outline-none hover:text-body focus-visible:ring-2 focus-visible:ring-ring"
      >
        Back to sign in
      </button>
    </div>
  );
}
