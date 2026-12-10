import { z } from "zod";

/**
 * The admin page (B10.2a, D165): what Lander staff see at /admin. Amounts come from the worker as
 * decimal strings and are read here as numbers.
 */
const usd = z.union([z.string(), z.number()]).transform(Number);

export const staffRoleSchema = z.enum(["admin", "staff"]);
export type StaffRole = z.infer<typeof staffRoleSchema>;

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  admin: "Admin",
  staff: "Staff",
};

export const STAFF_ROLE_HINTS: Record<StaffRole, string> = {
  staff:
    "Sees what the AI costs, lets workspaces in and sets their daily AI limits.",
  admin: "Also adds and removes staff, and opens or closes sign-up.",
};

export const workspaceFilterSchema = z.enum(["all", "waiting"]);
export type WorkspaceFilter = z.infer<typeof workspaceFilterSchema>;

export const adminWorkspaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  owner_name: z.string().nullable(),
  owner_email: z.string().nullable(),
  created_at: z.string(),
  members: z.number().int(),
  pages_this_month: z.number().int(),
  spend_today_usd: usd,
  /** Its own daily AI ceiling (0: none); null: the default. */
  daily_ai_limit_usd: usd.nullable(),
  /** Set while it waits to be let in (D161). */
  waitlisted_at: z.string().nullable(),
});
export type AdminWorkspace = z.infer<typeof adminWorkspaceSchema>;

export const workspacesStateSchema = z.object({
  your_role: staffRoleSchema,
  signup_open: z.boolean(),
  default_daily_ai_limit_usd: usd,
  totals: z.object({
    spend_today_usd: usd,
    workspaces: z.number().int(),
    waiting: z.number().int(),
    pages_this_month: z.number().int(),
  }),
  workspaces: z.array(adminWorkspaceSchema),
  /** How many match the search and filter (the list stops at 100). */
  matching: z.number().int(),
});
export type WorkspacesState = z.infer<typeof workspacesStateSchema>;

export const signupStateSchema = z.object({ signup_open: z.boolean() });

export const staffMemberSchema = z.object({
  user_id: z.string(),
  name: z.string(),
  email: z.string(),
  avatar_url: z.string().nullable(),
  role: staffRoleSchema,
  added_at: z.string(),
  added_by: z.string().nullable(),
  you: z.boolean(),
});
export type StaffMember = z.infer<typeof staffMemberSchema>;

export const staffStateSchema = z.object({
  your_role: staffRoleSchema,
  staff: z.array(staffMemberSchema),
});
export type StaffState = z.infer<typeof staffStateSchema>;

// ── Requests ─────────────────────────────────────────────────────────────────

export const addStaffSchema = z.object({
  email: z.email("Enter an email address.").trim().max(320),
  role: staffRoleSchema.default("staff"),
});

export const staffRoleRequestSchema = z.object({ role: staffRoleSchema });

export const signupRequestSchema = z.object({ signup_open: z.boolean() });

/** null: back to the default; 0: no limit. */
export const dailyLimitRequestSchema = z.object({
  daily_ai_limit_usd: z
    .number()
    .min(0, "Enter an amount of $0 or more.")
    .max(10_000, "Enter at most $10,000.")
    .nullable(),
});

export const workspacesQuerySchema = z.object({
  status: workspaceFilterSchema.catch("all"),
  q: z.string().max(200).catch(""),
});

/** A typed dollar amount ("50", "12.5", "$7.25"), or null when it isn't one. */
export function parseDollars(text: string): number | null {
  const match = /^\$?\s*(\d{1,5})(\.\d{1,2})?$/.exec(text.trim());
  return match ? Number(`${match[1]}${match[2] ?? ""}`) : null;
}

/** "$20", "$12.50": a limit in whole dollars when it is one. */
export function dollars(amount: number): string {
  return Number.isInteger(amount)
    ? `$${amount.toLocaleString("en")}`
    : `$${amount.toFixed(2)}`;
}
