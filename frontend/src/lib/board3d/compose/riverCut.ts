// Cut a route into the ground lattice: which triangles are water, how high
// every point stands, and what every triangle wears.
//
// Nothing here draws a line of its own. A lattice point near the route is WET
// and goes to the bed; its neighbours are the WATERLINE; a triangle of those
// is water, whole. So the visible edge of the river is always lattice edges
// (art/README.md, "The waterline is lattice edges, not a contour").
//
// The section is the one every river tile shares: bed 0.072, water 0.193, and
// at each mouth 0.60 of water in 0.70 of cut with the bank at 0.2205.
import { KeepOut } from "./fields.ts";
import { CHIP_KEEP, CHIP_XZ } from "./heroes.ts";
import { faceNormal, smoothstep, type Part, type Prim } from "./model.ts";
import { RINGS, clump, stream, type BaseGround, type Lattice, type Pt } from "./riverLattice.ts";
import { MOUTH_CUT, MOUTH_WATER, nearest, station, type Mouth, type Route } from "./riverRoute.ts";
import type { RiverTerrain, Tones } from "./riverTerrains.ts";

export const WATER_Y = 0.193;
export const BED_Y = 0.072;
const BED_DEPTH = WATER_Y - BED_Y;
/** The ground under the water's edge sits this far below the sheet. */
export const LIP = 0.004;
/** The bank at a mouth: the gutter sand's height, so a bridge deck lies flat. */
export const MOUTH_BANK_Y = 0.2205;
const MOUTH_BED_Y = 0.074;
/** Ground inside the number's disc stays under it. */
const CHIP_APRON = 1.07;
const CHIP_APRON_Y = 0.247;
/** Channel triangles nearer the number than this are drawn as ground (the disc as drawn is 0.88). */
const CHIP_DISC = 0.905;

/** Ground this far over the water is turf or rock, not a wet margin. */
const MARGIN_RISE = 0.247;

export interface Fall {
  /** A lattice point on the step, and the way the water goes over it. */
  at: Pt;
  dir: Pt;
  s: number;
  upper: number;
  lower: number;
  /** The ends of the step, on either bank. */
  ends: Pt[];
}

export interface Bar {
  /** Centre of the shingle, and the water's side of it. */
  at: Pt;
  s: number;
  side: number;
}

export interface Cut {
  L: Lattice;
  route: Route;
  mouths: Mouth[];
  /** Every point's final place and height. */
  pts: Pt[];
  y: number[];
  isWater: boolean[];
  /** The water's height over each water triangle. */
  level: number[];
  wet: boolean[];
  line: boolean[];
  /** How far each lattice point is from the water, and where along the route it lies. */
  dry: number[];
  /** The water each point's bank stands beside. */
  beside: number[];
  station: number[];
  side: number[];
  falls: Fall[];
  bars: Bar[];
  /** Distance to the water anywhere in plan. */
  water: KeepOut;
  /** Distance to the water and the shingle beside it: what a prop keeps off. */
  shore: KeepOut;
  /** What a pool's triangles wear under its water and round it (riverPool.ts). */
  pooled?: Map<number, string>;
}

/** Which lattice points near a mouth are pinned, and where to. */
function pinMouths(L: Lattice, mouths: Mouth[]): Map<number, { p: Pt; y: number; wet: boolean }> {
  const pins = new Map<number, { p: Pt; y: number; wet: boolean }>();
  for (const m of mouths) {
    L.pts.forEach(([x, z], i) => {
      if (L.ring[i] < RINGS) return;
      const a = x * m.n[0] + z * m.n[1],
        t = x * m.t[0] + z * m.t[1];
      if (a < 2.47 || Math.abs(t) > 0.45) return;
      const k = Math.round(t / 0.204);
      const to = [0, MOUTH_WATER, MOUTH_CUT][Math.abs(k)] * Math.sign(k);
      const y = [MOUTH_BED_Y, WATER_Y - LIP, MOUTH_BANK_Y][Math.abs(k)];
      pins.set(i, {
        p: [m.at[0] + m.t[0] * to, m.at[1] + m.t[1] * to],
        y,
        wet: k === 0,
      });
    });
  }
  return pins;
}

/** Distance from a point to a segment. */
function toSegment(x: number, z: number, a: Pt, b: Pt): number {
  const ex = b[0] - a[0],
    ez = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)),
  );
  return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t);
}

/** The six ways across a lattice line. */
const ACROSS: Pt[] = [0, 1, 2, 3, 4, 5].map((k) => [
  Math.cos((k * Math.PI) / 3),
  Math.sin((k * Math.PI) / 3),
]);

export function cutRiver(
  L: Lattice,
  base: BaseGround,
  route: Route,
  mouths: Mouth[],
  source: boolean,
  T: RiverTerrain,
  seed: number,
): Cut {
  const rnd = stream(seed, "cut");
  const pins = pinMouths(L, mouths);
  const pts = L.pts.map((p, i) => pins.get(i)?.p ?? p);
  const near = L.pts.map(([x, z]) => nearest(route, x, z));

  // --- which points are wet ------------------------------------------------
  const phase = rnd() * 6.28;
  const [wMin, wMax] = T.water.width;
  /** Half the bed's width along the route: it pinches and opens, and is one size at a mouth. */
  const half = (s: number) => {
    const fromMouth = Math.min(route.length - s, source ? Infinity : s);
    const free = smoothstep(0.45, 1.0, fromMouth);
    const wave = 0.5 + 0.5 * Math.sin(s * 2.6 + phase);
    const w = wMin + (wMax - wMin) * wave;
    // A headwater opens into its pool.
    const pool = source ? 0.17 * (1 - smoothstep(0.1, 0.5, s)) : 0;
    return 0.2 + (w + pool - 0.2) * free;
  };
  /** The straight run of cut every mouth shares, and the two points beside it a river may turn off through. */
  const throat = (i: number): "always" | "may" | null => {
    for (const m of mouths) {
      const a = L.pts[i][0] * m.n[0] + L.pts[i][1] * m.n[1],
        t = Math.abs(L.pts[i][0] * m.t[0] + L.pts[i][1] * m.t[1]);
      if (a > 2.35 && t < 0.12) return "always";
      if (a > 2.2 && a < 2.35 && t < 0.24) return "may";
    }
    return null;
  };
  const head = station(route, 0);
  /** Behind a spring there is rock, not pool. */
  const behind = (i: number) =>
    source &&
    (L.pts[i][0] - head.p[0]) * head.dir[0] + (L.pts[i][1] - head.p[1]) * head.dir[1] < -0.12;
  const mayBeWet = (i: number): boolean => {
    if (pins.has(i)) return pins.get(i)!.wet;
    if (behind(i)) return false;
    if (L.ring[i] >= 12 && !throat(i)) return false;
    return L.nbr[i].every(
      (j) => Math.hypot(pts[j][0] - CHIP_XZ[0], pts[j][1] - CHIP_XZ[1]) >= CHIP_KEEP + 0.006,
    );
  };
  const wet = L.pts.map(
    (_, i) => mayBeWet(i) && (pins.has(i) || throat(i) === "always" || near[i].d < half(near[i].s)),
  );
  // Knock off nubs and fill nicks, so the edge steps with the river's line.
  for (let pass = 0; pass < 3; pass++) {
    const n = L.pts.map((_, i) => L.nbr[i].filter((j) => wet[j]).length);
    for (let i = 0; i < wet.length; i++) {
      if (pins.has(i) || L.ring[i] >= 12) continue;
      if (wet[i] && n[i] <= 1) wet[i] = false;
      else if (!wet[i] && n[i] >= 4 && mayBeWet(i)) wet[i] = true;
    }
  }
  // One river: whatever is not joined to the first mouth goes dry.
  const start = [...pins].find(([, p]) => p.wet)![0];
  const joined = new Set([start]);
  for (const i of joined) for (const j of L.nbr[i]) if (wet[j]) joined.add(j);
  wet.forEach((w, i) => w && !joined.has(i) && (wet[i] = false));
  for (const [i, p] of pins)
    if (p.wet && !wet[i]) throw new Error("the river does not reach its mouth");
  if (![...pins].every(([i, p]) => !p.wet || joined.has(i)))
    throw new Error("the river is cut in two");

  const line = L.pts.map((_, i) => !wet[i] && L.nbr[i].some((j) => wet[j]));
  const isWater = L.tris.map(
    (t) =>
      t.every((i) => wet[i] || line[i]) && t.some((i) => wet[i]) && !t.every((i) => pins.has(i)),
  );
  // A pocket of bank with water on two sides is water too.
  const share = (a: number, b: number) =>
    L.tris[a].filter((v) => L.tris[b].includes(v)).length === 2;
  L.tris.forEach((t, k) => {
    if (isWater[k] || !t.every((i) => line[i]) || t.some((i) => pins.has(i))) return;
    const n = new Set(t.flatMap((v) => L.around[v])).values();
    let sides = 0;
    for (const o of n) if (o !== k && isWater[o] && share(o, k)) sides++;
    if (sides >= 2) isWater[k] = true;
  });

  const centre = (k: number): Pt => [
    (pts[L.tris[k][0]][0] + pts[L.tris[k][1]][0] + pts[L.tris[k][2]][0]) / 3,
    (pts[L.tris[k][0]][1] + pts[L.tris[k][1]][1] + pts[L.tris[k][2]][1]) / 3,
  ];

  // --- where it drops ------------------------------------------------------
  const drops = source ? T.falls.source : [];
  const top = drops.reduce((y, d) => y + d, WATER_Y);
  const falls: Fall[] = [];
  const tri = L.tris.map((_, k) => nearest(route, ...centre(k)));
  if (drops.length) {
    const from = 0.62,
      to = route.length - 0.85;
    let upper = top;
    drops.forEach((d, n) => {
      const f = drops.length === 1 ? 0.5 : n / (drops.length - 1);
      const want = from + (to - from) * f;
      const q = station(route, want);
      const dir = ACROSS.reduce((a, b) =>
        b[0] * q.dir[0] + b[1] * q.dir[1] > a[0] * q.dir[0] + a[1] * q.dir[1] ? b : a,
      );
      let at = 0;
      L.pts.forEach((p, i) => {
        if (
          Math.hypot(p[0] - q.p[0], p[1] - q.p[1]) <
          Math.hypot(L.pts[at][0] - q.p[0], L.pts[at][1] - q.p[1])
        )
          at = i;
      });
      falls.push({ at: L.pts[at], dir, s: want, upper, lower: upper - d, ends: [] });
      upper -= d;
    });
  }
  const over = (k: number, f: Fall) => {
    const c = centre(k);
    if (Math.abs(tri[k].s - f.s) < 0.5)
      return (c[0] - f.at[0]) * f.dir[0] + (c[1] - f.at[1]) * f.dir[1] > 0;
    return tri[k].s > f.s;
  };
  const level = L.tris.map((_, k) => {
    let y = top;
    for (const f of falls) if (over(k, f)) y = Math.min(y, f.lower);
    return y;
  });

  // --- heights -------------------------------------------------------------
  const edges: [Pt, Pt, number][] = [];
  const edgeCount = new Map<string, [number, number, number]>();
  L.tris.forEach((t, k) => {
    if (!isWater[k]) return;
    for (let e = 0; e < 3; e++) {
      const a = t[e],
        b = t[(e + 1) % 3];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (edgeCount.has(key)) edgeCount.delete(key);
      else edgeCount.set(key, [a, b, k]);
    }
  });
  for (const [a, b, k] of edgeCount.values()) edges.push([pts[a], pts[b], level[k]]);
  const waterPrim: Prim = {
    material: "",
    pos: new Float32Array(
      L.tris.flatMap((t, k) =>
        isWater[k] ? t.flatMap((i) => [pts[i][0], level[k], pts[i][1]]) : [],
      ),
    ),
    nrm: new Float32Array(0),
  };
  const water = new KeepOut().add([waterPrim]).finish();

  // Shingle gathers on the inside of the sharpest bends, clear of the mouths.
  const bars: Bar[] = [];
  const bends = route.bend
    .map((b, i) => ({ b: Math.abs(b), i }))
    .filter(({ i }) => {
      const s = route.s[i];
      const p = route.line[i];
      return (
        s > (source ? 0.7 : 0.75) &&
        route.length - s > 0.75 &&
        falls.every((f) => Math.abs(f.s - s) > 0.45) &&
        Math.hypot(p[0] - CHIP_XZ[0], p[1] - CHIP_XZ[1]) > 1.2
      );
    })
    .sort((a, b) => b.b - a.b || a.i - b.i);
  for (const { i } of bends) {
    if (bars.length >= T.bars) break;
    const s = route.s[i];
    if (bars.some((b) => Math.abs(b.s - s) < 0.9)) continue;
    const q = station(route, s);
    const side = route.bend[i] >= 0 ? 1 : -1;
    const at: Pt = [q.p[0] + q.left[0] * side * 0.42, q.p[1] + q.left[1] * side * 0.42];
    if (Math.hypot(at[0] - CHIP_XZ[0], at[1] - CHIP_XZ[1]) < CHIP_KEEP + 0.1) continue;
    bars.push({ at, s, side });
  }
  const onBar = (i: number, d: number) =>
    Math.max(0, ...bars.map((b) => barWeight(b, near[i].s, near[i].side, d)));

  const dry: number[] = [];
  const beside: number[] = [];
  const y = L.pts.map((_, i) => {
    const [x, z] = pts[i];
    let d = Infinity,
      lvl = WATER_Y;
    for (const [a, b] of edges) {
      const q = toSegment(x, z, a, b);
      if (q < d) d = q;
    }
    // Beside a fall the bank stands to the upper water, not the lower.
    for (const [a, b, l] of edges) if (toSegment(x, z, a, b) < d + 0.08) lvl = Math.max(lvl, l);
    dry.push(wet[i] ? 0 : d);
    beside.push(lvl);
    const pin = pins.get(i);
    if (pin) return pin.y;
    const jig = rnd();
    const round = L.around[i].filter((k) => isWater[k]);
    if (round.length) {
      const low = Math.min(...round.map((k) => level[k]));
      if (!wet[i]) return low - LIP;
      const bed = low <= WATER_Y + 1e-9 ? BED_Y : low - BED_DEPTH;
      return bed + (near[i].d < 0.1 || jig < 0.5 ? 0 : 0.012 * jig);
    }
    // The bank climbs off the water at the terrain's own rate, then onto the base's ground.
    const bar = onBar(i, d);
    const rise = T.bank.rise * (1 + (jig - 0.5) * 2 * T.bank.rough);
    const foot = lvl + rise * (1 - bar) + 0.026 * bar + Math.max(0, d - 0.18) * 0.25;
    const up = smoothstep(T.bank.near + bar * 0.15, T.bank.far + bar * 0.15, d);
    let v = foot + (base.y[i] - foot) * up;
    // Low ground never drains the river: the bank stands clear of the water until well away from it.
    const floor = Math.min(lvl + 0.03, foot);
    if (v < floor) v += (floor - v) * (1 - smoothstep(0.6, 1.0, d));
    if (L.ring[i] >= 14) v = base.y[i];
    if (Math.hypot(x - CHIP_XZ[0], z - CHIP_XZ[1]) < CHIP_APRON) v = Math.min(v, CHIP_APRON_Y);
    return v;
  });

  for (const f of falls) {
    // The step's own lattice edges: where an upper water triangle meets a lower one.
    let lo = Infinity,
      hi = -Infinity,
      a = f.at,
      b = f.at;
    L.tris.forEach((t, k) => {
      if (!isWater[k] || Math.abs(level[k] - f.upper) > 1e-9) return;
      for (const i of t) {
        const lower = L.around[i].some((o) => isWater[o] && Math.abs(level[o] - f.lower) < 1e-9);
        if (!lower) continue;
        const u = -pts[i][0] * f.dir[1] + pts[i][1] * f.dir[0];
        if (u < lo) [lo, a] = [u, pts[i]];
        if (u > hi) [hi, b] = [u, pts[i]];
      }
    });
    if (hi - lo < 0.2) throw new Error("a fall is not across the river");
    f.ends = [a, b];
  }

  const barPrims: Prim = { ...waterPrim, pos: new Float32Array(0) };
  const barTris: number[] = [];
  L.tris.forEach((t, k) => {
    if (!isWater[k] && t.reduce((n, i) => n + onBar(i, dry[i]), 0) / 3 > 0.34)
      for (const i of t) barTris.push(pts[i][0], y[i], pts[i][1]);
  });
  barPrims.pos = new Float32Array(barTris);
  const shore = new KeepOut().add([waterPrim, barPrims]).finish();

  return {
    L,
    route,
    mouths,
    pts,
    y,
    isWater,
    level,
    wet,
    line,
    dry,
    beside,
    station: near.map((n) => n.s),
    side: near.map((n) => n.side),
    falls,
    bars,
    water,
    shore,
  };
}

/** How much a point belongs to a bar: 1 on the shingle, 0 off it. */
function barWeight(b: Bar, s: number, side: number, d: number): number {
  if (side !== b.side) return 0;
  return (1 - smoothstep(0.2, 0.44, Math.abs(s - b.s))) * (1 - smoothstep(0.16, 0.36, d));
}
const barHere = (C: Cut, b: Bar, i: number) =>
  C.wet[i] ? 0 : barWeight(b, C.station[i], C.side[i], C.dry[i]);
const mean = (t: readonly number[], f: (i: number) => number) =>
  t.reduce((n, i) => n + f(i), 0) / t.length;

// ------------------------------------------------------------------ paint --

/** Pick from weighted tones; `u` in [0, 1). */
export function tone(tones: Tones, u: number): string {
  const sum = tones.reduce((n, [, w]) => n + w, 0);
  let k = u * sum;
  for (const [m, w] of tones) if ((k -= w) < 0) return m;
  return tones[tones.length - 1][0];
}

/** Triangles gathered by part and material. */
class Sheets {
  private readonly parts = new Map<string, Map<string, number[]>>();
  put(part: string, material: string, tri: number[]): void {
    const p = this.parts.get(part) ?? new Map<string, number[]>();
    this.parts.set(part, p);
    const m = p.get(material);
    if (m) m.push(...tri);
    else p.set(material, [...tri]);
  }
  emit(terrain: string): Part[] {
    return [...this.parts].map(([name, mats]) => ({
      name: `${terrain}_${name}`,
      prims: [...mats].map(([material, list]) => {
        const pos = new Float32Array(list),
          nrm = new Float32Array(list.length);
        for (let t = 0; t < pos.length / 9; t++) {
          const n = faceNormal(pos, t);
          for (let k = 0; k < 3; k++) nrm.set(n, t * 9 + k * 3);
        }
        return { material, pos, nrm };
      }),
    }));
  }
}

/** Ground, channel, margin, mouth shingle, bars, water and falls, as named parts. */
export function paintRiver(
  C: Cut,
  base: BaseGround,
  terrain: string,
  T: RiverTerrain,
  seed: number,
): Part[] {
  const { L, pts, y } = C;
  const out = new Sheets();
  // Parts in a fixed order, whatever the first triangle is.
  const rnd = stream(seed, "paint");
  const phase = rnd() * 6.28;
  const moved = (i: number) => pts[i][0] !== L.pts[i][0] || pts[i][1] !== L.pts[i][1];
  const groundLevel = (i: number): [number, number, number] => [pts[i][0], y[i], pts[i][1]];

  L.tris.forEach((t, k) => {
    // Three draws a triangle, always, so one triangle's fate never shifts the next one's colour.
    const u = rnd(),
      v = rnd(),
      w = rnd();
    const c: Pt = [
      (pts[t[0]][0] + pts[t[1]][0] + pts[t[2]][0]) / 3,
      (pts[t[0]][1] + pts[t[1]][1] + pts[t[2]][1]) / 3,
    ];
    // Tones gather: most of the pick is chance, the rest a slow wave over the tile.
    const pick = Math.min(0.9999, u * 0.62 + (0.5 + 0.5 * clump(c[0] * 1.3, c[1] * 1.3)) * 0.38);
    const tri = t.flatMap(groundLevel);
    const chip = Math.hypot(c[0] - CHIP_XZ[0], c[1] - CHIP_XZ[1]);
    const nearDisc = t.some(
      (i) => Math.hypot(pts[i][0] - CHIP_XZ[0], pts[i][1] - CHIP_XZ[1]) < CHIP_DISC,
    );
    const pooled = C.pooled?.get(k);
    if (pooled) {
      out.put("ground", pooled, tri);
      return;
    }
    if (C.isWater[k]) {
      out.put("channel", tone(T.bed, u), tri);
      const wet = t.filter((i) => C.wet[i]).length;
      const sheet = t.flatMap((i) => {
        // The deep line lies a few millimetres down, so the surface has facets.
        const deep = C.wet[i] && C.dry[i] === 0 && nearest(C.route, ...pts[i]).d < 0.1;
        const dip = deep && !C.falls.some((f) => Math.abs(f.s - C.station[i]) < 0.35);
        return [pts[i][0], C.level[k] - (dip ? 0.0063 : 0), pts[i][1]];
      });
      const inside = Math.abs(C.route.bend[station(C.route, nearest(C.route, ...c).s).i]) > 0.7;
      const tones =
        wet === 3 ? T.water.deep : wet === 2 ? T.water.mid : inside ? T.water.shoal : T.water.edge;
      out.put("water", tone(tones, v), sheet);
      return;
    }
    const outer = t.every((i) => L.ring[i] >= 12);
    const atMouth = C.mouths.find(
      (m) => c[0] * m.n[0] + c[1] * m.n[1] > 2.2 && Math.abs(c[0] * m.t[0] + c[1] * m.t[1]) < 0.6,
    );
    // The triangle that closes the cut's corner at a mouth reaches the tile's edge.
    const seam = t.some((i) => moved(i));
    const touches = seam || t.some((i) => C.line[i]);
    if (touches && !nearDisc) {
      if (atMouth && outer && !t.some((i) => L.ring[i] >= 14)) {
        // Sand and shingle the river drops where it meets the next hex.
        out.put("fan", tone(T.shingle, u * 0.7), tri);
        return;
      }
    }
    const bar = nearDisc ? -1 : C.bars.findIndex((b) => mean(t, (i) => barHere(C, b, i)) > 0.34);
    if (bar >= 0) {
      out.put(`bar_${String(bar + 1).padStart(2, "0")}`, tone(T.shingle, u), tri);
      return;
    }
    if (touches && !nearDisc) {
      const pos = new Float32Array(tri);
      const flat = faceNormal(pos, 0)[1];
      const lip = t.filter((i) => C.line[i]).length;
      const steep = flat < T.bank.steepNy || lip === 2;
      const material = steep
        ? tone(T.bank.wet, pick)
        : v < T.bank.turf
          ? base.mat[k]
          : tone(T.bank.dry, pick);
      out.put("channel", material, tri);
      return;
    }
    // The wet margin: one more row of triangles, coming and going along the reach.
    const d = Math.min(...t.map((i) => C.dry[i]));
    const s = t.reduce((n, i) => n + C.station[i], 0) / 3;
    const side = C.side[t[0]];
    const wave = 0.5 + 0.5 * Math.sin(s * 2.9 + phase + (side > 0 ? 0 : 2.4));
    const high = Math.max(...t.map((i) => y[i])),
      beside = Math.min(...t.map((i) => C.beside[i]));
    if (
      d < 0.2 &&
      !touches &&
      chip > CHIP_KEEP &&
      high < beside + MARGIN_RISE &&
      Math.min(...t.map((i) => y[i])) > beside + 0.004 &&
      wave * 0.75 + w * 0.45 > 1.05 - T.margin.share
    ) {
      out.put("margin", tone(T.margin.tones, pick), tri);
      return;
    }
    out.put("ground", base.mat[k], tri);
  });

  // --- falls: the hanging sheet, the foam under it, and the bank behind its ends ---
  const sides = new Map<string, number[]>();
  L.tris.forEach((t, k) => {
    if (!C.isWater[k]) return;
    for (let e = 0; e < 3; e++) {
      const a = t[e],
        b = t[(e + 1) % 3];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      sides.set(key, [...(sides.get(key) ?? []), k]);
    }
  });
  const foamed = new Set<number>();
  for (const [key, ks] of sides) {
    const [a, b] = key.split(",").map(Number);
    const P = (i: number, h: number) => [pts[i][0], h, pts[i][1]];
    if (ks.length === 2 && Math.abs(C.level[ks[0]] - C.level[ks[1]]) > 1e-6) {
      const hi = Math.max(C.level[ks[0]], C.level[ks[1]]),
        lo = Math.min(C.level[ks[0]], C.level[ks[1]]);
      out.put("water", T.water.fall, [...P(a, hi), ...P(a, lo), ...P(b, lo)]);
      out.put("water", T.water.fall, [...P(a, hi), ...P(b, lo), ...P(b, hi)]);
      const low = C.level[ks[0]] < C.level[ks[1]] ? ks[0] : ks[1];
      foamed.add(low);
      for (const i of L.tris[low])
        if (i !== a && i !== b)
          for (const o of L.around[i])
            if (
              C.isWater[o] &&
              C.level[o] === C.level[low] &&
              L.tris[o].includes(a) !== L.tris[o].includes(b)
            )
              foamed.add(-o - 1);
    }
    if (ks.length === 1) {
      const h = C.level[ks[0]];
      const [ga, gb] = [h - y[a], h - y[b]];
      if (ga < 0.01 && gb < 0.01) continue;
      const m = tone(T.bank.wet, 0.2);
      out.put("channel", m, [...P(a, y[a]), ...P(a, h), ...P(b, h)]);
      if (gb > 0.01) out.put("channel", m, [...P(a, y[a]), ...P(b, h), ...P(b, y[b])]);
    }
  }
  for (const f of [...foamed].sort((a, b) => b - a)) {
    // Every triangle at the foot of the step breaks white; the next row only here and there.
    const k = f >= 0 ? f : -f - 1;
    if (f < 0 && (foamed.has(k) || rnd() < 0.62)) continue;
    const t = L.tris[k];
    out.put(
      "fall",
      T.water.foam,
      t.flatMap((i) => [pts[i][0], C.level[k] + 0.006, pts[i][1]]),
    );
  }
  return out.emit(terrain);
}

/**
 * The slab with its top opened over the lattice: the base's walls and floor,
 * and a collar under the rim with a gap at each mouth.
 */
export function openSlab(base: Part[], mouths: Mouth[], name: string): Part {
  const top = Math.max(
    ...base.flatMap((p) => p.prims.flatMap((q) => [...q.pos].filter((_, i) => i % 3 === 1))),
  );
  const keep: Prim[] = [];
  const pos: number[] = [];
  for (const p of base)
    for (const q of p.prims) {
      const own: number[] = [];
      for (let i = 0; i < q.pos.length; i += 9)
        if (Math.min(q.pos[i + 1], q.pos[i + 4], q.pos[i + 7]) < top - 1e-4)
          for (let k = 0; k < 9; k++) own.push(q.pos[i + k]);
      pos.push(...own);
      keep.push(q);
    }
  const OUT = (3 * Math.sqrt(3)) / 2,
    IN = 2.468,
    GAP = 0.6;
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const n: Pt = [Math.cos(a), Math.sin(a)],
      t: Pt = [-n[1], n[0]];
    const P = (ap: number, u: number) => [n[0] * ap + t[0] * u, top, n[1] * ap + t[1] * u];
    const band = (u0: number, i0: number, u1: number, i1: number) => {
      // Seen from above (+y), counter-clockwise.
      const A = P(OUT, u0),
        B = P(OUT, u1),
        c = P(IN, i1),
        d = P(IN, i0);
      pos.push(...A, ...d, ...c, ...A, ...c, ...B);
    };
    const o = OUT / Math.sqrt(3),
      i = IN / Math.sqrt(3);
    const open = mouths.some((m) => m.n[0] * n[0] + m.n[1] * n[1] > 0.99);
    if (open) {
      band(-o, -i, -GAP, -GAP);
      band(GAP, GAP, o, i);
    } else band(-o, -i, o, i);
  }
  const P = new Float32Array(pos),
    N = new Float32Array(pos.length);
  for (let t = 0; t < P.length / 9; t++) {
    const n = faceNormal(P, t);
    for (let k = 0; k < 3; k++) N.set(n, t * 9 + k * 3);
  }
  return { name, prims: [{ material: keep[0].material, pos: P, nrm: N }] };
}
