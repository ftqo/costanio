import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import "../src/index.css";
import { Board3D } from "@/components/board/Board3D";
import { activateLocale, DEFAULT_LOCALE } from "@/lib/i18n";
import type { ReplayFrame } from "@/lib/replay/types";

await activateLocale(DEFAULT_LOCALE);
const frames: ReplayFrame[] = await (await fetch("/preview-frames.json")).json();
const root = createRoot(document.getElementById("root")!);
const noop = () => {};
const ready = () => (document.body.dataset.ready = "true");

function show(i: number) {
  flushSync(() =>
    root.render(
      <Board3D
        view={frames[i].view}
        mode="none"
        onVertex={noop}
        onEdge={noop}
        onHex={noop}
        onInspect={noop}
        className="w-full h-full"
        onReady={ready}
      />,
    ),
  );
}
Object.assign(window, { show });
show(0);
