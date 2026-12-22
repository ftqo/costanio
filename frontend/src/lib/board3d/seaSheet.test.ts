// The sea sheet: that it has no holes, meets the beach, and is the one place
// water gets its colour.
import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  SEA_SHALLOWS,
  SEA_FACET,
  SEA_LEVELS,
  SEA_RELIEF,
  coastDistance,
  seaColorAt,
  seaLiveliness,
  seaPoint,
  seaSheetGeometry,
  seaTones,
  seaTriangles,
} from "./seaSheet";
import { OCEAN_MEAN_Y } from "./ocean";
import { BEACH_REACH, beachProfileU } from "./beachGeometry";
import { LATTICE_SIZE, hexToWorld } from "./coords";
import { boardExtent, oceanRadiusAnyAspect } from "./scene";
import type { Palette } from "./palette";
import type { BoardTile } from "@/lib/types";
import board from "../../../dev/board-shots.board.json";

const SHOT = (board as unknown as { tiles: BoardTile[] }).tiles;
const PALETTE = JSON.parse(
  readFileSync(resolve(process.cwd(), "public/models/palette.json"), "utf8"),
) as Palette;

const land = (q: number, r: number): BoardTile => ({ hex: { q, r }, res: "wood", num: 8 });

/** One island, two islands a strait apart, and the largest themed map. */
const HUGE: BoardTile[] = [];
for (let q = -13; q <= 13; q++) {
  for (let r = -13; r <= 13; r++) if (Math.abs(q + r) <= 13) HUGE.push(land(q, r));
}
const BOARDS: Record<string, BoardTile[]> = {
  shot: SHOT,
  islands: [land(-3, 0), land(-2, 0), { hex: { q: 0, r: 0 }, res: "sea", num: 0 }, land(2, 0)],
  huge: HUGE,
};
const reachOf = (tiles: BoardTile[]) => oceanRadiusAnyAspect(boardExtent(tiles));

test("the sheet has no crack anywhere, whatever the board", () => {
  // Every edge is shared by exactly two triangles, except on the outer rim and
  // the hidden one under the island. An edge used once elsewhere is a vertex
  // resting on a neighbour's edge, which opens as the water moves.
  for (const [name, tiles] of Object.entries(BOARDS)) {
    const distance = coastDistance(tiles);
    const radius = reachOf(tiles);
    const edges = new Map<string, { n: number; at: [number, number] }>();
    for (const t of seaTriangles(distance, radius)) {
      for (let i = 0; i < 3; i++) {
        const [a, b] = [t[i], t[(i + 1) % 3]];
        const k = [a, b]
          .map((p) => p.join())
          .sort()
          .join(" ");
        const hit = edges.get(k);
        if (hit) hit.n++;
        else edges.set(k, { n: 1, at: seaPoint([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]) });
      }
    }
    for (const { n, at } of edges.values()) {
      expect(n, `${name} overlap at ${at}`).toBeLessThanOrEqual(2);
      if (n === 2) continue;
      const rim = Math.hypot(...at) >= radius;
      expect(rim || distance(...at) < 0, `${name} crack at ${at}`).toBe(true);
    }
  }
});

test("facets are small at the land and grow toward the horizon", () => {
  const distance = coastDistance(SHOT);
  const triangles = seaTriangles(distance, reachOf(SHOT));
  const largest = (from: number, to: number) => {
    let best = 0;
    for (const t of triangles) {
      const p = t.map(seaPoint);
      const d = distance((p[0][0] + p[1][0] + p[2][0]) / 3, (p[0][1] + p[1][1] + p[2][1]) / 3);
      if (d < from || d > to) continue;
      for (let i = 0; i < 3; i++) {
        const [a, b] = [p[i], p[(i + 1) % 3]];
        best = Math.max(best, Math.hypot(a[0] - b[0], a[1] - b[1]));
      }
    }
    return best;
  };
  // The size the land's facets are judged against, all round the coast.
  expect(largest(0, 3)).toBeCloseTo(SEA_FACET, 6);
  expect(SEA_FACET).toBeCloseTo(LATTICE_SIZE / 6, 12);
  // Past the third doubling, eight times that.
  expect(largest(SEA_LEVELS[2], Infinity)).toBeGreaterThan(8 * SEA_FACET - 1e-6);
});

test("the sheet stays cheap on every board", () => {
  // It is redrawn 30 times a second. The tiled sea it replaced was 93,000
  // triangles on the shot board.
  const count = (tiles: BoardTile[]) => seaTriangles(coastDistance(tiles), reachOf(tiles)).length;
  expect(count(SHOT)).toBeLessThan(45_000);
  expect(count(HUGE)).toBeLessThan(130_000);
});

test("the water runs under the sand everywhere, and stops where no one can see", () => {
  // Covered: every point from the waterline out. Checked by area lookup against
  // the triangles' own lattice, on a ring at the waterline round each island.
  const distance = coastDistance(SHOT);
  const waterline = beachProfileU(OCEAN_MEAN_Y) * BEACH_REACH;
  const triangles = seaTriangles(distance, reachOf(SHOT)).map((t) => t.map(seaPoint));
  const near = triangles.filter(([a]) => Math.hypot(...a) < 40);
  const side = (p: number[], a: number[], b: number[]) =>
    (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  let checked = 0;
  for (let x = -22; x <= 22; x += 0.83) {
    for (let z = -22; z <= 22; z += 0.79) {
      const d = distance(x, z);
      if (d < waterline * 0.5 || d > 4) continue;
      checked++;
      const hit = near.some(([a, b, c]) => {
        const s = [side([x, z], a, b), side([x, z], b, c), side([x, z], c, a)];
        return s.every((v) => v <= 1e-9) || s.every((v) => v >= -1e-9);
      });
      expect(hit, `no water at ${x},${z}`).toBe(true);
    }
  }
  expect(checked).toBeGreaterThan(200);
});

test("coast distance is zero on the lattice line and negative on land", () => {
  const distance = coastDistance([land(0, 0)]);
  const [x, , z] = hexToWorld({ q: 0, r: 0 });
  expect(distance(x, z)).toBeCloseTo((-LATTICE_SIZE * Math.sqrt(3)) / 2, 6);
  expect(distance(x + LATTICE_SIZE * Math.sqrt(3), z)).toBeCloseTo(
    (LATTICE_SIZE * Math.sqrt(3)) / 2,
    6,
  );
});

test("every facet is lit as one, faces up and keeps within the relief", () => {
  const geo = seaSheetGeometry(coastDistance(SHOT), 40, OCEAN_MEAN_Y, seaTones(PALETTE));
  const p = geo.getAttribute("position");
  const swell = geo.getAttribute("aSwell");
  const facet = geo.getAttribute("aFacet");
  for (let f = 0; f < p.count; f += 3) {
    expect(facet.getX(f + 1)).toBe(facet.getX(f));
    expect(facet.getX(f + 2)).toBe(facet.getX(f));
    const cross =
      (p.getZ(f + 1) - p.getZ(f)) * (p.getX(f + 2) - p.getX(f)) -
      (p.getX(f + 1) - p.getX(f)) * (p.getZ(f + 2) - p.getZ(f));
    expect(cross, "a facet folded or wound face down").toBeGreaterThan(0);
  }
  for (let i = 0; i < p.count; i++) {
    expect(Math.abs(p.getY(i) - OCEAN_MEAN_Y)).toBeLessThanOrEqual(SEA_RELIEF + 1e-6);
    expect(swell.getX(i)).toBeGreaterThan(0);
    expect(swell.getX(i)).toBeLessThanOrEqual(1);
  }
});

test("a rebuild draws the same sea", () => {
  // A fog reveal rebuilds the board; water that reshuffled would flash.
  const make = () =>
    seaSheetGeometry(coastDistance(SHOT), 40, OCEAN_MEAN_Y, seaTones(PALETTE)).getAttribute("color")
      .array;
  expect(make()).toEqual(make());
});

test("water pales evenly toward the sand and is one blue past it", () => {
  const tones = seaTones(PALETTE);
  const light = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  for (let i = 1; i < tones.length; i++) expect(light(tones[i])).toBeLessThan(light(tones[i - 1]));
  let last = Infinity;
  for (let d = 1.05; d < SEA_SHALLOWS; d += 0.1) {
    const at = light(seaColorAt(tones, d));
    expect(at).toBeLessThan(last);
    // No step big enough to draw a line round the island.
    if (last < Infinity) expect(last - at).toBeLessThan(0.02);
    last = at;
  }
  // Past the shallows there is one blue. More shades there compete with the board.
  for (const d of [SEA_SHALLOWS, 8, 90]) expect(seaColorAt(tones, d)).toEqual([...tones[3]]);
});

test("the sea is calm at the sand and at the horizon", () => {
  expect(seaLiveliness(0.9)).toBeLessThan(0.3);
  expect(seaLiveliness(12)).toBeGreaterThan(0.95);
  expect(seaLiveliness(150)).toBeLessThan(0.25);
});

test("river, pond and lake water are the sea's own tones", () => {
  // One palette for all the game's water. Change a sea tone in palette.json and
  // these must follow, or the river stops matching the sea it runs into.
  const INLAND = {
    Mat_River_water: "Mat_Sea_shore",
    Mat_River_water_dk: "Mat_Sea_shallow",
    Mat_Lake_water: "Mat_Sea_shallow",
    Mat_Lake_shoal: "Mat_Sea_shore",
    Mat_Pasture_water: "Mat_Sea_wash",
    Mat_Pasture_water_dk: "Mat_Sea_shore",
    Mat_Oasis_water: "Mat_Sea_shore",
  };
  for (const [name, tone] of Object.entries(INLAND)) {
    expect(PALETTE[name]?.color, `${name} is ${tone}`).toEqual(PALETTE[tone].color);
  }
});
