"use client";

import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api/client";
import { usageSchema } from "@/lib/validators/usage";

export const USAGE_KEY = ["usage"] as const;

/**
 * Pages made this month and Buddy requests left this hour (B15.2, D164). Buddy's composer reads it
 * again after each request; nothing shows while it loads or when the worker can't be reached.
 */
export function useUsage() {
  return useQuery({
    queryKey: USAGE_KEY,
    queryFn: () => apiFetch("/api/usage", usageSchema),
    retry: false,
    staleTime: 30_000,
  });
}
