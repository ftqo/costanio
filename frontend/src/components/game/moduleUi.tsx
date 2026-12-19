import { scenarioIcons } from "./scenarioIcons";
import * as React from "react";
import { ResIcon } from "@/components/asset/AssetParts";
import { RES, resIconSlot } from "@/lib/cardFace";
import { cn } from "@/lib/utils";

/**
 * Parts for the scenario panels (Raiders, Wagons, Explorers): a header with a
 * mono label, rows of glyph + words + chip + button, a movement bar, cargo
 * slots, mission cells. Drawn with the HUD's materials (`hud-primary`,
 * `hud-secondary`, `hud-chip`, the `--hud-*` tokens); styles are the `modp-`
 * block in index.css. Each part is a thin name for a class combination, so the
 * panels say what a thing is.
 */

/** A module-panel button: the amber primary, or the rimmed secondary. */
export const MBtn = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; quiet?: boolean }
>(function MBtn({ primary, quiet, className, type, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type ?? "button"}
      className={cn(
        "modp-btn",
        primary ? "hud-primary" : quiet ? "modp-btn-quiet" : "hud-secondary",
        className,
      )}
      {...rest}
    />
  );
});

/** A panel's header: the mono label on the left, a chip or two on the right. */
export function MHead({ label, children }: { label: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="modp-head">
      <span className="hud-lab">{label}</span>
      {children && <span className="modp-head-end">{children}</span>}
    </div>
  );
}

/** A counter chip: a glyph and a number, optionally a unit after it. */
export function MChip({
  icon,
  children,
  tone,
  className,
  ...rest
}: React.HTMLAttributes<HTMLSpanElement> & {
  icon?: React.ReactNode;
  tone?: "bad" | "good" | "focus";
}) {
  return (
    <span className={cn("hud-chip modp-chip", className)} data-tone={tone} {...rest}>
      {icon}
      {children}
    </span>
  );
}

/** A movement bar: `value` of `max`, filled in the focus colour. */
export function MBar({ value, max }: { value: number; max: number }) {
  const w = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <span className="modp-bar" aria-hidden>
      <i style={{ width: `${Math.round(w * 100)}%` }} />
    </span>
  );
}

/** One resource's art, at chip size, with the dark theme's rim light. */
export function ResArt({ idx, size = 16 }: { idx: number; size?: number }) {
  return <ResIcon slot={resIconSlot(idx)} size={size} className="hud-ic object-contain" />;
}

/**
 * A price as grouped resource art, the build tiles' `hud-cc` row: one icon per
 * kind and its count past one, the kind you are short of underlined.
 */
export function MCost({ cost, have }: { cost: Record<number, number>; have?: number[] }) {
  const items = RES.filter((r) => cost[r.idx]);
  return (
    <span className="modp-cost" aria-hidden>
      {items.map((r) => (
        <span
          key={r.idx}
          className="hud-cc"
          data-short={have && (have[r.idx] ?? 0) < cost[r.idx] ? "true" : undefined}
        >
          <ResArt idx={r.idx} size={15} />
          {cost[r.idx] > 1 && <sub>{cost[r.idx]}</sub>}
        </span>
      ))}
    </span>
  );
}

export type GlyphName = keyof typeof scenarioIcons;
export function Glyph({
  name,
  size = 14,
  className,
  style,
}: {
  name: GlyphName;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Drawing = scenarioIcons[name];
  return (
    <Drawing
      size={size}
      aria-hidden
      weight="bold"
      className={cn("shrink-0", className)}
      style={style}
    />
  );
}
