"use client";

import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api/client";
import { fontListSchema } from "@/lib/validators/fonts";

export const FONTS_KEY = ["fonts"] as const;

/** The Google Fonts list for the brand font picker (B15.4b, D168): it hardly changes, so once. */
export function useFonts(enabled = true) {
  return useQuery({
    queryKey: FONTS_KEY,
    queryFn: () => apiFetch("/api/fonts", fontListSchema),
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  });
}
