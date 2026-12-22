// The river's own details: stones, reeds, timber and the spring, set out by
// rule along a cut river (riverCut.ts).
//
// The shapes are modelled once in art/rivers/kit.blend, in placeholder tones
// (`Kit_stone`) that each terrain maps to its own materials. Where each goes is
// read off the river: rocks on the outside of bends and at the ends of a fall,
// reeds on the low bank, a ford or a fallen trunk over a straight reach, and
// the spring at the head of a headwater.
import { HeightField, hexApothem, hull } from "./fields.ts";
import { CHIP_KEEP, CHIP_XZ } from "./heroes.ts";
import { faceNormal, type Part, type Prim, type TileModel } from "./model.ts";
import { WATER_Y, tone, type Cut } from "./riverCut.ts";
import { stream, type Pt } from "./riverLattice.ts";
import { hidesNumber, overlap, type Standing } from "./riverPlace.ts";
import { station } from "./riverRoute.ts";
import type { RiverTerrain } from "./riverTerrains.ts";

/** One placed piece: its mesh, and what others must keep off. */
export interface Detail {
  part: Part;
  stand: Standing;
}

interface Pose {
  x: number;
  z: number;
  y: number;
  yaw: number;
  scale: number;
  /** Height scale, when it is not the same. */
  tall?: number;
  /** Rise per metre along the piece's own x. */
  pitch?: number;
}

/** The yaw that turns a piece's +x to a plan direction. */
const facing = (d: Pt) => (Math.atan2(-d[1], d[0]) * 180) / Math.PI;

export class RiverKit {
  private readonly shapes = new Map<string, Prim[]>();
  constructor(kit: TileModel) {
    for (const p of kit.parts) this.shapes.set(p.name.replace(/^Kit_/, ""), p.prims);
  }

  /** One kit shape, posed, in a terrain's materials. */
  put(shape: string, name: string, at: Pose, T: RiverTerrain, rnd: () => number): Detail {
    const prims = this.shapes.get(shape);
    if (!prims) throw new Error(`art/rivers/kit.glb has no Kit_${shape}`);
    const a = (at.yaw * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a);
    const byMat = new Map<string, number[]>();
    const plan: Pt[] = [],
      sky: [number, number, number][] = [];
    let height = 0;
    for (const prim of prims) {
      const to = T.kit[prim.material] ?? prim.material;
      for (let i = 0; i < prim.pos.length; i += 9) {
        const material = typeof to === "string" ? to : tone(to, rnd());
        const list = byMat.get(material) ?? [];
        byMat.set(material, list);
        for (let k = 0; k < 9; k += 3) {
          const lx = prim.pos[i + k] * at.scale,
            ly = prim.pos[i + k + 1] * (at.tall ?? at.scale),
            lz = prim.pos[i + k + 2] * at.scale;
          const h = ly + lx * (at.pitch ?? 0);
          const p: Pt = [at.x + lx * c + lz * s, at.z - lx * s + lz * c];
          list.push(p[0], at.y + h, p[1]);
          plan.push(p);
          if (h > 0.12) sky.push([p[0], p[1], h]);
          height = Math.max(height, h);
        }
      }
    }
    const all = hull(plan);
    return {
      part: {
        name,
        prims: [...byMat].map(([material, list]) => {
          const pos = new Float32Array(list),
            nrm = new Float32Array(list.length);
          for (let t = 0; t < pos.length / 9; t++) {
            const n = faceNormal(pos, t);
            for (let k = 0; k < 3; k++) nrm.set(n, t * 9 + k * 3);
          }
          return { material, pos, nrm };
        }),
      },
      stand: {
        id: name,
        all,
        foot: all,
        x: at.x,
        z: at.z,
        reach: Math.max(...all.map((p) => Math.hypot(p[0] - at.x, p[1] - at.z))),
        sky,
        height,
      },
    };
  }
}

const chip = (p: Pt) => Math.hypot(p[0] - CHIP_XZ[0], p[1] - CHIP_XZ[1]);

/** A detail stands inside the border, off the number and off every bridge site. */
function allowed(d: Detail, C: Cut, others: Standing[], gap = 0.01): boolean {
  for (const [x, z] of d.stand.all) {
    if (hexApothem(x, z) > 2.42) return false;
    if (chip([x, z]) < CHIP_KEEP + 0.015) return false;
    for (const m of C.mouths)
      if (x * m.n[0] + z * m.n[1] > 1.95 && Math.abs(x * m.t[0] + z * m.t[1]) < 0.62) return false;
  }
  if (hidesNumber(d.stand)) return false;
  // Under a tree's crown is room enough for a stone or a fern.
  return others.every((o) => overlap(d.stand.all, o.rule?.crowd ? o.foot : o.all) <= -gap);
}

/** How far the water reaches to the left (+1) or right (-1) of a point on the route. */
function reachOf(C: Cut, p: Pt, dir: Pt): number {
  let r = 0;
  while (r < 1 && C.water.covers(p[0] + dir[0] * r, p[1] + dir[1] * r)) r += 0.02;
  return r;
}

export interface Crossing {
  s: number;
  p: Pt;
  /** Across the river, and how far the water reaches each way. */
  over: Pt;
  a: number;
  b: number;
  cost: number;
}

/** Places to cross, best first: straight, narrow, away from the number, the mouths and any fall. */
function crossings(C: Cut): Crossing[] {
  const R = C.route;
  const out: Crossing[] = [];
  for (let s = 0.95; s < R.length - 0.95; s += 0.08) {
    const q = station(R, s);
    if (C.falls.some((f) => Math.abs(f.s - s) < 0.5)) continue;
    const a = reachOf(C, q.p, q.left),
      b = reachOf(C, q.p, [-q.left[0], -q.left[1]]);
    const cost =
      (a + b) * 1.2 +
      Math.abs(R.bend[q.i]) * 0.5 +
      Math.max(0, 1.75 - chip(q.p)) +
      Math.max(0, ...C.bars.map((k) => 0.6 - Math.abs(k.s - s)));
    out.push({ s, p: q.p, over: q.left, a, b, cost });
  }
  return out.sort((x, y) => x.cost - y.cost);
}

/** What the river itself brings, set out before any prop looks for a place. */
export function riverFixtures(
  C: Cut,
  ground: HeightField,
  kit: RiverKit,
  T: RiverTerrain,
  terrain: string,
  source: boolean,
  seed: number,
  /** What is on the tile already: its pools. */
  before: Standing[] = [],
): { details: Detail[]; foam: Part[] } {
  const rnd = stream(seed, "fixtures");
  const out: Detail[] = [];
  const foam: Part[] = [];
  const others = () => [...before, ...out.map((d) => d.stand)];
  const name = (n: string) => `${terrain}_${n}`;
  const yAt = (x: number, z: number) => ground.sample(x, z)?.y ?? WATER_Y;

  if (source && T.details.spring) {
    const q = station(C.route, 0);
    const back = 0.26;
    const top = Math.max(...C.level.filter((_, k) => C.isWater[k]));
    const d = kit.put(
      "spring",
      name("spring"),
      {
        x: q.p[0] - q.dir[0] * back,
        z: q.p[1] - q.dir[1] * back,
        y: top - 0.02,
        yaw: facing(q.dir),
        scale: 1,
      },
      T,
      rnd,
    );
    if (!allowed(d, C, before)) throw new Error("no room for the spring");
    out.push(d);
  }

  let rocks = 0;
  const rock = (p: Pt, scale: number): boolean => {
    const shape = ["rock_a", "rock_b", "rock_c"][Math.floor(rnd() * 3)];
    const y = Math.min(yAt(...p), yAt(p[0] + 0.1, p[1]), yAt(p[0] - 0.1, p[1]));
    const d = kit.put(
      shape,
      name(`bankrock_${String(rocks + 1).padStart(2, "0")}`),
      { x: p[0], z: p[1], y, yaw: rnd() * 360, scale },
      T,
      rnd,
    );
    if (!allowed(d, C, others())) return false;
    out.push(d);
    rocks++;
    return true;
  };
  // A rock at each end of every fall holds its lip.
  for (const f of C.falls) for (const e of f.ends) if (rocks < T.details.rocks) rock(e, 0.9);

  const cross = crossings(C);
  const ford = (): boolean => {
    for (const c of cross) {
      const w = c.a + c.b;
      if (w > 1.05) continue;
      const n = Math.max(3, Math.round(w / 0.29));
      const set: Detail[] = [];
      for (let i = 0; i < n; i++) {
        const u = -c.b + (w * (i + 0.5)) / n;
        const x = c.p[0] + c.over[0] * u + (rnd() - 0.5) * 0.05,
          z = c.p[1] + c.over[1] * u + (rnd() - 0.5) * 0.05;
        const y = yAt(x, z);
        // Standing on the bed, their tops a hand clear of the water.
        const tall = (WATER_Y + 0.045 + rnd() * 0.012 - y) / 0.115;
        const stone = kit.put(
          ["ford_a", "ford_b", "ford_c"][i % 3],
          name(`ford_${String(i + 1).padStart(2, "0")}`),
          { x, z, y, yaw: rnd() * 360, scale: 1.2 + rnd() * 0.22, tall },
          { ...T, kit: { ...T.kit, ...T.fordKit } },
          rnd,
        );
        stone.stand.open = true;
        set.push(stone);
      }
      if (!set.every((d) => allowed(d, C, others(), 0))) continue;
      out.push(...set);
      return true;
    }
    return false;
  };
  const log = (): boolean => {
    for (const c of cross) {
      if (c.a + c.b > 0.98) continue;
      for (const lean of [18, -18, 0]) {
        const r = (lean * Math.PI) / 180;
        const d: Pt = [
          c.over[0] * Math.cos(r) - c.over[1] * Math.sin(r),
          c.over[0] * Math.sin(r) + c.over[1] * Math.cos(r),
        ];
        const m = (c.a - c.b) / 2;
        const x = c.p[0] + c.over[0] * m,
          z = c.p[1] + c.over[1] * m;
        const ya = yAt(x - d[0] * 0.55, z - d[1] * 0.55),
          yb = yAt(x + d[0] * 0.55, z + d[1] * 0.55);
        if (Math.abs(ya - yb) > 0.14) continue;
        const t = kit.put(
          "log",
          name("log"),
          { x, z, y: (ya + yb) / 2 - 0.012, yaw: facing(d), scale: 1, pitch: (yb - ya) / 1.1 },
          T,
          rnd,
        );
        if (!allowed(t, C, others())) continue;
        t.stand.open = true;
        out.push(t);
        return true;
      }
    }
    return false;
  };
  if (T.details.log && T.details.ford) {
    const [first, second] = rnd() < 0.5 ? [log, ford] : [ford, log];
    if (!first()) second();
  } else if (T.details.ford) ford();
  else if (T.details.log) log();

  if (T.details.rapids && !source) {
    // Boulders in the stream over one straight reach, the water white round them.
    const c = cross[0];
    const white = new Set<number>();
    for (let i = 0; c && i < T.details.rapids; i++) {
      const q = station(C.route, c.s + (i - (T.details.rapids - 1) / 2) * 0.2);
      const u = (i % 2 ? -1 : 1) * (0.1 + rnd() * 0.12);
      const x = q.p[0] + q.left[0] * u,
        z = q.p[1] + q.left[1] * u;
      const d = kit.put(
        ["rock_c", "rock_a", "rock_b"][i % 3],
        name(`rapid_${String(i + 1).padStart(2, "0")}`),
        {
          x,
          z,
          y: yAt(x, z),
          yaw: rnd() * 360,
          scale: 0.72 + rnd() * 0.2,
          tall: 1.05 + rnd() * 0.25,
        },
        T,
        rnd,
      );
      if (!allowed(d, C, others(), -0.02)) continue;
      out.push(d);
      C.L.tris.forEach((t, k) => {
        if (!C.isWater[k]) return;
        const cx = (C.pts[t[0]][0] + C.pts[t[1]][0] + C.pts[t[2]][0]) / 3 - x,
          cz = (C.pts[t[0]][1] + C.pts[t[1]][1] + C.pts[t[2]][1]) / 3 - z;
        const down = cx * q.dir[0] + cz * q.dir[1],
          off = Math.abs(cx * q.left[0] + cz * q.left[1]);
        if (down > -0.06 && down < 0.24 && off < 0.13) white.add(k);
      });
    }
    const pos = [...white]
      .sort((a, b) => a - b)
      .flatMap((k) => C.L.tris[k].flatMap((i) => [C.pts[i][0], C.level[k] + 0.006, C.pts[i][1]]));
    if (pos.length) {
      const P = new Float32Array(pos),
        N = new Float32Array(pos.length);
      for (let i = 1; i < N.length; i += 3) N[i] = 1;
      foam.push({ name: name("fall"), prims: [{ material: T.water.foam, pos: P, nrm: N }] });
    }
  }
  return { details: out, foam };
}

/** Rocks and reeds along the water, in the room the props left. */
export function riverDressing(
  C: Cut,
  ground: HeightField,
  kit: RiverKit,
  T: RiverTerrain,
  terrain: string,
  standing: Standing[],
  rocksSoFar: number,
  seed: number,
): Detail[] {
  const rnd = stream(seed, "dressing");
  const out: Detail[] = [];
  const others = () => [...standing, ...out.map((d) => d.stand)];
  const yAt = (p: Pt) =>
    Math.min(
      ...[
        [0, 0],
        [0.07, 0],
        [-0.07, 0],
        [0, 0.07],
        [0, -0.07],
      ].map(([a, b]) => ground.sample(p[0] + a, p[1] + b)?.y ?? Infinity),
    );
  const onBar = (p: Pt) => C.bars.some((b) => Math.hypot(p[0] - b.at[0], p[1] - b.at[1]) < 0.4);

  // Rocks: where the current runs hard against the bank, the outside of bends first.
  const banks = C.L.pts
    .map((p, i) => ({ p, i }))
    .filter(({ i, p }) => C.line[i] && C.L.ring[i] < 11 && !onBar(p))
    .map(({ p, i }) => {
      const k = C.route.bend[station(C.route, C.station[i]).i] * -C.side[i];
      return { p, i, want: k + rnd() * 0.5 };
    })
    .sort((a, b) => b.want - a.want);
  let rocks = rocksSoFar;
  const placed: Pt[] = [];
  for (const { p } of banks) {
    if (rocks >= T.details.rocks) break;
    if (placed.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.7)) continue;
    const n = rocks;
    const d = kit.put(
      ["rock_a", "rocks", "rock_c", "rock_b"][n % 4],
      `${terrain}_bankrock_${String(n + 1).padStart(2, "0")}`,
      { x: p[0], z: p[1], y: yAt(p), yaw: rnd() * 360, scale: 0.7 + rnd() * 0.35 },
      T,
      rnd,
    );
    if (!allowed(d, C, others())) continue;
    out.push(d);
    placed.push(p);
    rocks++;
  }

  // Reeds: on the low bank, a clump and then a gap, two or three clumps together.
  const low = C.L.pts
    .map((p, i) => ({ p, i, want: rnd() }))
    .filter(({ p, i }) => C.dry[i] > 0.1 && C.dry[i] < 0.24 && C.L.ring[i] < 12 && !onBar(p))
    .sort((a, b) => b.want - a.want);
  const clumps: Pt[] = [];
  for (const { p } of low) {
    if (clumps.length >= T.details.reedCount) break;
    const near = clumps.filter((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.5).length;
    if (near > 1 || clumps.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.3)) continue;
    const q: Pt = [p[0] + (rnd() - 0.5) * 0.08, p[1] + (rnd() - 0.5) * 0.08];
    const d = kit.put(
      T.details.reeds[clumps.length % T.details.reeds.length],
      `${terrain}_reeds_${String(clumps.length + 1).padStart(2, "0")}`,
      { x: q[0], z: q[1], y: yAt(q), yaw: rnd() * 360, scale: 0.8 + rnd() * 0.3 },
      T,
      rnd,
    );
    if (!allowed(d, C, others())) continue;
    out.push(d);
    clumps.push(p);
  }
  return out;
}
