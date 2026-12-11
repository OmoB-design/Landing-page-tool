"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogCancel,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Leaving the editor with words that aren't saved (B15.7, D173): Back saved first, and this asks
 * only when that couldn't go through (Lander isn't reachable) or was refused. Stay keeps the words
 * on the page, and a save still trying carries on.
 */
export function LeaveDialog({
  open,
  onStay,
  onLeave,
}: {
  open: boolean;
  onStay: () => void;
  onLeave: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onStay();
      }}
    >
      <DialogContent>
        <DialogHeader showClose={false}>
          <DialogTitle>Leave without saving?</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription className="text-heading-03">
            Your latest typing isn’t saved yet. If you stay, Lander keeps trying
            and saves it once it can. If you leave, it’s lost.
          </DialogDescription>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <DialogCancel>Stay</DialogCancel>
          </DialogClose>
          <Button variant="destructive" size="sm" onClick={onLeave}>
            Leave without saving
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
