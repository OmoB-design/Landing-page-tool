"use client";

import { createContext, type ReactNode, use } from "react";

const StaffContext = createContext(false);

/**
 * Lander staff (B15.2, D164) see what the AI costs us: page costs, spend, prices and brand
 * budgets. A page that shows any of those wraps its client parts in this with the session's flag.
 * Without it, `useStaff()` is false and costs stay hidden.
 */
export function StaffProvider({
  staff,
  children,
}: {
  staff: boolean;
  children: ReactNode;
}) {
  return <StaffContext value={staff}>{children}</StaffContext>;
}

export function useStaff(): boolean {
  return use(StaffContext);
}
