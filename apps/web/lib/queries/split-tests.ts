import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api/client";
import { pageTestsSchema } from "@/lib/validators/split-test";

/** Pages in a test now (B8.1b): read once a minute; one request however many rows use it. */
export function usePageTests(enabled = true) {
  return useQuery({
    queryKey: ["page-tests"],
    queryFn: () => apiFetch("/api/page-tests", pageTestsSchema),
    enabled,
    staleTime: 60_000,
  });
}

/** The test a page is in now, if any. */
export function usePageTest(buildId: string, enabled = true) {
  const query = usePageTests(enabled);
  return query.data?.find((t) => t.build_id === buildId) ?? null;
}
