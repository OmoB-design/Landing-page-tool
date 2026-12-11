"use client";

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { NewBrandFlow } from "./new-brand-flow";

/**
 * "Add a brand" without leaving the new-page wizard (D171): New brand's whole flow (fetch from
 * the website, review, or fill by hand) in a window. The saved brand goes to `onCreated` and the
 * window closes; closing it early keeps the wizard as it was.
 */
export function AddBrandDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (brandId: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a brand</DialogTitle>
          <DialogDescription>
            Paste its website and Lander reads its logo, colours, fonts and
            voice. Or fill it in by hand.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <NewBrandFlow
            bare
            onCreated={(id) => {
              onOpenChange(false);
              onCreated(id);
            }}
          />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
