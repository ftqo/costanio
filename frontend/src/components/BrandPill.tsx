import * as React from "react";
import { Link } from "@tanstack/react-router";
import { inActivityMode } from "@/lib/activity";

/**
 * The COSTAN.IO wordmark. On the web it links to the homepage; in the Discord
 * Activity there is no homepage, so it renders as identically styled text.
 *
 * Memoised: callers pass a literal className, so it does not re-render with
 * the game screen on every socket frame.
 */
export const BrandPill = React.memo(function BrandPill({ className }: { className?: string }) {
  const mark = (
    <>
      <img src="/favicon.svg" width="36" height="36" alt="" />
      <span>COSTAN.IO</span>
    </>
  );
  if (inActivityMode())
    return (
      <span data-brand-lockup="" className={className}>
        {mark}
      </span>
    );
  return (
    <Link to="/" data-brand-lockup="" className={className}>
      {mark}
    </Link>
  );
});
