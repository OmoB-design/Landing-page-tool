import Link from "next/link";

import { EmptyState } from "@/components/app/empty-state";
import { RetryButton } from "@/components/app/retry-button";
import { Button } from "@/components/ui/button";

/**
 * The page editor when its desk couldn't be asked for (B15.7, D173): instead of sending you back
 * to the page without a word, it says so, with Try again (asks again) and Back to the page. In the
 * app's floating panel, as the editor would be.
 */
export function EditorUnavailable({ buildId }: { buildId: string }) {
  return (
    <main className="relative flex min-w-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-panel bg-surface-primary edge">
      <EmptyState
        art="error"
        title="Couldn’t open the editor"
        action={
          <>
            <RetryButton />
            <Button asChild variant="outline" size="sm">
              <Link href={`/pages/${buildId}`}>Back to the page</Link>
            </Button>
          </>
        }
      >
        Lander can’t reach its service right now. Your page is safe; try again
        in a moment.
      </EmptyState>
    </main>
  );
}
