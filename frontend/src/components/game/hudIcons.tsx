import { drawIcon } from "@/lib/drawIcon";
import {
  Boat,
  Boot,
  Bridge,
  Coins,
  Fish,
  HandDeposit,
  House,
  LockSimple,
  Path,
  ShieldCheck,
  ShieldWarning,
  Skull,
  Stack,
  Wall,
} from "@/lib/icons";

type Size = { size?: number };
function counter(Drawing: ReturnType<typeof drawIcon>, glyph?: string) {
  return function CounterIcon({ size = 14 }: Size) {
    return <Drawing aria-hidden size={size} weight="bold" data-glyph={glyph} />;
  };
}

// Keep card faces opaque where they overlap. On the narrow rail the single
// resource card uses the same art as the first card of the expanded hand.
const papers = {
  hand: "var(--fan-paper)",
  dev: "var(--fan-parchment)",
  progress: ["var(--fan-slate)", "var(--fan-wheat)", "var(--fan-sage)"],
};
function Cards({ kind, n, size }: Size & { kind: keyof typeof papers; n: number }) {
  const count = Math.min(4, Math.max(n, 1));
  const step = count === 4 ? 2.5 : 3.5;
  const angle = count === 4 ? 5 : 9;
  return (
    <svg
      aria-hidden
      data-glyph={kind}
      data-empty={n === 0 || undefined}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      strokeLinejoin="round"
    >
      {Array.from({ length: count }, (_, i) => {
        const offset = i - (count - 1) / 2;
        const paper = kind === "progress" ? papers.progress[i] : papers[kind];
        return (
          <g key={i} transform={`translate(${offset * step} 0) rotate(${offset * angle} 12 15)`}>
            <rect
              x={count === 1 ? 5 : 6.5}
              width={count === 1 ? 14 : 11}
              y={count === 1 ? 2 : 3}
              height={count === 1 ? 20 : 17}
              rx="2.5"
              fill={n === 0 ? "none" : paper}
              stroke="var(--fan-ink)"
              strokeWidth="1.9"
            />
            {kind === "progress" && i === 1 && (
              <g fill="var(--fan-ink)">
                <circle cx="8.35" cy="9" r="0.9" />
                <circle cx="8.35" cy="13" r="0.9" />
              </g>
            )}
            {kind === "dev" && (
              <path
                d="m12 5.8 1.7 3.8 4 .5-3 2.9.8 4.1-3.5-2-3.5 2 .8-4.1-3-2.9 4-.5Z"
                fill="var(--fan-ink)"
              />
            )}
            {kind === "hand" && i === count - 1 && n > 0 && (
              <path d="m12 7 3.2 4.5L12 16l-3.2-4.5Z" fill="var(--fan-ink)" />
            )}
          </g>
        );
      })}
    </svg>
  );
}
export function CardFan({ n }: { n: number }) {
  return <Cards n={n} size={17} kind="hand" />;
}
function Hand({ size = 14 }: Size) {
  return <Cards n={1} size={size} kind="hand" />;
}
function Development({ size = 16 }: Size) {
  return <Cards n={1} size={size} kind="dev" />;
}
function Progress({ size = 16 }: Size) {
  return <Cards n={3} size={size} kind="progress" />;
}

export const ResetView = counter(
  drawIcon(
    "M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0",
    "M12 2v5m0 10v5M2 12h5m10 0h5",
    "M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  ),
);
export const Icons = {
  hand: Hand,
  dev: Development,
  progress: Progress,
  commodity: counter(Stack),
  knight: counter(
    drawIcon(
      "M3 3l5 1 11 14-2 1L4 8ZM14 8l3-4 4-1-1 5-4 3",
      "M13 19l6-6m-2 4 4 4M5 13l6 6m-8 2 7-8",
    ),
  ),
  devCard: Development,
  knightShield: counter(drawIcon("M12 2 21 5q0 13-9 17Q3 18 3 5Z", "M12 7v10m-4-6h8")),
  roadBar: counter(drawIcon("M2 15 19 5l3 5L5 20Z", "M8 12l3 5m2-8 3 5")),
  wall: counter(Wall),
  defender: counter(
    drawIcon("M12 2 21 5v6q0 7-9 11-9-4-9-11V5Z", "", "M6.5 11 12 6l5.5 5H16v5h-3v-3h-2v3H8v-5Z"),
  ),
  shieldOk: counter(ShieldCheck),
  shieldWarn: counter(ShieldWarning),
  barbarian: counter(Skull),
  road: counter(Path),
  routeLength: counter(drawIcon("M2 21 8 3h8l6 18Z", "M12 7v2m0 5v2")),
  ship: counter(Boat),
  settlement: counter(House),
  city: counter(drawIcon("M2 21V10h8V6l6-4 6 4v15Z", "M10 10v11m6-11v2M6 15v2")),
  island: counter(
    drawIcon(
      "M2 20Q10 12 22 20Z",
      "M14 16Q14 9 10 6M3 10q1-6 7-4 5-6 10-1M10 6q7-1 10 6M5 3l5 3-3 6",
    ),
  ),
  fish: counter(Fish),
  bridge: counter(Bridge),
  coin: counter(Coins),
  gold: counter(
    drawIcon("M2 20l2-7h6l2 7ZM12 20l2-7h6l2 7ZM7 13l2-7h6l2 7Z", "M20 2v5m-2.5-2.5h5"),
    "gold",
  ),
  prisoner: counter(LockSimple),
  boot: counter(Boot),
  harbor: counter(
    drawIcon(
      "M9 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
      "M12 8v13M7 11h10M3 15q1 5 9 7 8-2 9-7M3 19v-4h3m12 0h3v4",
    ),
  ),
  keptVp: counter(
    drawIcon(
      "M10 20H5V5q0-3 3-3h8q3 0 3 3v4M5 16h5m2-1a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
      "M9 7h6m-2 11v4l3-2 3 2v-4",
    ),
  ),
  discard: counter(HandDeposit),
};
