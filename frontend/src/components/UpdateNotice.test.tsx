import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { I18nProvider } from "@lingui/react";
import { i18n } from "@lingui/core";
import { UpdateNotice } from "./UpdateNotice";
import { entryOf, newerBuildServed } from "@/lib/appUpdate";

const page = (hash: string) =>
  `<html><head><script type="module" crossorigin src="/assets/index-${hash}.js"></script></head></html>`;
const serve = (body: string, ok = true) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok, text: async () => body })),
  );

let root: Root;
let tag: HTMLScriptElement;
beforeEach(() => {
  tag = document.createElement("script");
  tag.type = "text/plain";
  tag.setAttribute("src", "/assets/index-old_1.js");
  document.head.append(tag);
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  tag.remove();
  vi.unstubAllGlobals();
});

const show = (pathname: string) =>
  act(async () => {
    root.render(
      <I18nProvider i18n={i18n}>
        <UpdateNotice pathname={pathname} />
      </I18nProvider>,
    );
  });
const chunkGone = () =>
  act(async () => {
    window.dispatchEvent(new Event("vite:preloadError"));
    await new Promise((r) => setTimeout(r, 0));
  });
const notice = () => document.body.querySelector('[role="status"]');

test("a build is told apart by its entry script", async () => {
  expect(entryOf(page("gVuR-S_p"))).toBe("/assets/index-gVuR-S_p.js");
  expect(entryOf('<script type="module" src="/src/main.tsx">')).toBeNull();
  serve(page("new"));
  expect(await newerBuildServed("/assets/index-old_1.js")).toBe(true);
  expect(await newerBuildServed("/assets/index-new.js")).toBe(false);
  expect(await newerBuildServed(null), "the dev server").toBe(false);
});

test("a failing or half-deployed server is not a new version", async () => {
  serve(page("new"), false);
  expect(await newerBuildServed("/assets/index-old_1.js")).toBe(false);
  serve("<html>Bad gateway</html>");
  expect(await newerBuildServed("/assets/index-old_1.js")).toBe(false);
});

test("it says nothing on the current build", async () => {
  serve(page("old_1"));
  await show("/store");
  await chunkGone();
  expect(notice()).toBeNull();
});

test("it offers a refresh, but never at a table", async () => {
  serve(page("new"));
  await show("/game");
  await chunkGone();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(notice()).toBeNull();
  await show("/lobby");
  expect(notice()).toBeNull();
  await show("/store");
  expect(notice()?.textContent).toContain("A new version is available.");
  await act(async () => notice()!.querySelectorAll("button")[1].click());
  expect(notice()).toBeNull();
});
