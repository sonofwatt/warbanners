// When the 3D terrain is shown and when the board falls back to SVG. No three.js here (the renderer is loaded
// through `load`, a dynamic import), and nothing touches the stored option: a fallback only changes what this
// board shows, so a lost context (a phone putting the tab away) never turns the player's setting off.
import type { Terrain3d } from './terrain3d';

export type FallbackReason = 'unavailable' | 'lost';

export interface TerrainLifecycle {
  canvas: EventTarget;
  /** The unit figures' canvas, above the tile svg; its context is watched as the terrain's is. */
  unitsCanvas?: EventTarget | null;
  load: () => Promise<{ createTerrain3d: (canvas: HTMLCanvasElement, opts?: { units?: HTMLCanvasElement | null }) => Terrain3d | null }>;
  hasWebgl2: () => boolean;
  /** The terrain can draw: on first load, and again when a lost context comes back. */
  ready: (t: Terrain3d) => void;
  /** Show the SVG board. 'unavailable' (no WebGL 2, the chunk did not load) is for this board's life; 'lost' lasts until the context is restored. */
  fallback: (why: FallbackReason, detail?: string) => void;
}

/** Start the terrain on the canvas; the returned function stops it and frees the GPU. */
export function startTerrain3d(o: TerrainLifecycle): () => void {
  let stopped = false;
  let terrain: Terrain3d | null = null;
  // Either canvas losing its context shows the SVG board; it comes back once every lost context is restored.
  const canvases = o.unitsCanvas ? [o.canvas, o.unitsCanvas] : [o.canvas];
  const down = new Set<EventTarget>();
  const lost = (e: Event): void => {
    e.preventDefault(); // so the browser may restore the context
    if (e.currentTarget !== null) down.add(e.currentTarget);
    if (!stopped && terrain !== null) o.fallback('lost');
  };
  const restored = (e: Event): void => {
    if (e.currentTarget !== null) down.delete(e.currentTarget);
    if (!stopped && terrain !== null && down.size === 0) o.ready(terrain);
  };
  if (!o.hasWebgl2()) {
    o.fallback('unavailable', 'no WebGL 2');
    return () => { stopped = true; };
  }
  for (const c of canvases) {
    c.addEventListener('webglcontextlost', lost);
    c.addEventListener('webglcontextrestored', restored);
  }
  // `detail` says why in a few words, shown to the player so a device we cannot test on can tell us (2026-12-04: an
  // iPhone turned 3D on and nothing changed).
  o.load().then((m) => {
    if (stopped) return;
    try {
      terrain = m.createTerrain3d(o.canvas as HTMLCanvasElement, { units: (o.unitsCanvas ?? null) as HTMLCanvasElement | null });
    } catch (e) {
      terrain = null;
      o.fallback('unavailable', `error: ${e instanceof Error ? e.message : String(e)}`.slice(0, 160));
      return;
    }
    if (terrain === null) { o.fallback('unavailable', 'no WebGL 2 context'); return; }
    try {
      o.ready(terrain);
    } catch (e) {
      terrain.dispose();
      terrain = null;
      o.fallback('unavailable', `error: ${e instanceof Error ? e.message : String(e)}`.slice(0, 160));
    }
  }, (e: unknown) => {
    if (!stopped) o.fallback('unavailable', `the 3D files did not load${e instanceof Error ? `: ${e.message}` : ''}`.slice(0, 160));
  });
  return () => {
    stopped = true;
    for (const c of canvases) {
      c.removeEventListener('webglcontextlost', lost);
      c.removeEventListener('webglcontextrestored', restored);
    }
    terrain?.dispose();
    terrain = null;
  };
}
