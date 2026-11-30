/**
 * A second way out for anything a hover opened.
 *
 * Every hover popup here (`components/game/Tip`, the board's piece card in
 * `components/board/Board3D`) closes on its trigger's `pointerleave`. That is
 * enough in a top-level tab, and not enough inside the Discord Activity, which
 * runs this SPA in a cross-origin iframe nested in Discord's client: when the
 * cursor crosses the frame's edge quickly, the browser can deliver no
 * `pointerout`/`pointerleave` to the element it was over, because the move that
 * would have hit-tested away from it lands in the parent document. When the
 * cursor comes back in somewhere else, the frame sees an `over` from nowhere
 * and the old trigger never hears a leave.
 * The tip stays up over whatever the player is doing now. Discord's own chrome
 * laid over the frame (the Activity's hover controls, a popout) does the same.
 *
 * So, while a hover popup is open, this watches the document for evidence the
 * pointer is somewhere else, which is evidence the leave was lost:
 *
 *   a `pointerover` or `pointermove` whose target is outside the trigger (the
 *   pointer came back in, or moved, somewhere else);
 *
 *   a `pointerout` with no `relatedTarget` (the pointer left the document,
 *   reported at some level even when the trigger was skipped);
 *
 *   the window losing focus or the page being hidden (a click in Discord's UI,
 *   a tab switch), where no further pointer event may arrive at all.
 *
 * Touch is ignored for the pointer checks: a finger has no hover, and its
 * `over`/`leave` fire around every tap.
 *
 * Capture phase, so a handler that stops propagation cannot hide the evidence.
 * Listening only while something is open keeps the per-move cost off the board
 * the rest of the time.
 */
import * as React from "react";

/**
 * Calls `onExit` when the pointer is found outside `inside()`, or the page
 * loses the pointer altogether. Returns the unsubscribe. The caller decides
 * whether anything is open; `onExit` may run more than once.
 */
export function watchHoverExit(inside: () => Element | null, onExit: () => void): () => void {
  if (typeof document === "undefined") return () => {};

  const elsewhere = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    const el = inside();
    const t = e.target;
    if (el && t instanceof Node && el.contains(t)) return;
    onExit();
  };
  const out = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    if (e.relatedTarget === null) onExit();
  };
  const hidden = () => {
    if (document.visibilityState === "hidden") onExit();
  };

  document.addEventListener("pointerover", elsewhere, true);
  document.addEventListener("pointermove", elsewhere, true);
  document.addEventListener("pointerout", out, true);
  document.addEventListener("visibilitychange", hidden);
  window.addEventListener("blur", onExit);
  return () => {
    document.removeEventListener("pointerover", elsewhere, true);
    document.removeEventListener("pointermove", elsewhere, true);
    document.removeEventListener("pointerout", out, true);
    document.removeEventListener("visibilitychange", hidden);
    window.removeEventListener("blur", onExit);
  };
}

/**
 * `watchHoverExit` for a React trigger: watches while `active` (open, and
 * opened by hover), and calls the latest `onExit`.
 */
export function useHoverGuard(
  active: boolean,
  ref: React.RefObject<Element | null>,
  onExit: () => void,
): void {
  const exit = React.useRef(onExit);
  React.useLayoutEffect(() => {
    exit.current = onExit;
  });
  React.useEffect(() => {
    if (!active) return;
    return watchHoverExit(
      () => ref.current,
      () => exit.current(),
    );
  }, [active, ref]);
}
