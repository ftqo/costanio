import * as React from "react";
import type { Board } from "@/lib/types";

// Switching Islands installs a different board. Undo both parts of that
// edit together, leaving the independent scenario switches untouched.
type Snapshot = { board: Board; islands: boolean };
type History = {
  past: Snapshot[];
  current: Snapshot;
  future: Snapshot[];
  stroke: boolean;
  recorded: boolean;
};
const LIMIT = 100;

/** Immutable board snapshots, with a whole brush stroke counted as one edit. */
export function useBoardHistory(initial: () => Board) {
  const [history, setHistory] = React.useState<History>(() => ({
    stroke: false,
    recorded: false,
    past: [],
    current: { board: initial(), islands: false },
    future: [],
  }));
  const beginStroke = React.useCallback(() => {
    setHistory((h) => ({ ...h, stroke: true, recorded: false }));
  }, []);
  const endStroke = React.useCallback(() => {
    setHistory((h) => ({ ...h, stroke: false, recorded: false }));
  }, []);
  const setBoard = React.useCallback((board: Board, islands?: boolean) => {
    setHistory((h) => {
      const current = { board, islands: islands ?? h.current.islands };
      if (
        current.islands === h.current.islands &&
        JSON.stringify(h.current.board) === JSON.stringify(board)
      )
        return h;
      return {
        ...h,
        past: !h.stroke || !h.recorded ? [...h.past, h.current].slice(-LIMIT) : h.past,
        current,
        future: [],
        recorded: true,
      };
    });
  }, []);
  const reset = React.useCallback(
    (board: Board, islands = false) => {
      endStroke();
      setHistory({
        past: [],
        current: { board, islands },
        future: [],
        stroke: false,
        recorded: false,
      });
    },
    [endStroke],
  );
  const undo = React.useCallback(() => {
    endStroke();
    setHistory((h) =>
      h.past.length
        ? {
            ...h,
            past: h.past.slice(0, -1),
            current: h.past[h.past.length - 1],
            future: [h.current, ...h.future],
          }
        : h,
    );
  }, [endStroke]);
  const redo = React.useCallback(() => {
    endStroke();
    setHistory((h) =>
      h.future.length
        ? {
            ...h,
            past: [...h.past, h.current],
            current: h.future[0],
            future: h.future.slice(1),
          }
        : h,
    );
  }, [endStroke]);
  return {
    ...history.current,
    previous: history.past.at(-1)?.board,
    previousIslands: history.past.at(-1)?.islands,
    setBoard,
    reset,
    undo,
    redo,
    inStroke: history.stroke,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    beginStroke,
    endStroke,
  };
}
