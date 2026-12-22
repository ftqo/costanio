import * as React from "react";
import { createPortal } from "react-dom";
import { Trans, useLingui } from "@lingui/react/macro";
import { useAppUpdate } from "@/lib/appUpdate";
import { Button } from "@/components/ui/button";

/** Where a refresh would cost something: a game's clock, or a seat at a table. */
const QUIET = new Set(["/game", "/lobby", "/waiting-room"]);

/** Offers a refresh once a newer build is out. It waits until the player is
 * away from any table, and never reloads by itself. */
export function UpdateNotice({ pathname }: { pathname: string }) {
  const { t } = useLingui();
  const stale = useAppUpdate();
  const [closed, setClosed] = React.useState(false);
  if (!stale || closed || QUIET.has(pathname)) return null;
  return createPortal(
    <div
      role="status"
      className="fixed inset-x-4 bottom-4 z-110 mx-auto flex w-fit items-center gap-3 rounded-card border-2 border-border bg-secondary-background py-2 pl-4 pr-2 text-foreground shadow-hard"
    >
      <span className="min-w-0 text-balance text-sm font-bold">
        <Trans>A new version is available.</Trans>
      </span>
      <Button size="sm" onClick={() => window.location.reload()}>
        <Trans>Refresh</Trans>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t`Dismiss update notice`}
        onClick={() => setClosed(true)}
      >
        ×
      </Button>
    </div>,
    document.body,
  );
}
