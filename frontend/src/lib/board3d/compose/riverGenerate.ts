// Generate a river tile from its terrain's base tile, a channel shape and a
// seed. Nothing else goes in: no template, no saved positions.
//
//   route    a few hundred seeded centrelines, scored (riverRoute.ts)
//   cut      the best few lowered into the ground lattice (riverCut.ts)
//   place    the terrain's must-keep props, by rule (riverPlace.ts); the route
//            that seats them best is the tile
//   dress    rocks, reeds, a ford or a trunk, a spring (riverKit.ts), then the
//            rest of the base's props until the triangles are spent
//
// The terrain's own entry in riverTerrains.ts says what all of that is made of.
import { HeightField, type Cluster } from "./fields.ts";
import { clonePart, partsWithRole, terrainOf, type Part, type TileModel } from "./model.ts";
import { emitPlaces, placedPoints, seatGroup, type Place } from "./place.ts";
import { cutRiver, openSlab, paintRiver, type Cut } from "./riverCut.ts";
import { RiverKit, riverDressing, riverFixtures, type Detail } from "./riverKit.ts";
import { buildLattice, sampleBase } from "./riverLattice.ts";
import {
  bodiesOf,
  findSpot,
  placesOf,
  seatMass,
  stand,
  type Body,
  type Spot,
  type Standing,
} from "./riverPlace.ts";
import {
  digPools,
  healPools,
  placeRiders,
  poolSheets,
  poolSpots,
  poolsOf,
  riverPads,
  riderSpot,
  type Pool,
  type PoolSpot,
} from "./riverPool.ts";
import { rowParts, trimRow, type RowPiece } from "./riverRows.ts";
import { mouthsOf, routes, type Mouth, type Route } from "./riverRoute.ts";
import type { PoolRule, RiverTerrain } from "./riverTerrains.ts";
import { countNodes, finish, propParts } from "./trade.ts";

/** No river tile goes over this (`riverArt.test.ts` holds the shipped files to it). */
export const RIVER_TRI_BUDGET = 4600;

export interface GenerateInput {
  base: TileModel;
  /** art/rivers/kit.glb: the details, and the river's own materials. */
  kit: TileModel;
  /** The tile's name, `River_Forest_E_SW`. */
  terrain: string;
  shape: string;
  seed: number;
  rules: RiverTerrain;
}

export interface GenerateLog {
  tris: number;
  route: { score: number; length: number; tried: number };
  kept: { id: string; at: [number, number]; scale: number; moved: number }[];
  /** Where each pool was dug, and how many pieces of row were laid. */
  pools: [number, number][];
  rows: number;
  dropped: string[];
  details: string[];
}

const LATTICE = buildLattice();
/** Routes cut and dressed before one is chosen. */
const ROUTES = 7;

/** FNV-1a, so a tile's default seed is its name. */
export function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

interface Attempt {
  cut: Cut;
  sheets: Part[];
  ground: HeightField;
  fixtures: Detail[];
  foam: Part[];
  placed: { body: Body; spot: Spot }[];
  pools: PoolSpot[];
  standing: Standing[];
  cost: number;
  score: number;
}

export function generateRiver(input: GenerateInput): { model: TileModel; log: GenerateLog } {
  const { base, terrain, shape, rules: T } = input;
  const baseT = terrainOf(base);
  const { mouths, source } = mouthsOf(shape);
  const drawn = sampleBase(LATTICE, base);
  const Gb = new HeightField(partsWithRole(base, "ground").flatMap((p) => p.prims));
  const kit = new RiverKit(input.kit);
  const every = bodiesOf(base, T.props, T.pools?.node);
  const bodies = every.filter((b) => !b.rule.rides && !b.rule.cut);
  const rows = every.filter((b) => b.rule.cut);
  const pools = T.pools
    ? poolsOf(
        base,
        T.pools,
        every.filter((b) => b.rule.rides),
      )
    : [];
  const ground = T.pools ? healPools(LATTICE, drawn, pools, T.pools) : drawn;
  const count = new Map<string, number>();
  const must: Body[] = [],
    filler: Body[] = [];
  for (const b of bodies) {
    const n = (count.get(b.rule.node) ?? 0) + 1;
    count.set(b.rule.node, n);
    (n <= b.rule.keep ? must : filler).push(b);
  }

  const lines = routes(
    shape,
    input.seed,
    {
      swing: T.water.swing,
      wander: T.water.wander,
      low: T.water.low,
      source,
      tilt: shape.endsWith("_a") ? 1 : shape.endsWith("_b") ? -1 : 0,
      avoid: must
        .filter((b) => b.reach > 0.4)
        .map((b) => ({ x: b.at[0], z: b.at[1], r: b.reach, w: b.rule.stay })),
    },
    ([x, z]) => Gb.sample(x, z)?.y ?? 0.25,
    ROUTES,
  );
  let best = null as Attempt | null;
  const failures: string[] = [];
  // One route with one choice of where its first pool lies.
  const attempt = (line: Route, dry: Cut, dug: PoolSpot[], before: number) => {
    let cut: Cut, sheets: Part[], field: HeightField, details: Detail[], foam: Part[];
    try {
      cut = T.pools && dug.length ? digPools(dry, dug, T.pools, input.seed) : dry;
      sheets = paintRiver(cut, ground, terrain, T, input.seed);
      field = new HeightField(
        sheets.filter((p) => !/_(water|fall)$/.test(p.name)).flatMap((p) => p.prims),
      );
      ({ details, foam } = riverFixtures(
        cut,
        field,
        kit,
        T,
        terrain,
        source,
        input.seed,
        dug.flatMap((s) => standingOf(s)),
      ));
    } catch (e) {
      failures.push((e as Error).message);
      return;
    }
    const standing = [...dug.flatMap((s) => standingOf(s)), ...details.map((d) => d.stand)];
    const site = { water: cut.water, shore: cut.shore, ground: field, mouths };
    const placed: Attempt["placed"] = [];
    let cost = before;
    let lost: string | null = null;
    for (const body of must) {
      const spot = findSpot(body, site, standing);
      if (!spot) {
        lost = body.id;
        break;
      }
      placed.push({ body, spot });
      standing.push(stand(body, spot));
      cost += spot.cost;
    }
    if (lost) {
      failures.push(`no room for ${lost}`);
      return;
    }
    if (!best || cost < best.cost)
      best = {
        cut,
        sheets,
        ground: field,
        fixtures: details,
        foam,
        placed,
        pools: dug,
        standing,
        cost,
        score: line.score,
      };
  };
  for (const line of lines) {
    if (best && line.score >= best.cost) break;
    let dry: Cut;
    try {
      dry = cutRiver(LATTICE, ground, line, mouths, source, T, input.seed);
    } catch (e) {
      failures.push((e as Error).message);
      continue;
    }
    if (!T.pools) {
      attempt(line, dry, [], line.score);
      continue;
    }
    for (const dug of poolSets(dry, pools, T.pools, mouths, T, terrain, input.seed)) {
      if (dug.length < T.pools.keep) {
        failures.push(`no room for ${T.pools.node}`);
        continue;
      }
      const cost =
        line.score + dug.reduce((n, s) => n + s.cost, 0) + (T.pools.most - dug.length) * 0.8;
      if (best && cost >= best.cost) continue;
      attempt(line, dry, dug, cost);
    }
  }
  if (!best)
    throw new Error(
      `${terrain}: no river fits (seed ${input.seed}). ${[...new Set(failures)].join("; ")}. ` +
        `Try another seed in its recipe, or relax the prop's rule in riverTerrains.ts.`,
    );

  const { cut, standing } = best;
  const site = { water: cut.water, shore: cut.shore, ground: best.ground, mouths };
  // What rides on a pool, then the rows, which stop at everything already here.
  const riders = placeRiders(cut, best.pools, site, standing);
  const crops: { node: string; pieces: RowPiece[] }[] = T.props
    .filter((r) => r.cut)
    .map((r) => {
      const before = [...standing];
      const pieces = rows
        .filter((b) => b.rule === r)
        .flatMap((b) => trimRow(b, r, site, before, Gb));
      if (pieces.length < r.keep)
        throw new Error(
          `${terrain}: only ${pieces.length} of ${r.node} left, it keeps ${r.keep} (seed ${input.seed})`,
        );
      standing.push(...pieces.map((p) => p.standing));
      return { node: r.node, pieces };
    });
  const rocks = best.fixtures.filter((d) => /_bankrock_/.test(d.part.name)).length;
  const dressing = riverDressing(cut, best.ground, kit, T, terrain, standing, rocks, input.seed);
  standing.push(...dressing.map((d) => d.stand));
  const fixed: Part[] = [
    openSlab(partsWithRole(base, "slab"), mouths, `Hex_${terrain}`),
    ...partsWithRole(base, "rim").map((p) => clonePart(p, `${terrain}_rim`)),
    ...mergeFalls([...best.sheets, ...best.foam]),
    ...(T.pools ? poolSheets(cut, best.pools, T.pools, terrain, input.seed) : []),
    ...best.fixtures.map((d) => d.part),
    ...dressing.map((d) => d.part),
    ...crops.flatMap((c) => rowParts(terrain, c.node, c.pieces)),
  ];
  let tris = fixed.reduce((n, p) => n + p.prims.reduce((m, q) => m + q.pos.length / 9, 0), 0);
  tris += best.placed.reduce((n, p) => n + p.body.tris, 0);
  tris += riders.bodies.reduce((n, r) => n + r.body.tris, 0);

  // Filler, one kind after another in turn, so a tile runs short of a little of everything.
  const dropped: string[] = [];
  const queues = T.props
    .filter((r) => !r.rides && !r.cut)
    .map((r) => ({ r, left: filler.filter((b) => b.rule === r) }));
  while (queues.some((q) => q.left.length))
    for (const { r, left } of queues)
      for (const body of left.splice(0, r.share ?? 1)) {
        const spot = tris + body.tris <= T.tris ? findSpot(body, site, standing, 1.6) : null;
        if (!spot) {
          dropped.push(body.id);
          continue;
        }
        best.placed.push({ body, spot });
        standing.push(stand(body, spot));
        tris += body.tris;
      }

  const byNode = new Map<string, Place[]>();
  const pads = T.details.pads
    ? riverPads(
        cut,
        every.filter((b) => b.rule.rides === "float" && b.height < 0.1 && b.reach < 0.2),
        T.details.pads,
        standing,
        input.seed,
      )
    : [];
  for (const p of [...riders.places, ...pads])
    byNode.set(p.c.node, [...(byNode.get(p.c.node) ?? []), p]);
  for (const { body, spot } of best.placed) {
    const places = placesOf(body, spot, Gb, best.ground);
    if (body.rule.mass) seatMass(places, best.ground);
    else seatGroup(places, best.ground, Gb);
    // What stood in a pool on the base stood over its bed: here it is set down on dry ground.
    if (T.pools) settle(places, best.ground);
    for (const p of places) byNode.set(p.c.node, [...(byNode.get(p.c.node) ?? []), p]);
  }
  // A range of peaks is one mesh, as it is on the base tile.
  const range: Part[] = T.props
    .filter((r) => r.mass)
    .map((r) => {
      const places = byNode.get(`${baseT}_${r.node}`) ?? [];
      byNode.delete(`${baseT}_${r.node}`);
      return { name: `${terrain}_${r.node}`, prims: emitPlaces(places) };
    });
  const all: Cluster[] = every.flatMap((b) => b.clusters);
  const parts = [
    ...fixed,
    ...range,
    ...propParts(terrain, baseT, byNode, new Set(fixed.map((p) => p.name)), countNodes(all)),
  ];
  const log: GenerateLog = {
    tris: 0,
    route: {
      score: Math.round(best.score * 100) / 100,
      length: Math.round(cut.route.length * 100) / 100,
      tried: lines.length,
    },
    kept: [
      ...best.placed,
      ...riders.bodies.map(({ body, x, z }) => ({ body, spot: { x, z, scale: 1 } })),
    ].map(({ body, spot }) => ({
      id: body.id,
      at: [Math.round(spot.x * 100) / 100, Math.round(spot.z * 100) / 100],
      scale: spot.scale,
      moved: Math.round(Math.hypot(spot.x - body.at[0], spot.z - body.at[1]) * 100) / 100,
    })),
    pools: best.pools.map((s) => [Math.round(s.x * 100) / 100, Math.round(s.z * 100) / 100]),
    rows: crops.reduce((n, c) => n + c.pieces.length, 0),
    dropped,
    details: [...best.fixtures, ...dressing].map((d) => d.part.name.slice(terrain.length + 1)),
  };
  return finish(terrain, parts, [base, input.kit], base, log, RIVER_TRI_BUDGET);
}

/** What a pool keeps others off: its water, and the hut that stands over it. */
function standingOf(s: PoolSpot): Standing[] {
  return [
    s.standing,
    ...s.pool.riders.filter((b) => b.rule.rides === "over").map((b) => stand(b, riderSpot(s, b))),
  ];
}

/**
 * A few ways to lay out the pools on one route. The pool with something
 * standing over it goes first, in each of its best places; the rest take the
 * best that is left.
 */
function poolSets(
  C: Cut,
  pools: Pool[],
  rule: PoolRule,
  mouths: Mouth[],
  T: RiverTerrain,
  terrain: string,
  seed: number,
): PoolSpot[][] {
  const field = new HeightField(
    paintRiver(C, { y: C.y, mat: C.L.tris.map(() => T.bank.dry[0][0]) }, terrain, T, seed)
      .filter((p) => !/_(water|fall)$/.test(p.name))
      .flatMap((p) => p.prims),
  );
  const site = { water: C.water, shore: C.shore, ground: field, mouths };
  const order = [...pools].sort((a, b) => over(b) - over(a) || b.reach - a.reach);
  const [first, ...rest] = order;
  return poolSpots(C, first, rule, site, [], 5).map((s) => {
    const set = [s];
    for (const p of rest) {
      if (set.length >= rule.most) break;
      const next = poolSpots(
        C,
        p,
        rule,
        site,
        set.flatMap((q) => standingOf(q)),
        1,
      )[0];
      if (next) set.push(next);
    }
    return set;
  });
}
const over = (p: Pool) => p.riders.filter((b) => b.rule.rides === "over").length;

/** Lower a body until something of it touches. */
function settle(places: Place[], G: HeightField): void {
  let gap = Infinity;
  for (const p of places)
    for (const [x, y, z] of placedPoints(p)) {
      const g = G.sample(x, z);
      if (g) gap = Math.min(gap, y - g.y);
    }
  if (gap > 0 && Number.isFinite(gap)) for (const p of places) p.yNew -= gap + 0.004;
}

/** Foam from the falls and from the rapids is one part. */
function mergeFalls(parts: Part[]): Part[] {
  const falls = parts.filter((p) => p.name.endsWith("_fall"));
  if (falls.length < 2) return parts;
  return [
    ...parts.filter((p) => !falls.includes(p)),
    { name: falls[0].name, prims: falls.flatMap((p) => p.prims) },
  ];
}
