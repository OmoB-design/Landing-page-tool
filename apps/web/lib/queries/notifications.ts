"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { apiFetch } from "@/lib/api/client";
import {
  type NotificationList,
  notificationListSchema,
} from "@/lib/validators/jobs";

export const notificationKeys = { all: ["notifications"] as const };

/** The user's notifications; refreshed every 30 s and whenever a job finishes (JobToasts). */
export function useNotifications() {
  return useQuery({
    queryKey: notificationKeys.all,
    queryFn: () => apiFetch("/api/notifications", notificationListSchema),
    refetchInterval: 30_000,
  });
}

/** Marks the given notifications (or all) read, updating the list straight away. */
export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) =>
      apiFetch("/api/notifications/read", z.object({ ok: z.boolean() }), {
        method: "POST",
        body: JSON.stringify(ids ? { ids } : {}),
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

/**
 * Archives notifications, or brings them back (the tray, D154). The tray plays the row's exit
 * first and then calls `settle` to move it in the list here, so nothing jumps mid-animation.
 */
export function useArchiveNotifications() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ ids, archived }: { ids: string[]; archived: boolean }) =>
      apiFetch("/api/notifications/archive", z.object({ ok: z.boolean() }), {
        method: "POST",
        body: JSON.stringify({ ids, archived }),
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
  /** Moves the rows to (or out of) Archived in the cached list straight away. */
  function settle(ids: string[], archived: boolean) {
    const at = archived ? new Date().toISOString() : null;
    queryClient.setQueryData<NotificationList>(notificationKeys.all, (old) =>
      old
        ? {
            ...old,
            notifications: old.notifications.map((note) =>
              ids.includes(note.id) ? { ...note, archived_at: at } : note,
            ),
          }
        : old,
    );
  }
  return { ...mutation, settle };
}
