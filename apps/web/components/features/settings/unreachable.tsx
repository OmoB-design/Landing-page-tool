import { EmptyState } from "@/components/app/empty-state";
import { RetryButton } from "@/components/app/retry-button";

/** A settings page while the worker can't be reached (D170: the error art and Try again). */
export function Unreachable({ title = "These settings" }: { title?: string }) {
  return (
    <div className="flex h-full flex-col">
      <EmptyState
        art="error"
        title={`${title} couldn’t load`}
        action={<RetryButton />}
      >
        The service behind them isn’t answering. Try again in a moment.
      </EmptyState>
    </div>
  );
}
