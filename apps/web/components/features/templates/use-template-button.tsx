import Link from "next/link";

import { Button } from "@/components/ui/button";
import { PlusFigmaIcon } from "@/components/ui/lp-icons";

/**
 * Use Template (library and your own cards): opens the new-page wizard with this template chosen
 * (B15.5, D169). It used to copy a library template into Yours on every click; that is now "Add
 * to my templates" in the card's ⋯ menu.
 */
export function UseTemplateButton({
  templateId,
  name,
}: {
  templateId: string;
  name: string;
}) {
  return (
    <Button asChild size="compact" className="flex-1">
      <Link href={`/pages/new?template=${templateId}`}>
        <PlusFigmaIcon />
        Use Template
        <span className="sr-only">{` ${name}`}</span>
      </Link>
    </Button>
  );
}
