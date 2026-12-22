// Find somewhere for everything that stands on a river tile.
//
// The base tile's props come apart into bodies (a tree, a peak, the hut with
// its woodpile), and each looks for the best spot by the rules its terrain
// gives it (riverTerrains.ts): hard rules first (off the water, the number,
// the border, the bridge sites, the board's corners, each other), then the
// cheapest of what is left, where moving, shrinking, standing on a slope and
// hiding the river all cost. The search is exhaustive over a fixed grid, so
// the same tile always comes out the same.
import {
  HeightField,
  KeepOut,
  clustersOf,
  hexApothem,
  hull,
  insideDepth,
  type Cluster,
} from "./fields.ts";
import { CHIP_KEEP, CHIP_XZ } from "./heroes.ts";
import { partsWithRole, terrainOf, type TileModel } from "./model.ts";
import { planPoint, type Place } from "./place.ts";
import { groupsOf } from "./props.ts";
import { isWaterBody } from "./water.ts";
import type { Pt } from "./riverLattice.ts";
import type { Mouth } from "./riverRoute.ts";
import type { PropRule } from "./riverTerrains.ts";

/** The game camera looks down at 56 degrees from the number's side: a metre of height hides this much ground behind it. */
export const SHADE = 1 / Math.tan((56 * Math.PI) / 180);
/** Placed bodies keep this far inside the border. */
const RIM_CLEAR = 2.44;
/** Cities stand on the board's corners; tall things keep this clear of one, plus their own reach. */
const CORNER_CLEAR = 0.8;
const CORNER_R = 3.144;
const TALL = 0.5;
/** A bridge stands at a mouth: nothing within this of the water's line there, past this apothem. */
const BRIDGE_HALF = 0.6;
const BRIDGE_FROM = 1.95;
/** The number as drawn, for what may hide it. */
const DISC = 0.92;
const GRID = 0.13;

/** One thing that is moved, turned and scaled whole. */
export interface Body {
  id: string;
  rule: PropRule;
  clusters: Cluster[];
  /** Its own centre on the base tile. */
  at: Pt;
  tris: number;
  /** Everything it covers, its foot, and points for what it hides (x, z, height over the ground), about `at`. */
  all: Pt[];
  foot: Pt[];
  sky: [number, number, number][];
  reach: number;
  height: number;
}

export interface Spot {
  x: number;
  z: number;
  yaw: number;
  scale: number;
  cost: number;
}

/** A body standing somewhere: what later bodies have to keep off. */
export interface Standing {
  id: string;
  all: Pt[];
  foot: Pt[];
  x: number;
  z: number;
  reach: number;
  sky: [number, number, number][];
  height: number;
  rule?: PropRule;
  /** A ford or a trunk over the water: nothing may stand between it and the camera. */
  open?: boolean;
}

export interface Site {
  water: KeepOut;
  shore: KeepOut;
  ground: HeightField;
  mouths: Mouth[];
}

/** Take a base tile's props apart into bodies, the ones that must be kept first and larger before smaller. */
export function bodiesOf(base: TileModel, rules: PropRule[], dug?: string): Body[] {
  const T = terrainOf(base);
  const Gb = new HeightField(partsWithRole(base, "ground").flatMap((p) => p.prims));
  const out: Body[] = [];
  const known = new Set([...rules.map((r) => r.node), dug].map((n) => `${T}_${n}`));
  for (const p of partsWithRole(base, "prop"))
    if (!known.has(p.name) && !known.has(p.name.replace(/_\d+$/, "")))
      throw new Error(`${T}: no river rule for its prop ${p.name} (riverTerrains.ts)`);
  for (const rule of rules) {
    // A pool's water is dug, not carried (riverPool.ts); what stands beside it is a body.
    const parts = partsWithRole(base, "prop").filter(
      (p) => p.name === `${T}_${rule.node}` || p.name.replace(/_\d+$/, "") === `${T}_${rule.node}`,
    );
    if (!parts.length)
      throw new Error(`${T}: a river rule names ${rule.node}, which the tile has not got`);
    const mine: Body[] = [];
    for (const part of parts) {
      const cs = clustersOf(part.name, part.prims, rule.as !== "solids").filter(
        (c) => !(rule.rides && isWaterBody(c)),
      );
      const groups = new Map<number, Cluster[]>();
      const g = groupsOf(cs);
      cs.forEach((c, i) => {
        const k = rule.as === "whole" ? 0 : rule.as === "solids" ? i : g.get(c)!;
        groups.set(k, [...(groups.get(k) ?? []), c]);
      });
      for (const cl of groups.values()) mine.push(bodyOf(cl, rule, Gb));
    }
    mine.sort((a, b) => b.reach * b.height - a.reach * a.height || (a.id < b.id ? -1 : 1));
    out.push(...mine);
  }
  return out;
}

export function bodyOf(clusters: Cluster[], rule: PropRule, Gb: HeightField | null): Body {
  const pts: [number, number, number][] = [];
  for (const c of clusters)
    for (const t of c.tris)
      for (let k = 0; k < 3; k++) {
        const i = t.start + k * 3;
        pts.push([t.prim.pos[i], t.prim.pos[i + 1], t.prim.pos[i + 2]]);
      }
  const box = [0, 1, 2].map((a) => [
    Math.min(...pts.map((p) => p[a])),
    Math.max(...pts.map((p) => p[a])),
  ]);
  const at: Pt = [(box[0][0] + box[0][1]) / 2, (box[2][0] + box[2][1]) / 2];
  const floor = Gb ? (Gb.sample(at[0], at[1])?.y ?? box[1][0]) : box[1][0];
  const lo = box[1][0];
  const cut = lo + Math.min(0.1, (box[1][1] - lo) / 2);
  // A cluster stands on its own foot, but one body's feet are one outline: nothing may stand between them.
  const all = hull(pts.map((p) => [p[0] - at[0], p[2] - at[1]] as Pt));
  const foot = hull(pts.filter((p) => p[1] <= cut).map((p) => [p[0] - at[0], p[2] - at[1]] as Pt));
  const tall = pts
    .filter((p) => p[1] > floor + 0.12)
    .map((p) => [p[0] - at[0], p[2] - at[1], p[1] - floor] as [number, number, number]);
  // What it hides, by the outline it throws up the screen, and a few points inside it.
  const thrown = hull(tall.map((p) => [p[0], p[1] + p[2] * SHADE] as Pt));
  const sky = thrown.map(([x, zs]) => {
    const q = tall.find((p) => p[0] === x && Math.abs(p[1] + p[2] * SHADE - zs) < 1e-9)!;
    return q;
  });
  const n = sky.length;
  for (let i = 0; i < n; i++) {
    const a = sky[i],
      b = sky[(i + Math.floor(n / 2)) % n];
    sky.push([(a[0] * 2 + b[0]) / 3, (a[1] * 2 + b[1]) / 3, (a[2] * 2 + b[2]) / 3]);
  }
  return {
    id: clusters[0].id,
    rule,
    clusters,
    at,
    tris: clusters.reduce((k, c) => k + c.tris.length, 0),
    all,
    foot: foot.length >= 3 ? foot : all,
    sky,
    reach: Math.max(...all.map((p) => Math.hypot(p[0], p[1]))),
    height: box[1][1] - floor,
  };
}

function turned(p: Pt, yaw: number, scale: number): Pt {
  const a = (yaw * Math.PI) / 180,
    c = Math.cos(a) * scale,
    s = Math.sin(a) * scale;
  return [p[0] * c + p[1] * s, -p[0] * s + p[1] * c];
}

export function stand(b: Body, s: Spot): Standing {
  const put = (p: Pt): Pt => {
    const [x, z] = turned(p, s.yaw, s.scale);
    return [x + s.x, z + s.z];
  };
  return {
    id: b.id,
    all: b.all.map(put),
    foot: b.foot.map(put),
    x: s.x,
    z: s.z,
    reach: b.reach * s.scale,
    sky: b.sky.map(([x, z, h]) => [...put([x, z]), h * s.scale] as [number, number, number]),
    height: b.height * s.scale,
    rule: b.rule,
  };
}

/** How far two convex outlines run into each other: the least push that parts them, 0 or less when they are apart. */
export function overlap(a: Pt[], b: Pt[]): number {
  let least = Infinity;
  for (const poly of [a, b])
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i],
        q = poly[(i + 1) % poly.length];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < 1e-9) continue;
      const nx = (q[1] - p[1]) / l,
        nz = -(q[0] - p[0]) / l;
      let a0 = Infinity,
        a1 = -Infinity,
        b0 = Infinity,
        b1 = -Infinity;
      for (const v of a) {
        const d = v[0] * nx + v[1] * nz;
        a0 = Math.min(a0, d);
        a1 = Math.max(a1, d);
      }
      for (const v of b) {
        const d = v[0] * nx + v[1] * nz;
        b0 = Math.min(b0, d);
        b1 = Math.max(b1, d);
      }
      least = Math.min(least, a1 - b0, b1 - a0);
      if (least <= 0) return least;
    }
  return least;
}

/** Would the game camera see this in front of the number? It mounts at a fixed height, just over the ground. */
export function hidesNumber(s: Standing): boolean {
  return s.sky.some(
    ([x, z, h]) =>
      Math.hypot(x - CHIP_XZ[0], z + Math.max(0, h - 0.1) * SHADE - CHIP_XZ[1]) < DISC + 0.04,
  );
}

/** The outline a body throws on the ground, seen from the game camera. */
const outline = (s: Standing) =>
  hull([...s.foot, ...s.sky.map(([x, z, h]) => [x, z + h * SHADE] as Pt)]);

/** Would the game camera see `s` in front of a crossing? */
export function hidesCrossing(s: Standing, crossing: Standing): boolean {
  if (s.z >= crossing.z || s.height < 0.2) return false;
  return overlap(outline(s), outline(crossing)) > -0.02;
}

/** Why a standing body breaks a hard rule, or null. `water` is the clear ground its foot wants. */
export function breaks(s: Standing, site: Site, others: Standing[], water: number): string | null {
  for (const [x, z] of s.all) {
    if (hexApothem(x, z) > RIM_CLEAR) return "border";
    if (Math.hypot(x - CHIP_XZ[0], z - CHIP_XZ[1]) < CHIP_KEEP + 0.015) return "number";
    for (const m of site.mouths)
      if (x * m.n[0] + z * m.n[1] > BRIDGE_FROM && Math.abs(x * m.t[0] + z * m.t[1]) < BRIDGE_HALF)
        return "bridge";
    if (site.shore.at(x, z) < 0.03) return "water";
  }
  const c = s.foot.length;
  for (let i = 0; i < c; i++) {
    const [ax, az] = s.foot[i],
      [bx, bz] = s.foot[(i + 1) % c];
    for (const f of [0, 0.34, 0.67])
      if (site.shore.at(ax + (bx - ax) * f, az + (bz - az) * f) < water) return "water";
  }
  // Something long can cut across the number's circle with both its corners clear.
  for (let i = 0; s.rule?.wide && i < s.all.length; i++) {
    const [ax, az] = s.all[i],
      [bx, bz] = s.all[(i + 1) % s.all.length];
    const l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
    const f = Math.min(
      1,
      Math.max(0, ((CHIP_XZ[0] - ax) * (bx - ax) + (CHIP_XZ[1] - az) * (bz - az)) / l2),
    );
    if (Math.hypot(ax + (bx - ax) * f - CHIP_XZ[0], az + (bz - az) * f - CHIP_XZ[1]) < CHIP_KEEP)
      return "number";
  }
  // Something wide can stand astride the river or the number with every corner clear.
  if (site.water.at(s.x, s.z) < water) return "water";
  if (s.reach > 0.3)
    for (const m of site.mouths)
      for (const a of [2, 2.2]) if (insideDepth(s.all, m.n[0] * a, m.n[1] * a) > 0) return "bridge";
  if (insideDepth(s.all, CHIP_XZ[0], CHIP_XZ[1]) > -0.3 && s.reach > 0.7) return "number";
  if (hidesNumber(s)) return "number";
  if (s.height > TALL)
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 6 + (k * Math.PI) / 3;
      const [cx, cz] = [CORNER_R * Math.cos(a), CORNER_R * Math.sin(a)];
      const d = s.rule?.wide
        ? -insideDepth(s.all, cx, cz) + s.reach
        : Math.hypot(s.x - cx, s.z - cz);
      if (d < CORNER_CLEAR + s.reach - 0.01) return "corner";
    }
  for (const o of others) {
    if (o.open && hidesCrossing(s, o)) return "crossing";
    const d = Math.hypot(o.x - s.x, o.z - s.z);
    if (d > o.reach + s.reach + 0.02) continue;
    if (s.rule?.mass && o.rule?.mass) {
      if (d < (o.reach + s.reach) * 0.52) return "each other";
      continue;
    }
    const crowd = Math.max(s.rule?.crowd ?? 1, o.rule?.crowd ?? 1);
    if (crowd < 1) {
      if (d < (o.reach + s.reach) * crowd) return "each other";
      if (overlap(s.all, o.foot) > 0 || overlap(o.all, s.foot) > 0) return "each other";
    } else if (overlap(s.all, o.all) > -0.015) return "each other";
  }
  return null;
}

/** How much of the river, and of what must be seen, a body hides from the game camera. */
function hides(s: Standing, site: Site, others: Standing[]): number {
  let wet = 0,
    hid = 0;
  for (const [x, z, h] of s.sky) {
    if (site.water.covers(x, z + h * SHADE)) wet++;
  }
  for (const o of others) {
    if (!o.rule?.sight && !s.rule?.sight) continue;
    const [front, back] = s.z < o.z ? [s, o] : [o, s];
    if (!back.rule?.sight) continue;
    const shadow = hull(front.sky.map(([x, z, h]) => [x, z + h * SHADE] as Pt));
    const face = hull(back.sky.map(([x, z, h]) => [x, z + h * SHADE] as Pt));
    if (shadow.length < 3 || face.length < 3) continue;
    const o2 = overlap(shadow, face);
    if (o2 > 0) hid += Math.min(1, o2 / 0.35);
  }
  return (s.sky.length ? (wet / s.sky.length) * 2 : 0) + hid;
}

const spots: Pt[] = (() => {
  const out: Pt[] = [];
  for (let i = -18; i <= 18; i++)
    for (let j = -21; j <= 21; j++) {
      const x = (i + (j % 2 ? 0.5 : 0)) * GRID,
        z = j * GRID * 0.866;
      if (hexApothem(x, z) < 2.4) out.push([x, z]);
    }
  return out;
})();

/** The best spot for a body, or null if no spot on the tile will do. */
export function findSpot(
  b: Body,
  site: Site,
  others: Standing[],
  shortlist = Infinity,
): Spot | null {
  const r = b.rule;
  const scales: number[] = [];
  for (let k = r.scale[1]; k > r.scale[0] - 1e-9; k -= 0.075)
    scales.push(Math.round(k * 1000) / 1000);
  const yaws: number[] = [0];
  const step = r.turn >= 180 ? 60 : r.turn / 2;
  // (A turn of 0 is a prop that faces one way only.)
  if (step > 0) for (let a = step; a <= Math.min(r.turn, 150); a += step) yaws.push(a, -a);
  let best: Spot | null = null;
  const bestCost = () => Math.min(best?.cost ?? Infinity, shortlist);
  const ordered = (r.still ? [b.at] : [b.at, ...spots])
    .map((p) => ({ p, far: Math.hypot(p[0] - b.at[0], p[1] - b.at[1]) }))
    .sort((p, q) => p.far - q.far);
  for (const { p, far } of ordered) {
    const move = far * r.stay;
    if (move >= bestCost()) break;
    for (const k of scales) {
      const small = (r.scale[1] - k) * 2.6;
      if (move + small >= bestCost()) break;
      let fits = false;
      for (const yaw of yaws) {
        const turn = r.turn >= 180 ? 0 : Math.abs(yaw) * 0.004;
        let cost = move + small + turn;
        if (cost >= bestCost()) continue;
        const s = stand(b, { x: p[0], z: p[1], yaw, scale: k, cost: 0 });
        if (breaks(s, site, others, r.water)) continue;
        fits = true;
        let lo = Infinity,
          hi = -Infinity;
        for (const [x, z] of [...s.foot, [s.x, s.z] as Pt]) {
          const g = site.ground.sample(x, z);
          if (!g) continue;
          lo = Math.min(lo, g.y);
          hi = Math.max(hi, g.y);
        }
        if (hi - lo > r.flat) continue;
        cost += (hi - lo) * (r.mass ? 0.2 : 1.5) + hides(s, site, others) * 1.6;
        if (cost < bestCost()) best = { x: p[0], z: p[1], yaw, scale: k, cost };
      }
      // Room at this size here: smaller is only worse.
      if (fits) break;
    }
  }
  return best;
}

export function placesOf(b: Body, s: Spot, Gb: HeightField, Gn: HeightField): Place[] {
  return b.clusters.map((c) => ({
    c,
    mode: "rigid" as const,
    grounds: { Gb, Gn },
    ax: b.at[0],
    az: b.at[1],
    sx: s.x,
    sz: s.z,
    yaw: s.yaw,
    scale: s.scale,
    yOld: 0,
    yNew: 0,
  }));
}

/**
 * Seat the peaks of a range. A peak stands in the ground rather than on it: it
 * sinks until the whole of its open foot is under, so no cut edge shows on the
 * downhill side.
 */
export function seatMass(places: Place[], G: HeightField): void {
  for (const p of places) {
    const foot = p.c.box[1] + 0.12;
    let proud = -Infinity;
    for (const t of p.c.tris)
      for (let k = 0; k < 3; k++) {
        const a = t.start + k * 3,
          b = t.start + ((k + 1) % 3) * 3;
        const P = t.prim.pos;
        if (P[a + 1] > foot || P[b + 1] > foot) continue;
        // Along the edge, not only at its ends: the ground may dip between them.
        for (const f of [0, 0.25, 0.5, 0.75]) {
          const at = (o: number) => P[a + o] + (P[b + o] - P[a + o]) * f;
          const [x, z] = planPoint(p, at(0), at(2));
          const g = G.sample(x, z);
          if (g) proud = Math.max(proud, p.scale * at(1) - g.y);
        }
      }
    p.yOld = 0;
    p.yNew = -proud - 0.02;
  }
}
