// Whether this tab is running an older build than the one being served.
//
// The page reconnects by itself after a deploy, so nothing else tells a player
// their copy is old. index.html is never cached and names the build's hashed
// entry script, so comparing that name with our own answers it, with no version
// number to maintain on either side.
import * as React from "react";
import { gameSocket } from "@/lib/ws";

const ENTRY = /\/assets\/index-[\w-]+\.js/;
/** The least time between two checks. */
export const CHECK_EVERY_MS = 10 * 60_000;

/** The entry script an index.html names, or null (the dev server has none). */
export function entryOf(html: string): string | null {
  return ENTRY.exec(html)?.[0] ?? null;
}

/** Whether a newer build is being served. A failed request says no. */
export async function newerBuildServed(own: string | null): Promise<boolean> {
  if (!own) return false;
  try {
    const res = await fetch("/", { cache: "no-store", credentials: "omit" });
    if (!res.ok) return false;
    const served = entryOf(await res.text());
    return served !== null && served !== own;
  } catch {
    return false;
  }
}

/**
 * True once a newer build is out. Asks when the socket comes back (a server
 * restart is usually a deploy), when the tab is returned to, now and then while
 * it stays open, and when a lazy chunk of the old build is gone.
 */
export function useAppUpdate(): boolean {
  const [stale, setStale] = React.useState(false);
  React.useEffect(() => {
    if (stale) return;
    const own = entryOf(document.documentElement.outerHTML);
    if (!own) return;
    let live = true;
    let last = Date.now();
    const check = () => {
      last = Date.now();
      void newerBuildServed(own).then((yes) => live && yes && setStale(true));
    };
    const idle = () => {
      if (document.visibilityState === "visible" && Date.now() - last >= CHECK_EVERY_MS) check();
    };
    let { status, everOpen } = gameSocket.getSnapshot();
    const off = gameSocket.subscribe(() => {
      const now = gameSocket.getSnapshot();
      // The first open is this page loading, not a reconnect.
      if (now.status === "open" && status !== "open" && everOpen) check();
      ({ status, everOpen } = now);
    });
    const timer = setInterval(idle, 60_000);
    document.addEventListener("visibilitychange", idle);
    window.addEventListener("vite:preloadError", check);
    return () => {
      live = false;
      off();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", idle);
      window.removeEventListener("vite:preloadError", check);
    };
  }, [stale]);
  return stale;
}
