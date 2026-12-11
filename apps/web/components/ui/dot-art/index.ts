export { ART_SIZE, DotArt, type DotArtProps } from "./dot-art";
export { FEEL, type Feel } from "./field";
export { SCENES, type SceneName } from "./scenes";

import { SCENES, type SceneName } from "./scenes";

/** Every scene's name, in the order the dev page shows them. */
export const SCENE_NAMES = Object.keys(SCENES) as SceneName[];
