// Every piece set on one mid-game board, with a button for each. Dev only.
import "../src/index.css";
import "../src/styles/pb-primitives.css";
import "../src/styles/pb-site.css";
import "../src/styles/archipelago.css";

import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Board3D } from "../src/components/board/Board3D";
import { activateLocale } from "../src/lib/i18n";
import type { FullView } from "../src/lib/types";
import viewData from "./board-shots.knights.view.json";

const SETS = [
  { name: "Classic", file: "pieces/classic.glb" },
  { name: "Default", file: "pieces.glb" },
  { name: "Pagoda", file: "pieces/pagoda.glb" },
  { name: "Toadstool", file: "pieces/toadstool.glb" },
];

const view = viewData as unknown as FullView;
const noop = () => {};

function PieceSets() {
  const asked = new URLSearchParams(window.location.search).get("set");
  const [set, setSet] = useState(SETS.find((s) => s.name.toLowerCase() === asked) ?? SETS[2]);
  return (
    <>
      <div className="fixed inset-0">
        <Board3D
          view={view}
          mode="none"
          pieceSet={set.file}
          onVertex={noop}
          onEdge={noop}
          onHex={noop}
          onInspect={noop}
          className="w-full h-full"
          controls
          onReady={() => {
            document.body.dataset.boardReady = "1";
          }}
        />
      </div>
      <nav className="fixed top-3 inset-x-14 z-10 flex flex-wrap justify-center gap-2">
        {SETS.map((s) => (
          <button
            key={s.name}
            type="button"
            aria-pressed={s === set}
            onClick={() => setSet(s)}
            className={`rounded-control px-4 py-2 text-[15px] font-semibold ${
              s === set ? "bg-btn-primary text-white" : "bg-secondary-background text-foreground"
            }`}
          >
            {s.name}
          </button>
        ))}
      </nav>
    </>
  );
}

await activateLocale("en");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PieceSets />
  </StrictMode>,
);
