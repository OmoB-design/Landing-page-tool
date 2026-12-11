import type { Scene } from "../scene";

/** Every dot-art scene, each loaded when first shown (D170). Where each is used: /dev/empty-states. */
export const SCENES = {
  pages: () => import("./pages").then((m) => m.default),
  templates: () => import("./templates").then((m) => m.default),
  brands: () => import("./brands").then((m) => m.default),
  products: () => import("./products").then((m) => m.default),
  photos: () => import("./photos").then((m) => m.default),
  offers: () => import("./offers").then((m) => m.default),
  tests: () => import("./tests").then((m) => m.default),
  chart: () => import("./chart").then((m) => m.default),
  trash: () => import("./trash").then((m) => m.default),
  members: () => import("./members").then((m) => m.default),
  connections: () => import("./connections").then((m) => m.default),
  notifications: () => import("./notifications").then((m) => m.default),
  noresults: () => import("./noresults").then((m) => m.default),
  notfound: () => import("./notfound").then((m) => m.default),
  error: () => import("./error").then((m) => m.default),
  conversations: () => import("./conversations").then((m) => m.default),
  history: () => import("./history").then((m) => m.default),
  competitors: () => import("./competitors").then((m) => m.default),
  envelope: () => import("./envelope").then((m) => m.default),
  notes: () => import("./notes").then((m) => m.default),
} satisfies Record<string, () => Promise<Scene>>;

export type SceneName = keyof typeof SCENES;
