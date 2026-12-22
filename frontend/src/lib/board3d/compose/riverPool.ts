// Still water beside a generated river: a pasture's pond, a marsh's pools.
//
// A pool is dug into the base tile's ground, so it cannot be carried like a
// prop. It is READ off the base (where, how big, which tones, what floats on it
// or stands round it), its old hollow is filled, and it is dug again in the new
// ground beside the river: whole lattice triangles, like the river itself.
import { HeightField, clustersOf, hexApothem, hull, insideDepth } from "./fields.ts";
import { CHIP_KEEP, CHIP_XZ } from "./heroes.ts";
import { partsWithRole, terrainOf, type Part, type TileModel } from "./model.ts";
import type { Place } from "./place.ts";
import { LIP, WATER_Y, tone, type Cut } from "./riverCut.ts";
import { CELL, stream, type BaseGround, type Lattice, type Pt } from "./riverLattice.ts";
import { nearest, station } from "./riverRoute.ts";
import { breaks, stand, type Body, type Site, type Standing } from "./riverPlace.ts";
import type { PoolRule } from "./riverTerrains.ts";
import { WATER_MATERIAL, isWaterBody } from "./water.ts";

/** The bed lies this far under a pool's water. */
const DEPTH = 0.05;
/** Dry ground between a pool and the river. */
const SPIT = 0.3;

/** One pool of the base tile. */
export interface Pool {
  at: Pt;
  /** Its water's outline about `at`. */
  outline: Pt[];
  reach: number;
  level: number;
  /** What goes with it, wherever it goes. */
  riders: Body[];
}

export interface PoolSpot {
  pool: Pool;
  x: number;
  z: number;
  scale: number;
  level: number;
  cost: number;
  /** Lattice points under the water, and those along its edge. */
  wet: Set<number>;
  line: Set<number>;
  tris: Set<number>;
  collar: Set<number>;
  standing: Standing;
}

/** The base tile's pools, largest first. `bodies` holds the riders, taken apart like any prop. */
export function poolsOf(base: TileModel, rule: PoolRule, bodies: Body[]): Pool[] {
  const T = terrainOf(base);
  const out: Pool[] = [];
  for (const p of partsWithRole(base, "prop")) {
    if (p.name.replace(/_\d+$/, "") !== `${T}_${rule.node}`) continue;
    for (const c of clustersOf(p.name, p.prims)) {
      if (!isWaterBody(c)) continue;
      const pts: Pt[] = [];
      let level = -Infinity;
      for (const t of c.tris)
        if (WATER_MATERIAL.test(t.prim.material))
          for (let k = 0; k < 9; k += 3) {
            pts.push([t.prim.pos[t.start + k], t.prim.pos[t.start + k + 2]]);
            level = Math.max(level, t.prim.pos[t.start + k + 1]);
          }
      const h = hull(pts);
      const at: Pt = [
        (Math.min(...h.map((q) => q[0])) + Math.max(...h.map((q) => q[0]))) / 2,
        (Math.min(...h.map((q) => q[1])) + Math.max(...h.map((q) => q[1]))) / 2,
      ];
      out.push({
        at,
        outline: h.map(([x, z]) => [x - at[0], z - at[1]]),
        reach: Math.max(...h.map(([x, z]) => Math.hypot(x - at[0], z - at[1]))),
        level,
        riders: [],
      });
    }
  }
  if (!out.length) throw new Error(`${T}: a pool rule names ${rule.node}, which holds no water`);
  // Each rider belongs to the pool it is nearest to, and only if it is near.
  for (const b of bodies) {
    const near = out
      .map((q) => ({ q, d: -insideDepth(q.outline, b.at[0] - q.at[0], b.at[1] - q.at[1]) }))
      .sort((a, c) => a.d - c.d)[0];
    if (near.d < 0.35) near.q.riders.push(b);
  }
  return out.sort((a, b) => b.reach - a.reach);
}

/** The base's ground with every pool filled in and grown over. */
export function healPools(L: Lattice, base: BaseGround, pools: Pool[], rule: PoolRule): BaseGround {
  const y = [...base.y],
    mat = [...base.mat];
  const rnd = stream(1, "heal");
  const depth = (p: Pool, x: number, z: number) => insideDepth(p.outline, x - p.at[0], z - p.at[1]);
  const dug = L.pts.map(([x, z]) => pools.some((p) => depth(p, x, z) > -CELL * 0.9));
  // The hollow takes the height of the ground round it.
  for (let pass = 0; pass < 60; pass++)
    for (let i = 0; i < y.length; i++)
      if (dug[i]) y[i] = L.nbr[i].reduce((n, j) => n + y[j], 0) / L.nbr[i].length;
  const centre = L.tris.map((t) => [
    (L.pts[t[0]][0] + L.pts[t[1]][0] + L.pts[t[2]][0]) / 3,
    (L.pts[t[0]][1] + L.pts[t[1]][1] + L.pts[t[2]][1]) / 3,
  ]);
  const muddy = new Set(rule.collar.map(([m]) => m));
  const patch = centre.map(([x, z], k) =>
    pools.some((p) => {
      const d = depth(p, x, z);
      return d > -0.05 || (d > -0.45 && muddy.has(base.mat[k]));
    }),
  );
  patch.forEach((p, k) => {
    if (!p) return;
    // Whatever grows nearest, a different neighbour each time, so tones stay mixed.
    const near = centre
      .map(([x, z], o) => ({ o, d: Math.hypot(x - centre[k][0], z - centre[k][1]) }))
      .filter(({ o, d }) => !patch[o] && !muddy.has(base.mat[o]) && d < 1.1)
      .sort((a, b) => a.d - b.d)
      .slice(0, 9);
    if (near.length) mat[k] = base.mat[near[Math.floor(rnd() * near.length)].o];
  });
  return { y, mat };
}

/** The places a pool could be dug on this tile, best first, each a clear step from the last. */
export function poolSpots(
  C: Cut,
  pool: Pool,
  rule: PoolRule,
  site: Site,
  others: Standing[],
  keep: number,
): PoolSpot[] {
  const { L } = C;
  const out: PoolSpot[] = [];
  const scales: number[] = [];
  for (let k = rule.scale[1]; k > rule.scale[0] - 1e-9; k -= 0.1) scales.push(k);
  for (const scale of scales)
    for (let i = 0; i < L.pts.length; i++) {
      if (L.ring[i] > 10) continue;
      const [x, z] = L.pts[i];
      const cost =
        Math.hypot(x - pool.at[0], z - pool.at[1]) * rule.stay + (rule.scale[1] - scale) * 1.6;
      const spot = dig(C, pool, rule, x, z, scale, cost);
      if (!spot) continue;
      if (others.some((o) => clash(spot.standing, o))) continue;
      // Its big riders have to fit too: a hut on stilts is what the pool is there for.
      if (
        pool.riders.some(
          (b) =>
            b.rule.rides === "over" && breaks(stand(b, riderSpot(spot, b)), site, others, 0.06),
        )
      )
        continue;
      out.push(spot);
    }
  out.sort((a, b) => a.cost - b.cost);
  const picked: PoolSpot[] = [];
  for (const s of out) {
    if (picked.length >= keep) break;
    if (picked.every((p) => Math.hypot(p.x - s.x, p.z - s.z) > 0.5)) picked.push(s);
  }
  return picked;
}

const clash = (a: Standing, b: Standing) => {
  if (Math.hypot(a.x - b.x, a.z - b.z) > a.reach + b.reach) return false;
  return (
    a.all.some(([x, z]) => insideDepth(b.all, x, z) > 0) ||
    b.all.some(([x, z]) => insideDepth(a.all, x, z) > 0) ||
    insideDepth(a.all, b.x, b.z) > 0
  );
};

/** Where a rider stands once its pool has moved: in the same place about the water. */
export const riderSpot = (s: PoolSpot, b: Body) => {
  const k = b.rule.rides === "over" ? 1 : s.scale;
  return {
    x: s.x + (b.at[0] - s.pool.at[0]) * k,
    z: s.z + (b.at[1] - s.pool.at[1]) * k,
    yaw: 0,
    scale: b.rule.rides === "over" ? Math.max(0.85, s.scale) : 1,
    cost: 0,
  };
};

function dig(
  C: Cut,
  pool: Pool,
  rule: PoolRule,
  x: number,
  z: number,
  scale: number,
  cost: number,
): PoolSpot | null {
  const { L } = C;
  const wet = new Set<number>();
  L.pts.forEach(([px, pz], i) => {
    if (Math.hypot(px - x, pz - z) > pool.reach) return;
    if (insideDepth(pool.outline, (px - x) / scale, (pz - z) / scale) * scale > CELL * 0.55)
      wet.add(i);
  });
  if (wet.size < rule.least) return null;
  const tris = new Set([...wet].flatMap((i) => L.around[i]));
  const line = new Set([...tris].flatMap((k) => L.tris[k]).filter((i) => !wet.has(i)));
  for (const i of [...wet, ...line]) {
    if (L.ring[i] > 12 || C.wet[i] || C.line[i] || C.water.at(...L.pts[i]) < SPIT) return null;
    const [px, pz] = L.pts[i];
    if (Math.hypot(px - CHIP_XZ[0], pz - CHIP_XZ[1]) < CHIP_KEEP + 0.12) return null;
    // Its lip is raised ground, and none of that lies under the number.
    for (const j of line.has(i) ? L.nbr[i] : [])
      if (Math.hypot(L.pts[j][0] - CHIP_XZ[0], L.pts[j][1] - CHIP_XZ[1]) < CHIP_KEEP + 0.03)
        return null;
    for (const m of C.mouths)
      if (px * m.n[0] + pz * m.n[1] > 1.9 && Math.abs(px * m.t[0] + pz * m.t[1]) < 0.62)
        return null;
  }
  // Level water: it stands at the lowest of its banks, and a steep place holds none.
  const ys = [...line].map((i) => C.y[i]).sort((a, b) => a - b);
  const level = Math.max(0.232, ys[Math.floor(ys.length * 0.25)]);
  const steep = ys[ys.length - 1] - ys[0];
  if (steep > rule.steep) return null;
  const collar = new Set(
    [...line].flatMap((i) => L.around[i]).filter((k) => !tris.has(k) && !C.isWater[k]),
  );
  const out = hull(
    [...line].map((i) => {
      const [px, pz] = L.pts[i];
      const d = Math.hypot(px - x, pz - z) || 1;
      return [px + ((px - x) / d) * 0.05, pz + ((pz - z) / d) * 0.05] as Pt;
    }),
  );
  if (out.some(([px, pz]) => hexApothem(px, pz) > 2.42)) return null;
  return {
    pool,
    x,
    z,
    scale,
    level,
    cost: cost + steep * 2,
    wet,
    line,
    tris,
    collar,
    standing: {
      id: "pool",
      all: out,
      foot: out,
      x,
      z,
      reach: Math.max(...out.map(([px, pz]) => Math.hypot(px - x, pz - z))),
      sky: [],
      height: 0,
    },
  };
}

/** Dig the chosen pools into a cut river's ground, and say what their triangles wear. */
export function digPools(C: Cut, spots: PoolSpot[], rule: PoolRule, seed: number): Cut {
  const y = [...C.y];
  const pooled = new Map<number, string>();
  const rnd = stream(seed, "pools");
  const pool = new Set(spots.flatMap((s) => [...s.wet, ...s.line]));
  for (const s of spots) {
    for (const i of s.wet) y[i] = s.level - DEPTH;
    for (const i of s.line) y[i] = s.level - LIP;
    const near = new Set([...s.line].flatMap((i) => C.L.nbr[i]));
    for (const i of near) {
      if (pool.has(i) || C.line[i] || C.wet[i] || C.L.ring[i] >= 14) continue;
      // A low lip all round, taking half of whatever the ground did there.
      y[i] = s.level + 0.022 + Math.max(0, C.y[i] - s.level - 0.022) * 0.55;
    }
    for (const k of s.tris) pooled.set(k, tone(rule.bed, rnd()));
    // One row of mud, broken here and there by what grows.
    for (const k of s.collar) {
      const u = rnd(),
        v = rnd();
      if (!pooled.has(k) && v < rule.muddy) pooled.set(k, tone(rule.collar, u));
    }
  }
  return { ...C, y, pooled };
}

/** The water of the chosen pools, one part each. */
export function poolSheets(
  C: Cut,
  spots: PoolSpot[],
  rule: PoolRule,
  terrain: string,
  seed: number,
): Part[] {
  const rnd = stream(seed, "pool water");
  return spots.map((s, n) => {
    const by = new Map<string, number[]>();
    for (const k of [...s.tris].sort((a, b) => a - b)) {
      const t = C.L.tris[k];
      const deep = t.filter((i) => s.wet.has(i)).length;
      const m = tone(deep === 3 ? rule.deep : rule.edge, rnd());
      const list = by.get(m) ?? [];
      by.set(m, list);
      for (const i of t) list.push(C.pts[i][0], s.level, C.pts[i][1]);
    }
    return {
      name: `${terrain}_${rule.name}_${String(n + 1).padStart(2, "0")}`,
      prims: [...by].map(([material, list]) => {
        const nrm = new Float32Array(list.length);
        for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
        return { material, pos: new Float32Array(list), nrm };
      }),
    };
  });
}

/** Everything that goes with a pool, set down with it: floating, standing over it, or on its bank. */
export function placeRiders(
  C: Cut,
  spots: PoolSpot[],
  site: Site,
  standing: Standing[],
): { places: Place[]; bodies: { body: Body; x: number; z: number }[] } {
  const places: Place[] = [];
  const bodies: { body: Body; x: number; z: number }[] = [];
  const G: HeightField = site.ground;
  for (const s of spots) {
    const sheet = hull([...s.line].map((i) => C.L.pts[i]));
    for (const b of [...s.pool.riders].sort((p, q) => q.reach - p.reach)) {
      const at = riderSpot(s, b);
      const st = stand(b, at);
      let yNew: number, yOld: number;
      if (b.rule.rides === "bank") {
        // Just outside the water, wherever the new edge is.
        let k = 0;
        const out = [at.x - s.x, at.z - s.z];
        const l = Math.hypot(out[0], out[1]) || 1;
        while (k < 12 && s.standing.all.length && insideDepth(sheet, at.x, at.z) > -b.reach) {
          at.x += (out[0] / l) * 0.05;
          at.z += (out[1] / l) * 0.05;
          k++;
        }
        const now = stand(b, at);
        if (
          breaks(
            now,
            site,
            standing.filter((o) => o !== s.standing),
            0.05,
          )
        )
          continue;
        const g = Math.min(
          ...[[at.x, at.z] as Pt, ...now.foot].map(([x, z]) => G.sample(x, z)?.y ?? Infinity),
        );
        yOld = Math.min(...b.clusters.map((c) => c.box[1]));
        yNew = g - 0.012;
        standing.push(now);
      } else {
        // Something floating has to have water under all of it.
        if (b.rule.rides === "float" && st.all.some(([x, z]) => insideDepth(sheet, x, z) < 0.015))
          continue;
        yOld = s.pool.level;
        yNew = s.level;
        standing.push(st);
      }
      bodies.push({ body: b, x: at.x, z: at.z });
      for (const c of b.clusters)
        places.push({
          c,
          ax: b.at[0],
          az: b.at[1],
          sx: at.x,
          sz: at.z,
          yaw: 0,
          scale: at.scale,
          yOld,
          yNew,
        });
    }
  }
  return { places, bodies };
}

/** Pads from the base tile's pools set out on the river's own slack water: the inside of bends, near the bank. */
export function riverPads(
  C: Cut,
  bodies: Body[],
  count: number,
  standing: Standing[],
  seed: number,
): Place[] {
  const rnd = stream(seed, "pads");
  const spots = C.L.tris
    .map((t, k) => {
      const x = (C.pts[t[0]][0] + C.pts[t[1]][0] + C.pts[t[2]][0]) / 3,
        z = (C.pts[t[0]][1] + C.pts[t[1]][1] + C.pts[t[2]][1]) / 3;
      const q = nearest(C.route, x, z);
      const slack = C.route.bend[station(C.route, q.s).i] * q.side;
      return { k, x, z, s: q.s, want: slack + rnd() * 0.6 + (q.d > 0.12 ? 0.3 : 0) };
    })
    .filter(({ k, s }) => C.isWater[k] && s > 0.7 && C.route.length - s > 0.7)
    .sort((a, b) => b.want - a.want);
  const out: Place[] = [];
  const put: Standing[] = [];
  for (const { x, z } of spots) {
    if (put.length >= count) break;
    const b = bodies[put.length % bodies.length];
    const st = stand(b, { x, z, yaw: 0, scale: 1, cost: 0 });
    // Pads lie together, a pair and then a gap, and never touch the bank.
    if (put.some((o) => Math.hypot(o.x - x, o.z - z) < 0.24)) continue;
    if (put.filter((o) => Math.hypot(o.x - x, o.z - z) < 0.6).length > 1) continue;
    if (!st.all.every(([px, pz]) => C.water.covers(px, pz))) continue;
    if ([...standing].some((o) => clash(o, st))) continue;
    put.push(st);
    for (const c of b.clusters)
      out.push({
        c,
        ax: b.at[0],
        az: b.at[1],
        sx: x,
        sz: z,
        yaw: 0,
        scale: 1,
        yOld: c.box[1],
        yNew: WATER_Y + 0.004,
      });
  }
  return out;
}
