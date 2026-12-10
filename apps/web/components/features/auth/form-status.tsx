import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AlertIcon, MailIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

/** The form-level result of an auth action: an error, or a confirmation message. */
export function FormStatus({
  error,
  message,
}: {
  error?: string;
  message?: string;
}) {
  if (error) {
    return (
      <Alert
        variant="destructive"
        className="border-spot-500-red/30 bg-highlight-red-50"
      >
        <AlertIcon aria-hidden />
        <AlertDescription className="text-text-danger">
          {error}
        </AlertDescription>
      </Alert>
    );
  }
  if (message) {
    return (
      <Alert
        role="status"
        className="border-spot-500-green/30 bg-highlight-green-50"
      >
        <MailIcon aria-hidden className="text-text-success" />
        <AlertDescription className="text-body">{message}</AlertDescription>
      </Alert>
    );
  }
  return null;
}

/**
 * The form's full-width button, 36 px, with a spinner and another label while the action runs.
 * Until the form is filled in (`ready`), it waits quietly as Clearlook's does: a grey outline and
 * grey text, still pressable so empty fields can say what they need.
 */
export function SubmitButton({
  pending,
  label,
  pendingLabel,
  variant = "default",
  ready = true,
}: {
  pending: boolean;
  label: string;
  pendingLabel: string;
  variant?: "default" | "outline";
  ready?: boolean;
}) {
  const quiet = variant === "default" && !ready && !pending;
  return (
    <Button
      type="submit"
      variant={quiet ? "outline" : variant}
      disabled={pending}
      className={cn(
        "h-9 w-full rounded-md text-type-body-large",
        quiet && "text-caption-1 shadow-none hover:bg-surface-primary",
      )}
    >
      {pending ? <Spinner /> : null}
      {pending ? pendingLabel : label}
    </Button>
  );
}

/** "or" between two ways in, on a dotted rule either side (Clearlook's). */
export function AuthDivider() {
  return (
    <div className="flex items-center gap-3 py-1.5" role="separator">
      <span aria-hidden className="h-0.5 flex-1 dotted-rule" />
      <span className="text-type-body-small text-caption-1">or</span>
      <span aria-hidden className="h-0.5 flex-1 dotted-rule" />
    </div>
  );
}
