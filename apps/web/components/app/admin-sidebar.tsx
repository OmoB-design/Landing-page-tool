"use client";

import { ShieldIcon, WorkspaceIcon } from "@/components/ui/icons";

import { type SettingsGroup, SectionSidebar } from "./settings-sidebar";

/** The admin page's pages (B10.2a, D165), for Lander staff only. */
export const ADMIN_GROUPS: SettingsGroup[] = [
  {
    label: "Lander",
    items: [
      { href: "/admin/workspaces", label: "Workspaces", icon: WorkspaceIcon },
      { href: "/admin/staff", label: "Staff", icon: ShieldIcon },
    ],
  },
];

/**
 * The admin page's sidebar (B10.2a, D165), drawn as Settings' (D88): Back to app (this tab's last
 * page outside Settings and /admin), then the Lander group.
 */
export function AdminSidebar() {
  return <SectionSidebar groups={ADMIN_GROUPS} />;
}
