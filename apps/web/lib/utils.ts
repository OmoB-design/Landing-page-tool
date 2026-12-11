import { createCn } from "cn/config";

/**
 * Class-name merging (shadcn's `cn`: clsx + tailwind-merge in one package), taught our custom
 * design tokens from app/globals.css so a later class wins over an earlier one of the same kind,
 * e.g. `cn("w-4", "w-sidebar")` → `w-sidebar`, and `text-type-body-small` is a font size, not a colour.
 *
 * Components must import `cn` from here. `shadcn add` writes `import { cn } from "cn"`; switch
 * new components to `@/lib/utils` after adding them.
 */
export const cn = createCn({
  extend: {
    theme: {
      spacing: [
        "sidebar",
        "rail",
        "topbar",
        "header",
        "row",
        "nav-item",
        "menu-workspace",
        "menu-account",
        "menu-header",
        "notifications",
        "pages",
        "pages-body",
        "brands",
        "menu-row",
        "menu-display",
        "home-card",
        "home-row",
        "settings",
        "settings-wide",
      ],
      radius: [
        "xsm",
        "xxl",
        "max",
        "card",
        "panel",
        "item",
        "well",
        "icon",
        "tray",
        "modal",
      ],
      // Without these, shadow-edge etc. read as a shadow colour and shadcn's shadow-md stays.
      shadow: [
        "pop",
        "control",
        "edge",
        "raise",
        "panel",
        "illustration-float",
        "illustration-window",
        "lift",
        "float",
        "tray",
        "chart-tip",
        "light",
        "focus",
        "wizard-footer",
        "mover",
        "chip",
        "modal",
        "modal-card",
      ],
    },
    classGroups: {
      // Figma's 0.7 px outline (@utility in globals.css): a ring width, so it replaces shadcn's
      // ring-1 and isn't read as a ring colour.
      "ring-w": [{ ring: ["thin", "half", "hair", "card"] }],
      // The Figma type scale (D68); without this, text-type-* would read as a text colour.
      "font-size": [
        {
          text: [
            "type-caption-3",
            "type-title",
            "type-caption-2",
            "type-caption-1",
            "type-body-small",
            "type-body-large",
            "type-dialog-title",
            "type-h6",
            "type-auth-title",
            "type-h5",
            "type-h4",
            "type-h3",
            "type-h2",
            "type-h1",
          ],
        },
      ],
    },
  },
});
