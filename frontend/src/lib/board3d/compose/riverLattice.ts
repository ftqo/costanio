// The shared ground lattice, and what a river tile needs to know about one.
//
// Every shipped land tile draws its ground on the same 631 points (a
// triangular grid 3/14 apart, its outer ring pulled in to the border), so a
// river can be cut by lowering and repainting whole triangles. The lattice is
// built from its formula rather than read off a tile: a base drawn on another
// grid (the marsh) is sampled onto this one and generates like the rest.
import { BORDER_APOTHEM, HeightField, TILE_APOTHEM } from "./fields.ts";
import { partsWithRole, type TileModel } from "./model.ts";

/** Rings of lattice points round the centre; ring 14 sits on the border. */
export const RINGS = 14;
/** Edge length of a lattice triangle. */
export const CELL = 3 / RINGS;
/** Rings are this far apart, measured square to an edge. */
const ROW = (CELL * Math.sqrt(3)) / 2;

export type Pt = [number, number];

export interface Lattice {
  /** Plan position of each point, file frame (x, z). */
  pts: Pt[];
  ring: number[];
  /** The up to six neighbours of each point. */
  nbr: number[][];
  /** Triangles, counter-clockwise seen from above. */
  tris: [number, number, number][];
  /** Triangles round each point. */
  around: number[][];
}

const r5 = (v: number) => Math.round(v * 1e5) / 1e5 + 0;

export function buildLattice(): Lattice {
  const pts: Pt[] = [],
    ring: number[] = [];
  const at = new Map<string, number>();
  for (let q = -RINGS; q <= RINGS; q++) {
    for (let r = -RINGS; r <= RINGS; r++) {
      const k = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
      if (k > RINGS) continue;
      const pull = k === RINGS ? BORDER_APOTHEM / TILE_APOTHEM : 1;
      at.set(`${q},${r}`, pts.length);
      pts.push([r5(q * ROW * pull), r5((r + q / 2) * CELL * pull)]);
      ring.push(k);
    }
  }
  const nbr = pts.map(() => [] as number[]);
  const tris: Lattice["tris"] = [];
  const around = pts.map(() => [] as number[]);
  for (const [key, i] of at) {
    const [q, r] = key.split(",").map(Number);
    const n = (dq: number, dr: number) => at.get(`${q + dq},${r + dr}`);
    for (const [dq, dr] of [
      [1, 0],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [0, -1],
      [1, -1],
    ]) {
      const j = n(dq, dr);
      if (j !== undefined) nbr[i].push(j);
    }
    const e = n(1, 0),
      s = n(0, 1),
      w = n(-1, 1);
    if (e !== undefined && s !== undefined) tris.push([i, s, e]);
    if (s !== undefined && w !== undefined) tris.push([i, w, s]);
  }
  tris.forEach((t, k) => t.forEach((v) => around[v].push(k)));
  return { pts, ring, nbr, tris, around };
}

/** A base tile's ground on the lattice: a height per point, a material per triangle. */
export interface BaseGround {
  y: number[];
  mat: string[];
}

/** Read a base tile's ground onto the lattice: exact where the tile is drawn on it, sampled where not. */
export function sampleBase(L: Lattice, base: TileModel): BaseGround {
  const field = new HeightField(partsWithRole(base, "ground").flatMap((p) => p.prims));
  const y = L.pts.map(([x, z]) => {
    // A point on the sheet's own edge can miss it by a float: step inward.
    for (const k of [1, 0.9995, 0.995, 0.98]) {
      const s = field.sample(x * k, z * k);
      if (s) return r5(s.y);
    }
    throw new Error(`${base.root}: no ground at ${x.toFixed(2)}, ${z.toFixed(2)}`);
  });
  const mat = L.tris.map((t) => {
    const x = (L.pts[t[0]][0] + L.pts[t[1]][0] + L.pts[t[2]][0]) / 3,
      z = (L.pts[t[0]][1] + L.pts[t[1]][1] + L.pts[t[2]][1]) / 3;
    return (field.sample(x, z) ?? field.sample(x * 0.98, z * 0.98))!.material;
  });
  return { y, mat };
}

/** Deterministic random numbers: one stream per purpose, named, so adding a draw to one never shifts another. */
export function stream(seed: number, name: string): () => number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193) >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Slow noise over the plan in [-1, 1]: mixed tones gather into patches instead of an even speckle. */
export function clump(x: number, z: number): number {
  return (
    0.5 * Math.sin(x * 2.3 + 1.1 * Math.sin(z * 1.7)) * Math.cos(z * 2.1 - 0.6) +
    0.5 * Math.sin(x * 4.1 - z * 3.3 + 0.8)
  );
}
