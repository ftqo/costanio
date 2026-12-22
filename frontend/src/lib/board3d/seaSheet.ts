// The sea as one mesh: flat triangles on the board's own lattice, small beside
// the coast and larger toward the horizon, each one colour.
//
// The land is flat-shaded triangles in neighbouring tones, so the water is too. Everything about a facet that never changes (its shape, its tone, its
// resting tilt, how far the swell may lift it) is decided here, once per board,
// and baked into the vertices. The frame only pays for the swell (`ocean.ts`).
//
// One mesh rather than a tile per hex and a ring to the horizon, so there is no
// join to hide: the triangles under a harbour, between two islands and at the
// edge of the fog are neighbours in the same sheet.
//
//   lattice   the triangles subdivide the hex lattice, so a facet edge always
//             runs in one of the land's three directions, never at its own
//             angle. `SEA_FACET` is the size beside the land.
//   levels    a triangle doubles in size with distance from land, so the horizon
//             does not shimmer and the count does not grow with the sea.
//   tones     the `Mat_Sea_*` of palette.json: one deep blue, paler at the sand.
//
// Nothing here is random: every hash is of a lattice position, so a rebuild (a
// fog hex revealed) leaves the rest of the sea exactly as it was.
import * as THREE from "three";
import type { BoardTile } from "@/lib/types";
import { landKeys, solveCoastLoops } from "./coastline";
import { hexKey, LATTICE_SIZE, worldToHex } from "./coords";
import type { Palette } from "./palette";
import type { RGB } from "./seaColor";

/**
 * Water's colours, by palette.json name, palest first. The sheet draws
 * `_shallow` and `_deep`; inland water wears the rest. The one list
 * of what colour water is: river, pond and lake water in palette.json are set to
 * these same values (`seaSheet.test.ts` holds them to it), and a look only
 * tints them (`BoardLook.water.tint`).
 */
export const SEA_TONES = [
  "Mat_Sea_wash",
  "Mat_Sea_shore",
  "Mat_Sea_shallow",
  "Mat_Sea_deep",
] as const;

/**
 * The edge of the smallest facet: a sixth of a hex edge, 0.52. A land tile's
 * ground triangles are 0.43, so the water is cut from the same cloth, and a wave
 * is several facets long, which is what lets light roll across it.
 */
export const SEA_FACET = LATTICE_SIZE / 6;

/**
 * Where facets double, as distance from land. Each step is wide enough that
 * neighbours differ by at most one doubling, which `seaTriangles` needs.
 */
export const SEA_LEVELS = [9, 26, 60, 130] as const;

/** How far from land the water has faded to the open blue. */
export const SEA_SHALLOWS = 2.5;

/** How far a lattice point moves in plan, as a share of its shortest edge. */
export const SEA_JITTER = 0.16;

/** The resting unevenness, up or down, in world units. */
export const SEA_RELIEF = 0.008;

/**
 * How much of the swell and the relief reaches a point, by distance from land.
 *
 * Little at the sand, so the waterline stays the beach's smooth curve and only
 * breathes; all of it offshore; less again at the horizon, where a facet is a
 * few pixels and movement there would be flicker.
 */
export function seaLiveliness(d: number): number {
  const near = 0.25 + 0.75 * smoothstep(0.8, 5, d);
  return near * (1 - 0.8 * smoothstep(30, 110, d));
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** A hash of a lattice position and a salt, 0..1. */
function hash(i: number, j: number, salt: number): number {
  let h = (Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(salt, 0x9e3779b1)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * How far a point is from land, negative on it. Measured to the lattice line,
 * which the beach is a fixed offset of.
 */
export function coastDistance(
  tiles: BoardTile[],
  land?: ReadonlySet<string>,
): (x: number, z: number) => number {
  const edges = solveCoastLoops(tiles, land).flat();
  const solid = landKeys(tiles, land);
  return (x, z) => {
    let best = Infinity;
    for (const { a, b } of edges) {
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz);
      const c = Math.min(1, Math.max(0, t));
      best = Math.min(best, (x - a[0] - c * dx) ** 2 + (z - a[1] - c * dz) ** 2);
    }
    const d = Math.sqrt(best);
    return solid.has(hexKey(worldToHex(x, z))) ? -d : d;
  };
}

/** A lattice point, in steps of `SEA_FACET` along two of the lattice's axes. */
type Point = readonly [number, number];
type Triangle = readonly [Point, Point, Point];

const SIN60 = Math.sqrt(3) / 2;

/**
 * Lattice steps to world XZ. The axes are the directions of a hex's corners
 * from its centre, so hex centres and corners are all lattice points.
 */
export function seaPoint([i, j]: Point): [number, number] {
  return [SEA_FACET * SIN60 * j, SEA_FACET * (i + j / 2)];
}

const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const key = (p: Point): string => `${p[0]},${p[1]}`;

/**
 * The sheet's triangles, out to `radius` from the lattice origin.
 *
 * Coarse triangles are split in four until they are as small as their distance
 * from land asks (`SEA_LEVELS`). A triangle beside a finer one is then cut to
 * the finer one's midpoints, so no vertex ever rests on the middle of a
 * neighbour's edge: a sheet that moves would open a crack there.
 */
export function seaTriangles(
  distance: (x: number, z: number) => number,
  radius: number,
): Triangle[] {
  const top = SEA_LEVELS.length;
  const leaves: Triangle[] = [];
  const used = new Set<string>();
  const visit = (t: Triangle, level: number) => {
    const [x, z] = centroid(t);
    const size = SEA_FACET * 2 ** level;
    if (Math.hypot(x, z) > radius + size) return;
    const d = distance(x, z);
    // Wholly under the island, past the beach's lip: nobody can see it.
    if (d < -size) return;
    if (level > 0 && d - size * 0.6 < SEA_LEVELS[level - 1]) {
      const [a, b, c] = t;
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      visit([a, ab, ca], level - 1);
      visit([ab, b, bc], level - 1);
      visit([ca, bc, c], level - 1);
      visit([ab, bc, ca], level - 1);
      return;
    }
    leaves.push(t);
    for (const p of t) used.add(key(p));
  };

  const step = 2 ** top;
  const span = Math.ceil(radius / (SEA_FACET * step * SIN60)) + 1;
  for (let j = -span; j < span; j++) {
    for (let i = -2 * span; i < 2 * span; i++) {
      const at = (di: number, dj: number): Point => [(i + di) * step, (j + dj) * step];
      visit([at(0, 0), at(1, 0), at(0, 1)], top);
      visit([at(1, 0), at(1, 1), at(0, 1)], top);
    }
  }

  const out: Triangle[] = [];
  for (const t of leaves) {
    // Turned so the split edges come first, which leaves three cases.
    const split = [0, 1, 2].map((n) => used.has(key(mid(t[n], t[(n + 1) % 3]))));
    const count = split.filter(Boolean).length;
    const from =
      count === 1 ? split.indexOf(true) : count === 2 ? (split.indexOf(false) + 1) % 3 : 0;
    const [a, b, c] = [t[from], t[(from + 1) % 3], t[(from + 2) % 3]];
    const ab = mid(a, b);
    const bc = mid(b, c);
    const ca = mid(c, a);
    if (count === 0) out.push(t);
    else if (count === 1) out.push([a, ab, c], [ab, b, c]);
    else if (count === 2) out.push([ab, b, bc], [a, ab, bc], [a, bc, c]);
    else out.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
  }
  return out;
}

function centroid(t: Triangle): [number, number] {
  return seaPoint([(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3]);
}

/**
 * The water's colour at a distance from land, in linear light. Open water is one
 * blue; only the wave under a facet varies it (`ocean.ts`). Beside the sand it
 * fades paler, smoothly across the facets: stepped by whole triangles, the edge
 * of each step is a saw.
 */
export function seaColorAt(tones: readonly RGB[], d: number): RGB {
  const [, , shallow, deep] = tones;
  const pale = 0.6 * (1 - smoothstep(1, SEA_SHALLOWS, d));
  return [0, 1, 2].map((i) => deep[i] + (shallow[i] - deep[i]) * pale) as RGB;
}

/** The palette's sea colours, in `SEA_TONES` order. */
export function seaTones(palette: Palette): RGB[] {
  return SEA_TONES.map((name) => {
    const entry = palette[name];
    if (!entry) throw new Error(`palette.json has no ${name}`);
    return entry.color;
  });
}

/**
 * The sheet, ready to draw.
 *
 *   position  the facet at rest, `level` plus its share of `SEA_RELIEF`.
 *   color     the water's colour at this corner (`seaColorAt`).
 *   aFacet    the facet's centre, which is where the swell lights it.
 *   aSwell    how much of the swell reaches this corner (`seaLiveliness`).
 *
 * Unindexed, so a facet owns its corners and nothing blends across an edge.
 */
export function seaSheetGeometry(
  distance: (x: number, z: number) => number,
  radius: number,
  level: number,
  tones: readonly RGB[],
): THREE.BufferGeometry {
  const triangles = seaTriangles(distance, radius);

  // Each lattice point once, moved by an amount its shortest edge allows.
  const reach = new Map<string, number>();
  for (const t of triangles) {
    for (let n = 0; n < 3; n++) {
      const [ax, az] = seaPoint(t[n]);
      const [bx, bz] = seaPoint(t[(n + 1) % 3]);
      const len = Math.hypot(bx - ax, bz - az);
      for (const p of [t[n], t[(n + 1) % 3]]) {
        reach.set(key(p), Math.min(reach.get(key(p)) ?? Infinity, len));
      }
    }
  }
  const corners = new Map<string, [number, number, number, number]>();
  const corner = (p: Point) => {
    const k = key(p);
    const hit = corners.get(k);
    if (hit) return hit;
    const [x, z] = seaPoint(p);
    const move = SEA_JITTER * reach.get(k)!;
    const turn = hash(p[0], p[1], 1) * 2 * Math.PI;
    const live = seaLiveliness(Math.max(0, distance(x, z)));
    const made: [number, number, number, number] = [
      x + Math.cos(turn) * move,
      level + (hash(p[0], p[1], 2) - 0.5) * 2 * SEA_RELIEF * live,
      z + Math.sin(turn) * move,
      live,
    ];
    corners.set(k, made);
    return made;
  };

  const position = new Float32Array(triangles.length * 9);
  const color = new Float32Array(triangles.length * 9);
  const swell = new Float32Array(triangles.length * 3);
  const facet = new Float32Array(triangles.length * 6);
  triangles.forEach((t, f) => {
    const [x, z] = centroid(t);
    for (let n = 0; n < 3; n++) {
      const c = corner(t[n]);
      position.set([c[0], c[1], c[2]], f * 9 + n * 3);
      color.set(seaColorAt(tones, distance(...seaPoint(t[n]))), f * 9 + n * 3);
      swell[f * 3 + n] = c[3];
      facet.set([x, z], f * 6 + n * 2);
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geo.setAttribute("aSwell", new THREE.BufferAttribute(swell, 1));
  geo.setAttribute("aFacet", new THREE.BufferAttribute(facet, 2));
  return geo;
}
