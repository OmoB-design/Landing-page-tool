import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/app/page-header";
import { NotificationStates } from "@/components/features/dev/notification-states";
import { BellIcon } from "@/components/ui/icons";

export const metadata: Metadata = { title: "Notification states" };

/**
 * /dev/notifications (development only, D154): the bell's count and the notification tray in each
 * state, in light and dark, each tray working on its own sample list.
 */
export default function NotificationStatesPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <>
      <PageHeader icon={BellIcon} title="Notification states" />
      <div className="px-6 pt-8 pb-40">
        <NotificationStates />
      </div>
    </>
  );
}
