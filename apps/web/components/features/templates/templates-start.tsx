import Link from "next/link";

import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

/**
 * Yours with no templates yet, which is where every new workspace starts (B15.5, D169; D170 gave
 * it the dot-art rack): "Use our templates" opens the Library (nothing is copied), "Add your own"
 * opens Clone a page. With an empty Library only the second shows.
 */
export function TemplatesStart({ libraryCount }: { libraryCount: number }) {
  return (
    <EmptyState
      art="templates"
      title="Start with a template"
      action={
        <>
          {libraryCount > 0 ? (
            <Button asChild size="sm">
              <Link href="/templates?view=library">Use our templates</Link>
            </Button>
          ) : null}
          <Button
            asChild
            size="sm"
            variant={libraryCount > 0 ? "outline" : "default"}
          >
            <Link href="/templates/clone">Add your own</Link>
          </Button>
        </>
      }
    >
      Use one of ours, or bring a page you already like. Every page you build is
      rewritten for your brand and product.
    </EmptyState>
  );
}
