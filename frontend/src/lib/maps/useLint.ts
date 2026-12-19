import * as React from "react";
import { api } from "@/lib/api";
import type { Board, MapIssue } from "@/lib/types";

interface Check {
  board: Board;
  ruleset: string;
  attempt: number;
  status: "checked" | "failed";
  issues: MapIssue[];
}

// A result only belongs to the immutable board and ruleset that requested it.
// In particular, a failed or pending request is never an empty success.
export function useLint(board: Board | null, enabled: boolean, ruleset = "base", delayMs = 150) {
  const [attempt, retry] = React.useReducer((n: number) => n + 1, 0);
  const [result, setResult] = React.useState<Check | null>(null);
  React.useEffect(() => {
    if (!enabled || !board) return;
    let current = true;
    const run = async () => {
      try {
        const { issues } = await api.lintMap(board, ruleset);
        if (current) setResult({ board, ruleset, attempt, status: "checked", issues });
      } catch {
        if (current) setResult({ board, ruleset, attempt, status: "failed", issues: [] });
      }
    };
    const timer = window.setTimeout(() => void run(), delayMs);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [board, enabled, ruleset, delayMs, attempt]);
  const check =
    enabled &&
    board &&
    result?.board === board &&
    result.ruleset === ruleset &&
    result.attempt === attempt
      ? result
      : null;
  return {
    status: check?.status ?? (enabled && board ? "pending" : "idle"),
    issues: check?.issues ?? [],
    retry,
  };
}
