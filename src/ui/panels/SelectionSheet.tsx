import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, MutableRefObject, PointerEvent as ReactPointerEvent, ReactElement, ReactNode } from 'react';
import type { Insets } from '../board/camera';
import { T } from '../text';

// The selection card lies over the board, so opening, changing or closing it never resizes the board's slot (which
// would move the board). In portrait it is a card pulled up from the bottom: it opens showing only its top (the
// `.card-peek` part of the panel: the title, the numbers, the actions, a city's row of units), and the player pulls
// it up by its handle or its top to see the rest, or taps the handle. Pulled down past its collapsed height, it
// sinks out of sight but the selection stays (David, 2026-12-10): only its handle is left at the bottom, and a tap
// on it or a pull up brings the card back. A new selection opens it collapsed again. In landscape it is the side
// column, whole, as before.

/** The landscape layout with the side column (theme.css uses the same query). */
export const SIDE_QUERY = '(orientation: landscape) and (min-width: 560px)';
/** The most of the match screen a pulled-up card may take, so some board always shows above it. */
export const SHEET_MAX = 0.7;
/** How far a finger moves before a press on the card's top becomes a pull (and not a tap). */
const PULL_START_PX = 6;
/**
 * The same for a press that starts on one of the card's buttons. A finger drifts a little during a quick tap, and a
 * pull swallows the tap, so a button needs a clearer move before it gives up its tap (David, 2026-12-04: about a
 * quarter of quick taps on Road were lost to a drift of 7 px). Still under the board's own tap slop plus a margin.
 */
export const PULL_FROM_BUTTON_PX = 16;
/** A pull this far settles the card the way it went; a shorter one settles to the nearer end. */
const PULL_DECIDES_PX = 36;
/** A pull down this far below the collapsed card sends it away; a shorter one slides it back up. */
export const CLOSE_PULL_PX = 56;

export interface SheetApi {
  /** What the card covers of the board's slot (`slot`, a client rect): its collapsed height in portrait, its width in landscape. */
  cover(slot: DOMRect): Insets;
}

function sideNow(): boolean {
  return typeof matchMedia === 'function' && matchMedia(SIDE_QUERY).matches;
}

function useSide(): boolean {
  const [side, setSide] = useState(sideNow);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined;
    const q = matchMedia(SIDE_QUERY);
    const on = (): void => setSide(q.matches);
    on();
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return side;
}

/** `away`: the card sent away, its handle alone (and the card's top border). */
interface Sizes { collapsed: number; expanded: number; away: number }

/** The card's two heights, from its content as laid out now (whatever height it is drawn at). */
function measure(el: HTMLElement): Sizes {
  const cs = getComputedStyle(el);
  const borderTop = parseFloat(cs.borderTopWidth) || 0;
  const padBottom = parseFloat(cs.paddingBottom) || 0;
  const full = el.scrollHeight + borderTop;
  const room = (el.parentElement?.clientHeight ?? window.innerHeight) * SHEET_MAX;
  const peek = el.querySelector<HTMLElement>('.card-peek');
  const more = el.querySelector<HTMLElement>('.card-more');
  // Collapsed, the card ends where the rest of it begins (so not a line of it peeks in), or under its top part.
  const top = peek === null ? full
    : more !== null ? borderTop + more.offsetTop
    : borderTop + peek.offsetTop + peek.offsetHeight + padBottom;
  const expanded = Math.round(Math.min(full, room));
  const away = Math.round(borderTop + (el.querySelector<HTMLElement>('.sheet-handle')?.offsetHeight ?? 0));
  return { collapsed: Math.round(Math.min(top, expanded)), expanded, away };
}

export function SelectionSheet({ resetKey, apiRef, onCover, children }: {
  resetKey: string;
  apiRef: MutableRefObject<SheetApi | null>;
  onCover: () => void;
  children: ReactNode;
}): ReactElement {
  const side = useSide();
  const ref = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  // Pulled down and away: only the handle shows, the selection stays.
  const [away, setAway] = useState(false);
  const awayRef = useRef(false);
  awayRef.current = away;
  // Each new selection opens collapsed.
  const [shownKey, setShownKey] = useState(resetKey);
  if (shownKey !== resetKey) {
    setShownKey(resetKey);
    setOpen(false);
    setAway(false);
  }
  const [sizes, setSizes] = useState<Sizes | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  // Transitions start only once the card has its first height, so it never grows in from nothing.
  const [ready, setReady] = useState(false);

  const remeasure = useCallback((): void => {
    const el = ref.current;
    if (el === null) return;
    const next = measure(el);
    setSizes((was) => (was !== null && was.collapsed === next.collapsed && was.expanded === next.expanded && was.away === next.away ? was : next));
  }, []);
  useLayoutEffect(() => {
    remeasure();
    const el = ref.current;
    if (el === null || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => remeasure());
    const body = el.querySelector('.sheet-body');
    if (body !== null) ro.observe(body);
    const peek = el.querySelector('.card-peek');
    if (peek !== null) ro.observe(peek);
    if (el.parentElement !== null) ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, [remeasure, resetKey, side]);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // The board reads what the card covers when it decides where to look: measured then, never from a stale render.
  useLayoutEffect(() => {
    apiRef.current = {
      cover(slot: DOMRect): Insets {
        const el = ref.current;
        if (el === null) return { top: 0, right: 0, bottom: 0, left: 0 };
        if (sideNow()) {
          const r = el.getBoundingClientRect();
          return { top: 0, right: Math.max(0, Math.min(slot.width, slot.right - r.left)), bottom: 0, left: 0 };
        }
        return { top: 0, right: 0, bottom: Math.min(slot.height, (awayRef.current ? measure(el).away : measure(el).collapsed)), left: 0 };
      },
    };
    return () => { apiRef.current = null; };
  }, [apiRef]);
  // Only the collapsed height counts as covered, so pulling the card up or down never moves the board.
  const collapsed = sizes?.collapsed ?? 0;
  const firstCover = useRef(true);
  useEffect(() => {
    if (firstCover.current) { firstCover.current = false; return; }
    onCover();
  }, [collapsed, side, onCover]);

  const canPull = !side && sizes !== null && sizes.expanded > sizes.collapsed + 1;
  const canAway = !side && sizes !== null && sizes.away > 0 && sizes.collapsed > sizes.away;
  const canDrag = canPull || canAway;
  // While dragged, how tall the card would be: down to its handle alone (a pull away), up to all of it.
  const lowest = canAway && sizes !== null ? sizes.away : sizes?.collapsed ?? 0;
  const highest = sizes === null ? 0 : canPull ? sizes.expanded : sizes.collapsed;
  const dragged = (h: number): number => Math.min(highest, Math.max(lowest, h));
  const height = sizes === null ? undefined : drag !== null ? drag : away && canAway ? sizes.away : open && canPull ? sizes.expanded : sizes.collapsed;

  // The pull: a press on the handle or the card's top that moves up or down follows the finger, then settles.
  const press = useRef<{ id: number; y: number; x: number; h: number; pulling: boolean; start: number } | null>(null);
  const swallowClick = useRef(false);
  const onPointerDown = (e: ReactPointerEvent<HTMLElement>): void => {
    if (!canDrag || sizes === null || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const t = e.target as Element;
    if (t.closest('.sheet-handle') === null && t.closest('.card-peek') === null) return;
    const onButton = t.closest('button') !== null && t.closest('.sheet-handle') === null;
    press.current = { id: e.pointerId, y: e.clientY, x: e.clientX, h: ref.current?.getBoundingClientRect().height ?? sizes.collapsed, pulling: false, start: onButton ? PULL_FROM_BUTTON_PX : PULL_START_PX };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLElement>): void => {
    const p = press.current;
    if (p === null || p.id !== e.pointerId || sizes === null) return;
    const dy = p.y - e.clientY;
    if (!p.pulling) {
      if (Math.abs(dy) < p.start || Math.abs(dy) < Math.abs(e.clientX - p.x)) return;
      p.pulling = true;
      ref.current?.setPointerCapture?.(e.pointerId);
    }
    setDrag(dragged(p.h + dy));
  };
  const settle = (e: ReactPointerEvent<HTMLElement>): void => {
    const p = press.current;
    if (p === null || p.id !== e.pointerId) return;
    press.current = null;
    if (!p.pulling || sizes === null) return;
    swallowClick.current = true;
    setTimeout(() => { swallowClick.current = false; }, 0);
    const moved = p.y - e.clientY;
    const now = dragged(p.h + moved);
    if (away) {
      // From the handle alone: a pull up brings the card back, all of it if pulled well past its top part.
      setDrag(null);
      if (moved <= PULL_START_PX) return;
      setAway(false);
      setOpen(canPull && now > sizes.collapsed + PULL_DECIDES_PX);
      return;
    }
    if (canAway && now <= sizes.collapsed - CLOSE_PULL_PX) {
      setDrag(null);
      setOpen(false);
      setAway(true);
      ref.current?.scrollTo?.({ top: 0 });
      return;
    }
    const up = canPull && (moved > PULL_DECIDES_PX ? true : moved < -PULL_DECIDES_PX ? false : now - sizes.collapsed > sizes.expanded - now);
    setOpen(up);
    setDrag(null);
    if (!up) ref.current?.scrollTo?.({ top: 0 });
  };
  const toggle = (): void => {
    if (away) { setAway(false); return; }
    if (!canPull) return;
    if (open) ref.current?.scrollTo?.({ top: 0 });
    setOpen(!open);
  };

  const isAway = away && canAway && !side;
  const cls = ['selection', side ? '' : 'pull', open && canPull && !isAway ? 'open' : '', isAway ? 'away' : '', drag !== null ? 'dragging' : ''].filter(Boolean).join(' ');
  const state = side ? 'side' : isAway ? 'away' : open && canPull ? 'expanded' : 'collapsed';
  return (
    <aside
      ref={ref} className={cls} data-testid="selection" data-selection={resetKey} data-sheet={state} data-ready={ready ? 'true' : undefined}
      style={height === undefined || side ? undefined : ({ '--sheet-h': `${height}px` } as CSSProperties)}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={settle} onPointerCancel={settle}
      onClickCapture={(e) => { if (swallowClick.current) { e.stopPropagation(); e.preventDefault(); swallowClick.current = false; } }}
    >
      {side ? null : (
        <button
          type="button" className="sheet-handle" data-testid="sheet-handle" aria-expanded={state === 'expanded'} disabled={!canDrag} data-pull={canPull ? undefined : 'close'}
          aria-label={isAway ? T.ui.sheetBack : state === 'expanded' ? T.ui.sheetLess : T.ui.sheetMore} onClick={toggle}
        >
          <span aria-hidden="true" />
        </button>
      )}
      <div className="sheet-body">{children}</div>
    </aside>
  );
}
