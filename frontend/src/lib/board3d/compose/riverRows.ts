// Rows across a field: ripe corn, open furrows. They are not props with a spot
// of their own; they are how the ground is worked, so they stay where the base
// tile drew them and stop short of whatever crosses them: a square cut end at
// the bank, or at the foot of something that moved onto the field.
import { hull, insideDepth, type HeightField } from "./fields.ts";
import { faceNormal, type Part, type Prim } from "./model.ts";
import type { Pt } from "./riverLattice.ts";
import type { Body, Site, Standing } from "./riverPlace.ts";
import type { PropRule } from "./riverTerrains.ts";

/** A row shorter than this is not worth ploughing. */
const SHORTEST = 0.2;
const STEP = 0.02;

type V = [number, number, number];

export interface RowPiece {
  prims: Prim[];
  tris: number;
  length: number;
  standing: Standing;
}

/** Cut one row to the stretches that are clear. */
export function trimRow(
  b: Body,
  rule: PropRule,
  site: Site,
  others: Standing[],
  Gb: HeightField,
): RowPiece[] {
  // Its own line: the long way of its plan.
  const pts: Pt[] = b.all.map(([x, z]) => [x + b.at[0], z + b.at[1]]);
  let far = 0,
    dir: Pt = [1, 0];
  for (const p of pts)
    for (const q of pts) {
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (d > far + 1e-9) [far, dir] = [d, [(q[0] - p[0]) / d, (q[1] - p[1]) / d]];
    }
  // The diagonal leans across the row; its true line is the one it is thinnest along.
  let thin = Infinity,
    lean = 0;
  for (let a = -30; a <= 30; a++) {
    const [dx, dz] = turn(dir, a);
    const w = pts.map(([x, z]) => -x * dz + z * dx);
    const span = Math.max(...w) - Math.min(...w);
    if (span < thin - 1e-9) [thin, lean] = [span, a];
  }
  dir = turn(dir, lean);
  const along = (x: number, z: number) => x * dir[0] + z * dir[1];
  const across = (x: number, z: number) => -x * dir[1] + z * dir[0];
  const us = pts.map((p) => along(...p)),
    ws = pts.map((p) => across(...p));
  const u0 = Math.min(...us),
    u1 = Math.max(...us),
    w0 = Math.min(...ws),
    w1 = Math.max(...ws);
  const clear = (u: number) => {
    for (const w of [w0, (w0 + w1) / 2, w1]) {
      const x = u * dir[0] - w * dir[1],
        z = u * dir[1] + w * dir[0];
      if (site.shore.at(x, z) < rule.water) return false;
      if (
        others.some(
          (o) => near(o, x, z) && insideDepth(o.rule?.crowd ? o.foot : o.all, x, z) > -0.04,
        )
      )
        return false;
    }
    return true;
  };
  const runs: [number, number][] = [];
  let from: number | null = null;
  const n = Math.max(1, Math.round((u1 - u0) / STEP));
  for (let i = 0; i <= n + 1; i++) {
    const u = u0 + ((u1 - u0) * i) / n;
    const ok = i <= n && clear(u);
    if (ok && from === null) from = i ? u : -Infinity;
    if (!ok && from !== null) {
      runs.push([from, i > n ? Infinity : u - (u1 - u0) / n]);
      from = null;
    }
  }
  const out: RowPiece[] = [];
  for (const [a, c] of runs) {
    const length = Math.min(c, u1) - Math.max(a, u0);
    if (length < Math.min(SHORTEST, u1 - u0)) continue;
    let tris: { m: string; t: V[] }[] = b.clusters.flatMap((k) =>
      k.tris.map(({ prim, start: s }) => ({
        m: prim.material,
        t: [0, 3, 6].map((o): V => [prim.pos[s + o], prim.pos[s + o + 1], prim.pos[s + o + 2]]),
      })),
    );
    if (Number.isFinite(a)) tris = slice(tris, (p) => along(p[0], p[2]) - a, rule.cut!);
    if (Number.isFinite(c)) tris = slice(tris, (p) => c - along(p[0], p[2]), rule.cut!);
    if (!tris.length) continue;
    // Laid on the new ground as it lay on the old.
    const by = new Map<string, number[]>();
    const plan: Pt[] = [];
    for (const { m, t } of tris) {
      const list = by.get(m) ?? [];
      by.set(m, list);
      for (const [x, y, z] of t) {
        const o = Gb.sample(x, z),
          g = site.ground.sample(x, z);
        list.push(x, o && g ? y + g.y - o.y : y, z);
        plan.push([x, z]);
      }
    }
    const foot = hull(plan);
    const x = foot.reduce((k, p) => k + p[0], 0) / foot.length,
      z = foot.reduce((k, p) => k + p[1], 0) / foot.length;
    out.push({
      prims: [...by].map(([material, list]) => {
        const pos = new Float32Array(list),
          nrm = new Float32Array(list.length);
        for (let i = 0; i < pos.length / 9; i++) {
          const f = faceNormal(pos, i);
          for (let k = 0; k < 3; k++) nrm.set(f, i * 9 + k * 3);
        }
        return { material, pos, nrm };
      }),
      tris: tris.length,
      length,
      standing: {
        id: b.id,
        all: foot,
        foot,
        x,
        z,
        reach: Math.max(...foot.map((p) => Math.hypot(p[0] - x, p[1] - z))),
        sky: [],
        height: b.height,
      },
    });
  }
  return out;
}

const near = (o: Standing, x: number, z: number) => Math.hypot(o.x - x, o.z - z) < o.reach + 0.1;
const turn = ([x, z]: Pt, deg: number): Pt => {
  const a = (deg * Math.PI) / 180;
  return [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
};

/**
 * Keep the side where `d` is positive, and close the cut with a face of its
 * own. The face is built on the cut's own corners, so it is welded to the row.
 */
export function slice(
  tris: { m: string; t: V[] }[],
  d: (p: V) => number,
  cap: string,
): { m: string; t: V[] }[] {
  const out: { m: string; t: V[] }[] = [];
  const cuts: [V, V][] = [];
  // Always worked out from the kept end, so two faces agree on the corner they share.
  const meet = (a: V, b: V): V => {
    const [p, q] = d(a) >= 0 ? [a, b] : [b, a];
    const f = d(p) / (d(p) - d(q));
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
  };
  for (const { m, t } of tris) {
    const poly: V[] = [];
    let gone: V | null = null,
      back: V | null = null;
    for (let i = 0; i < 3; i++) {
      const a = t[i],
        b = t[(i + 1) % 3];
      const ka = d(a) >= 0,
        kb = d(b) >= 0;
      if (ka) poly.push(a);
      if (ka === kb) continue;
      const p = meet(a, b);
      poly.push(p);
      if (ka) gone = p;
      else back = p;
    }
    for (let i = 1; i < poly.length - 1; i++) out.push({ m, t: [poly[0], poly[i], poly[i + 1]] });
    // The face runs the other way along the edge it shares.
    if (gone && back && key(gone) !== key(back)) cuts.push([back, gone]);
  }
  if (cuts.length < 2) return out;
  // A row is open underneath, so the cut may be too: start from its loose end.
  const ends = new Set(cuts.map(([, b]) => key(b)));
  const start = (cuts.find(([a]) => !ends.has(key(a))) ?? cuts[0])[0];
  for (const [a, b] of cuts)
    if (key(a) !== key(start) && key(b) !== key(start)) out.push({ m: cap, t: [start, a, b] });
  return out;
}

const key = (p: V) => p.map((v) => v.toFixed(5)).join();

export const rowParts = (terrain: string, node: string, pieces: RowPiece[]): Part[] =>
  pieces.map((p, i) => ({
    name: `${terrain}_${node}_${String(i + 1).padStart(2, "0")}`,
    prims: p.prims,
  }));
