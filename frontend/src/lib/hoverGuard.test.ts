import { test, expect, afterEach, vi } from "vitest";
import { watchHoverExit } from "./hoverGuard";

// The board's piece card uses the bare watcher (Board3D has no React trigger
// to hang the hook on), so its contract is pinned here directly.

let stop: (() => void) | null = null;
afterEach(() => {
  stop?.();
  stop = null;
  document.body.replaceChildren();
});

function setup() {
  const inside = document.createElement("div");
  const child = document.createElement("span");
  inside.appendChild(child);
  const outside = document.createElement("div");
  document.body.append(inside, outside);
  const onExit = vi.fn();
  stop = watchHoverExit(() => inside, onExit);
  return { inside, child, outside, onExit };
}

const ev = (type: string, init: PointerEventInit = {}) =>
  new PointerEvent(type, { bubbles: true, pointerType: "mouse", ...init });

test("pointer activity inside the trigger is not an exit", () => {
  const { inside, child, onExit } = setup();
  child.dispatchEvent(ev("pointermove"));
  inside.dispatchEvent(ev("pointerover"));
  expect(onExit).not.toHaveBeenCalled();
});

test("a pointer found elsewhere is an exit", () => {
  const { outside, onExit } = setup();
  outside.dispatchEvent(ev("pointerover", { relatedTarget: null }));
  expect(onExit).toHaveBeenCalledTimes(1);
  outside.dispatchEvent(ev("pointermove"));
  expect(onExit).toHaveBeenCalledTimes(2);
});

test("leaving the document is an exit, an ordinary out is not", () => {
  const { child, outside, onExit } = setup();
  child.dispatchEvent(ev("pointerout", { relatedTarget: outside }));
  expect(onExit).not.toHaveBeenCalled();
  child.dispatchEvent(ev("pointerout", { relatedTarget: null }));
  expect(onExit).toHaveBeenCalledTimes(1);
});

test("the window blurring or the page hiding is an exit", () => {
  const { onExit } = setup();
  window.dispatchEvent(new FocusEvent("blur"));
  expect(onExit).toHaveBeenCalledTimes(1);
  const vis = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  document.dispatchEvent(new Event("visibilitychange"));
  vis.mockRestore();
  expect(onExit).toHaveBeenCalledTimes(2);
});

test("touch is ignored: a finger has no hover to lose", () => {
  const { outside, onExit } = setup();
  outside.dispatchEvent(ev("pointerover", { pointerType: "touch" }));
  outside.dispatchEvent(ev("pointerout", { pointerType: "touch", relatedTarget: null }));
  expect(onExit).not.toHaveBeenCalled();
});

test("unsubscribing stops the watch", () => {
  const { outside, onExit } = setup();
  stop!();
  stop = null;
  outside.dispatchEvent(ev("pointerover"));
  window.dispatchEvent(new FocusEvent("blur"));
  expect(onExit).not.toHaveBeenCalled();
});
