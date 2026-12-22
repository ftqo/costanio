// Where a river runs across its tile: the centreline from mouth to mouth (or
// from a spring to one mouth), before any of it is cut.
//
// A few hundred candidate lines are drawn from the seed and scored on what
// makes a river read well: clear of the number and the border, changing
// direction without folding on itself, keeping to low ground, and leaving the
// terrain's big props where the base tile put them. The best few go on to be
// cut and dressed, and the one whose props fit best is the tile.
import { BORDER_APOTHEM, TILE_APOTHEM, hexApothem } from "./fields.ts";
import { CHIP_XZ } from "./heroes.ts";
import { stream, type Pt } from "./riverLattice.ts";

/** Half the water at a mouth, and half the cut: what the tile next door meets. */
export const MOUTH_WATER = 0.3;
export const MOUTH_CUT = 0.35;

/** The board's directions in index order; a tile lies half a turn round, so direction d is file edge d + 3. */
const DIRS = ["e", "ne", "nw", "w", "sw", "se"];

export interface Mouth {
  dir: string;
  /** Outward normal and tangent of its edge in the file frame. */
  n: Pt;
  t: Pt;
  /** The edge midpoint. */
  at: Pt;
}

export function mouthOf(dir: string): Mouth {
  const d = DIRS.indexOf(dir);
  if (d < 0) throw new Error(`"${dir}" is not a direction`);
  const a = (-Math.PI / 3) * ((d + 3) % 6);
  const n: Pt = [Math.cos(a), Math.sin(a)];
  return { dir, n, t: [-n[1], n[0]], at: [n[0] * TILE_APOTHEM, n[1] * TILE_APOTHEM] };
}

/** The mouths a shape id names, upstream first: `e_w_a` runs east to west, `e_w_b` back again, `src_ne` out north-east. */
export function mouthsOf(shape: string): { mouths: Mouth[]; source: boolean } {
  const s = shape.split("_");
  if (s[0] === "src") return { mouths: [mouthOf(s[1])], source: true };
  const ms = [mouthOf(s[0]), mouthOf(s[1])];
  return { mouths: s[2] === "b" ? ms.reverse() : ms, source: false };
}

export interface Route {
  /** Points about 0.05 apart, upstream to downstream. */
  line: Pt[];
  /** Distance along the line at each point. */
  s: number[];
  length: number;
  /** Signed curvature at each point (positive turns toward +t, the left bank's side). */
  bend: number[];
  score: number;
}

export interface RouteWants {
  /** Side-to-side reach of the meander, 0..1. */
  swing: number;
  /** How strongly the line keeps to low ground. */
  low: number;
  /** Big props the line should leave standing: where, how wide, how much it matters. */
  avoid: { x: number; z: number; r: number; w: number }[];
  /**
   * The two east-west tiles are there to look different: `a` (1) runs high on
   * one side of the tile and low on the other, `b` (-1) the other way about.
   */
  tilt?: number;
  /**
   * The least an east-west line moves up and down the tile; and with it set, no
   * shape keeps one heading for long. A straight river reads as a pipe.
   */
  wander?: number;
  /** A headwater rises on the highest ground it can reach. */
  source?: boolean;
}

const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Centripetal Catmull-Rom through the control points, resampled evenly. */
function curve(ctrl: Pt[]): Pt[] {
  const P: Pt[] = [
    lerp(ctrl[1], ctrl[0], 2),
    ...ctrl,
    lerp(ctrl[ctrl.length - 2], ctrl[ctrl.length - 1], 2),
  ];
  const fine: Pt[] = [];
  for (let i = 1; i < P.length - 2; i++) {
    const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    const t1 = Math.sqrt(dist(p0, p1)),
      t2 = t1 + Math.sqrt(dist(p1, p2)),
      t3 = t2 + Math.sqrt(dist(p2, p3));
    for (let k = 0; k < 40; k++) {
      const t = t1 + ((t2 - t1) * k) / 40;
      const a1 = lerp(p0, p1, t / t1),
        a2 = lerp(p1, p2, (t - t1) / (t2 - t1)),
        a3 = lerp(p2, p3, (t - t2) / (t3 - t2));
      fine.push(
        lerp(lerp(a1, a2, t / t2), lerp(a2, a3, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1)),
      );
    }
  }
  fine.push(ctrl[ctrl.length - 1]);
  let len = 0;
  const s = fine.map((p, i) => (i ? (len += dist(p, fine[i - 1])) : 0));
  const n = Math.max(8, Math.round(len / 0.05));
  const out: Pt[] = [];
  for (let k = 0, i = 0; k <= n; k++) {
    const want = (len * k) / n;
    while (i < s.length - 2 && s[i + 1] < want) i++;
    out.push(lerp(fine[i], fine[i + 1], (want - s[i]) / (s[i + 1] - s[i] || 1)));
  }
  return out;
}

export function makeRoute(ctrl: Pt[]): Route {
  const line = curve(ctrl);
  let len = 0;
  const s = line.map((p, i) => (i ? (len += dist(p, line[i - 1])) : 0));
  const W = 4;
  const bend = line.map((_, i) => {
    const a = line[Math.max(0, i - W)],
      b = line[i],
      c = line[Math.min(line.length - 1, i + W)];
    const u: Pt = [b[0] - a[0], b[1] - a[1]],
      v: Pt = [c[0] - b[0], c[1] - b[1]];
    const l = (Math.hypot(u[0], u[1]) + Math.hypot(v[0], v[1])) / 2;
    return l < 1e-6 ? 0 : Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) / l;
  });
  return { line, s, length: len, bend, score: 0 };
}

/** The point, unit direction and left normal at a distance along the route. */
export function station(R: Route, at: number): { p: Pt; dir: Pt; left: Pt; i: number } {
  let i = 0;
  while (i < R.s.length - 2 && R.s[i + 1] < at) i++;
  const a = R.line[Math.max(0, i - 1)],
    b = R.line[Math.min(R.line.length - 1, i + 2)];
  const l = dist(a, b) || 1;
  const dir: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const f = Math.max(0, Math.min(1, (at - R.s[i]) / (R.s[i + 1] - R.s[i] || 1)));
  return { p: lerp(R.line[i], R.line[i + 1], f), dir, left: [-dir[1], dir[0]], i };
}

/** The nearest point of the route: how far, how far along, and on which side. */
export function nearest(R: Route, x: number, z: number): { d: number; s: number; side: number } {
  let best = Infinity,
    at = 0,
    side = 1;
  for (let i = 0; i < R.line.length - 1; i++) {
    const [ax, az] = R.line[i],
      [bx, bz] = R.line[i + 1];
    const ex = bx - ax,
      ez = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
    const dx = x - ax - ex * t,
      dz = z - az - ez * t;
    const d = Math.hypot(dx, dz);
    if (d < best) {
      best = d;
      at = R.s[i] + (R.s[i + 1] - R.s[i]) * t;
      side = ex * dz - ez * dx >= 0 ? 1 : -1;
    }
  }
  return { d: best, s: at, side };
}

/** The water's edge keeps this far from the number's centre, so the centreline keeps half a river more. */
const CHIP_LINE = 1.36;
/** Away from its mouths the line keeps this far inside the border. */
const BORDER_LINE = 0.62;

/** The longest stretch that keeps within about 12 degrees of one heading. */
export function straightest(R: Route): number {
  let best = 0;
  for (let i = 0; i < R.line.length - 1; i++) {
    let lo = 0,
      hi = 0,
      turn = 0,
      j = i;
    while (j < R.line.length - 1 && hi - lo < 0.42) {
      turn += R.bend[j] * (R.s[j + 1] - R.s[j]);
      lo = Math.min(lo, turn);
      hi = Math.max(hi, turn);
      j++;
    }
    best = Math.max(best, R.s[j] - R.s[i]);
  }
  return best;
}

function scoreRoute(R: Route, mouths: Mouth[], wants: RouteWants, ground: (p: Pt) => number) {
  let cost = 0,
    turns = 0,
    lastSign = 0,
    relief = 0;
  for (let i = 0; i < R.line.length; i++) {
    const p = R.line[i];
    const chip = dist(p, CHIP_XZ);
    if (chip < CHIP_LINE) cost += 60 * (CHIP_LINE - chip);
    const nearMouth = Math.min(...mouths.map((m) => dist(p, m.at)));
    const room = BORDER_APOTHEM - hexApothem(p[0], p[1]);
    if (nearMouth > 0.95 && room < BORDER_LINE) cost += 25 * (BORDER_LINE - room);
    // Tighter than this and the inner bank closes up.
    const k = Math.abs(R.bend[i]);
    if (k > 1.9) cost += (k - 1.9) * 1.2;
    const sign = R.bend[i] > 0.45 ? 1 : R.bend[i] < -0.45 ? -1 : 0;
    if (sign && sign !== lastSign) {
      turns++;
      lastSign = sign;
    }
    relief += ground(p);
    // Folding back on itself.
    for (let j = i + 20; j < R.line.length; j += 3) if (dist(p, R.line[j]) < 0.95) cost += 0.6;
    for (const a of wants.avoid) {
      const d = Math.hypot(p[0] - a.x, p[1] - a.z) - a.r - 0.3;
      if (d < 0) cost += -d * a.w * 0.35;
    }
  }
  const n = R.line.length;
  if (wants.tilt) {
    const lean = R.line.reduce((sum, [x, z]) => sum + Math.sign(x) * z, 0) / n;
    cost += 14 * Math.max(0, 0.16 - lean * wants.tilt);
    if (wants.wander) {
      const zs = R.line.map((p) => p[1]);
      cost += 25 * Math.max(0, wants.wander - (Math.max(...zs) - Math.min(...zs)));
      // And each leans well its own way, whatever props that moves.
      cost += 60 * Math.max(0, 0.26 - lean * wants.tilt);
    }
  }
  if (wants.wander) cost += 9 * Math.max(0, straightest(R) - 1.3);
  cost += (relief / n) * wants.low * 6;
  // A river changes direction two or three times inside one hex.
  cost += Math.abs(turns - (wants.source ? 2 : 3)) * 0.9;
  const chord = dist(R.line[0], R.line[n - 1]);
  const sinuous = R.length / (chord || 1);
  const aim = 1.06 + 0.24 * wants.swing;
  cost += Math.abs(sinuous - aim) * 7;
  return cost;
}

/** Candidate centrelines for one shape, best first, no two alike. */
export function routes(
  shape: string,
  seed: number,
  wants: RouteWants,
  ground: (p: Pt) => number,
  keep = 6,
  tries = 700,
): Route[] {
  const { mouths, source } = mouthsOf(shape);
  const rnd = stream(seed, `route ${shape}`);
  const out: Route[] = [];
  // The first point inside a mouth: straight in, unless that is too near the
  // number (the two front corners), where the line turns off along its circle.
  const lead = (m: Mouth, a: number): Pt => {
    const p: Pt = [m.n[0] * a, m.n[1] * a];
    const d = dist(p, CHIP_XZ);
    const want = CHIP_LINE + 0.04;
    return d >= want ? p : lerp(CHIP_XZ, p, want / d);
  };
  for (let k = 0; k < tries; k++) {
    let ctrl: Pt[];
    const last = mouths[mouths.length - 1];
    if (source) {
      // Rise somewhere on the far side of the tile from the mouth, behind the number.
      const a = rnd() * Math.PI * 2,
        r = 0.35 + rnd() * 1.25;
      const head: Pt = [Math.cos(a) * r, 0.35 + Math.sin(a) * r * 0.8];
      const b = lead(last, 1.95);
      if (dist(head, b) < 1.9 || hexApothem(...head) > 1.5) continue;
      const mid = lerp(head, b, 0.35 + rnd() * 0.3);
      const l = dist(head, b);
      const side: Pt = [-(b[1] - head[1]) / l, (b[0] - head[0]) / l];
      const off = (rnd() - 0.5) * 1.5 * (0.5 + wants.swing);
      ctrl = [head, [mid[0] + side[0] * off, mid[1] + side[1] * off], b, last.at];
    } else {
      const a = lead(mouths[0], 1.95),
        b = lead(last, 1.95);
      const l = dist(a, b);
      const side: Pt = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      const n = 2 + (rnd() < 0.6 ? 1 : 0);
      const lean = (rnd() - 0.5) * 2.4;
      const zig = (rnd() < 0.5 ? 1 : -1) * (0.25 + rnd() * 0.75) * wants.swing;
      ctrl = [mouths[0].at, a];
      for (let i = 1; i <= n; i++) {
        const f = i / (n + 1) + (rnd() - 0.5) * 0.12;
        const c = lerp(a, b, f);
        const off = lean * Math.sin(Math.PI * f) + zig * (i % 2 ? 1 : -1) + (rnd() - 0.5) * 0.35;
        ctrl.push([c[0] + side[0] * off, c[1] + side[1] * off]);
      }
      ctrl.push(b, last.at);
    }
    const R = makeRoute(ctrl);
    R.score = scoreRoute(R, mouths, wants, ground);
    if (source) R.score -= ground(R.line[0]) * 1.5;
    out.push(R);
  }
  out.sort((a, b) => a.score - b.score);
  const picked: Route[] = [];
  for (const R of out) {
    if (picked.length >= keep) break;
    const apart = (Q: Route) => {
      let m = 0;
      for (let i = 0; i < R.line.length; i += 4)
        m = Math.max(m, nearest(Q, R.line[i][0], R.line[i][1]).d);
      return m;
    };
    if (picked.every((Q) => apart(Q) > 0.28)) picked.push(R);
  }
  return picked;
}
