import { test, expect } from "vitest";
import { planTiles, tileScale, TILE_ROTATION_Y } from "./tiles";
import { hexToWorld, hexKey } from "../coords";
import { LATTICE_APOTHEM, TILE_APOTHEM } from "../gapGeometry";
import type { BoardTile } from "@/lib/types";

const board: BoardTile[] = [
  { hex: { q: 0, r: 0 }, res: "wood", num: 8 },
  { hex: { q: 1, r: 0 }, res: "sea", num: 0 },
  { hex: { q: 0, r: 1 }, res: "lake", num: 0 },
];

test("each tile is placed at its own hex center, and open sea places nothing", () => {
  // The water is one sheet over the whole board (`seaSheet.ts`); a tile under it
  // would be a second sea at the same height.
  const out = planTiles(board);
  expect(out.map((p) => p.file)).toEqual(["tiles/wood.glb", "tiles/lake.glb"]);
  const [x, , z] = hexToWorld({ q: 0, r: 0 });
  expect(out[0].position[0]).toBeCloseTo(x, 5);
  expect(out[0].position[2]).toBeCloseTo(z, 5);
});

test("water fills its cell exactly out to where the land's sand stops", () => {
  // A land tile's sand ring runs from its rim to the lattice midline, and the
  // water reaches the same midline from the other side. Any mismatch shows on
  // every coastal edge as a blue hairline or two coplanar surfaces fighting.
  expect(TILE_APOTHEM * tileScale("sea")).toBeCloseTo(LATTICE_APOTHEM, 6);
  expect(TILE_APOTHEM * tileScale("fog")).toBeCloseTo(LATTICE_APOTHEM, 6);
  expect(tileScale("wood"), "land keeps its authored size").toBe(1);
});

test("a lake is land: authored size, and its own tile", () => {
  // A lake is land: art/hexes/lake.blend is a land slab (circumradius 3.0,
  // which `make check-hexes` lists unflagged in the `wat` column) with the
  // water inset, matching the engine (`board.Land` is true for a lake). Roads
  // and settlements are built round its shore, in the gutter that water scale
  // would cover.
  expect(tileScale("lake"), "a lake keeps its authored size").toBe(1);

  const [lakeX, , lakeZ] = hexToWorld({ q: 0, r: 1 });
  const placed = planTiles(board).find(
    (p) => Math.abs(p.position[0] - lakeX) < 1e-6 && Math.abs(p.position[2] - lakeZ) < 1e-6,
  );
  expect(placed).toBeDefined();
  expect(placed!.file).toBe("tiles/lake.glb");
  expect(placed!.scale).toBe(1);
});

test("tiles with no art and no fallback are skipped rather than crashing", () => {
  // Out of contract on purpose: a resource this client has never heard of
  // should blank one tile, not the board.
  const unknown = { hex: { q: 0, r: 0 }, res: "banana", num: 0 } as unknown as BoardTile;
  expect(planTiles([unknown])).toEqual([]);
});

test("every tile is laid down at the same half turn", () => {
  const placed = planTiles(board);
  expect(placed).toHaveLength(2);
  for (const p of placed) expect(p.rotationY).toBe(TILE_ROTATION_Y);
});

test("`land` forces land scale; otherwise the resource decides", () => {
  // The coastline's rule (`landKeys`) must be this file's too: the gutter sand
  // draws half a gutter round every hex that rule calls land, and a tile drawn
  // a whole cell wide buries that sand under its rim.
  //
  // Three overrides, three answers. A land slab over a land resource (every
  // Rivers channel) needs no `land` entry and keeps its size; the same slab
  // over water (the flooded oasis, the fog slab) is forced in and keeps its
  // size; a water hull over water (Explorers' shoal) fills its cell. Reading
  // `land` as the complete list would draw the river tiles 4.8% too wide.
  const tiles: BoardTile[] = [
    { hex: { q: 0, r: 0 }, res: "ore", num: 5 },
    { hex: { q: 1, r: 0 }, res: "sea", num: 0 },
    { hex: { q: 2, r: 0 }, res: "sea", num: 0 },
  ];
  const files = new Map([
    [hexKey({ q: 0, r: 0 }), "tiles/river_mountains_e_w_a.glb"],
    [hexKey({ q: 1, r: 0 }), "tiles/oasis.glb"],
    [hexKey({ q: 2, r: 0 }), "tiles/sea_shoal.glb"],
  ]);
  const land = new Set([hexKey({ q: 1, r: 0 })]);
  const [river, oasis, shoal] = planTiles(tiles, files, undefined, land);
  expect(river.scale, "a river tile is land by resource and needs no forcing").toBe(1);
  expect(oasis.scale, "a land slab over water is forced to land scale").toBe(1);
  expect(shoal.scale, "a water hull over water fills its cell").toBe(tileScale("sea"));
  // With no set at all the resource alone decides: the same answer for the
  // river and the shoal, and the wrong one for the oasis, which is why the
  // oasis is in `land`.
  const bare = planTiles(tiles, files);
  expect(bare.map((p) => p.scale)).toEqual([1, tileScale("sea"), tileScale("sea")]);
});
