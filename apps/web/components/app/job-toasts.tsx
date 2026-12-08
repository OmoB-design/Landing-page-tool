"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { isActive, jobTitle } from "@/lib/jobs/progress";
import { useJobs } from "@/lib/queries/jobs";
import { notificationKeys } from "@/lib/queries/notifications";
import type { JobStatus, JobSummary } from "@/lib/validators/jobs";

import { toast } from "./toaster";

/**
 * Job toasts for your own jobs, kept running from the sidebar so they work on every page. (The
 * header's jobs popover went on 8 Dec 2026, owner's Figma: finished jobs are notifications.)
 */
export function JobToasts({ userId }: { userId: string }) {
  const { data } = useJobs();
  useJobToasts(data?.jobs ?? [], userId);
  return null;
}

/** Live toasts for the user's own jobs: a loading toast while running, then done/failed. */
function useJobToasts(jobs: JobSummary[], userId: string) {
  const queryClient = useQueryClient();
  const lastStatus = useRef(new Map<string, JobStatus>());

  useEffect(() => {
    for (const job of jobs) {
      const previous = lastStatus.current.get(job.id);
      lastStatus.current.set(job.id, job.status);
      if (job.created_by !== userId) continue;
      const title = jobTitle(job.kind);

      if (isActive(job.status)) {
        toast.loading(title, {
          id: job.id,
          description: job.latest?.message ?? "Queued",
          duration: Infinity,
        });
      } else if (previous && isActive(previous)) {
        if (job.status === "succeeded") {
          toast.success(`${title} finished`, {
            id: job.id,
            description: null,
            duration: 5000,
          });
        } else if (job.status === "failed") {
          toast.error(`${title} failed`, {
            id: job.id,
            description: job.error?.message,
            duration: 8000,
          });
        } else {
          toast.dismiss(job.id);
        }
        // The worker wrote a notification for the finished job.
        void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      }
    }
  }, [jobs, userId, queryClient]);
}
