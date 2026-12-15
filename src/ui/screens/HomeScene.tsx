import type { ReactElement } from 'react';
import strip from '../art/home-strip.webp';

// A little island of the board at the foot of Home, drawn in the 3D look (David, 2026-12-15): a Spartan capital and a
// Mongol town with a soldier of each people between mountain, orchard, forest and water, the tiles' sides showing
// under them. A still picture, so Home opens without the 3D engine; scripts/home3d-shots.ts renders it from the game
// (ISLAND=1 SCALE=3 DEPTH=36). Decoration only.

/** The picture's own width and height, so the page keeps its room before it loads. */
export const HOME_STRIP_SIZE = { width: 1020, height: 380 } as const;

export function HomeScene(): ReactElement {
  return <img className="home-scene" src={strip} width={HOME_STRIP_SIZE.width} height={HOME_STRIP_SIZE.height} alt="" aria-hidden="true" draggable={false} decoding="async" />;
}
