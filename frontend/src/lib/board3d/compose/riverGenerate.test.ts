// The river generator: what it promises whatever the base tile or seed, held on
// tiles generated here rather than on the shipped files (riverArt.test.ts and
// compose.audit.test.ts measure those).
import path from "node:path";
import { beforeAll, describe, expect, test } from "vitest";
import { auditTile, baseProps, counts } from "./audit";
import { HeightField, KeepOut, hexApothem } from "./fields";
import { CHIP_KEEP, CHIP_XZ } from "./heroes";
import { modelToGlb, readModel } from "./io";
import type { Part, TileModel } from "./model";
import { parseRecipe, type Parts } from "./recipe";
import { generateRiver, seedOf } from "./riverGenerate";
import { slice } from "./riverRows";
import { buildLattice, sampleBase, stream } from "./riverLattice";
import {
  bodiesOf,
  breaks,
  findSpot,
  hidesCrossing,
  hidesNumber,
  overlap,
  stand,
  type Body,
  type Site,
  type Standing,
} from "./riverPlace";
import { MOUTH_WATER, makeRoute, mouthsOf, nearest, routes } from "./riverRoute";
import { RIVER_TERRAINS, type RiverTerrain } from "./riverTerrains";

const REPO = path.resolve(__dirname, "../../../../..");
const TILES = path.join(REPO, "frontend/public/models/tiles");
const SHAPES = "e_w_a e_w_b ne_sw nw_se ne_w e_nw e_sw w_se ne_se nw_sw".split(" ");
const SOURCES = "src_e src_ne src_nw src_w src_sw src_se".split(" ");
const FILE: Record<string, string> = {
  forest: "wood",
  mountains: "ore",
  hills: "brick",
  pasture: "sheep",
  fields: "wheat",
};

let kit: TileModel;
const bases: Record<string, TileModel> = {};
beforeAll(async () => {
  kit = await readModel(path.join(REPO, "art/rivers/kit.glb"));
  for (const [g, f] of Object.entries(FILE))
    bases[g] = await readModel(path.join(TILES, `${f}.glb`));
  // Drawn on a lattice of its own, so kept out of FILE: `sampleBase` reads it onto the shared one.
  bases.swamp = await readModel(path.join(TILES, "swamp.glb"));
});

const make = (
  ground: string,
  shape: string,
  seed = seedOf(`river_${ground}_${shape}`),
  rules?: RiverTerrain,
) =>
  generateRiver({
    base: bases[ground],
    kit,
    terrain: `River_${ground}_${shape}`,
    shape,
    seed,
    rules: rules ?? RIVER_TERRAINS[ground],
  });
const part = (m: TileModel, suffix: string): Part =>
  m.parts.find((p) => p.name.endsWith(`_${suffix}`))!;
function points(p: Part): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const q of p.prims)
    for (let i = 0; i < q.pos.length; i += 3) out.push([q.pos[i], q.pos[i + 1], q.pos[i + 2]]);
  return out;
}
const fromNumber = (x: number, z: number) => Math.hypot(x - CHIP_XZ[0], z - CHIP_XZ[1]);

const L = buildLattice();
const cell = (x: number, z: number) => `${Math.round(x * 500)},${Math.round(z * 500)}`;
const latticeCells = new Set(
  L.pts.flatMap(([x, z]) =>
    [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => cell(x + a / 500, z + b / 500))),
  ),
);
const onLattice = (x: number, z: number) => latticeCells.has(cell(x, z));

describe("the lattice", () => {
  test("is the 631 points and 1176 triangles every land tile is drawn on", () => {
    expect(L.pts).toHaveLength(631);
    expect(L.tris).toHaveLength(1176);
    for (const ground of Object.keys(FILE)) {
      const off = points(part(bases[ground], "ground")).filter(([x, , z]) => !onLattice(x, z));
      expect(off, ground).toHaveLength(0);
    }
  });
  test("reads a base's heights exactly at its own points", () => {
    const G = new HeightField(part(bases.forest, "ground").prims);
    const s = sampleBase(L, bases.forest);
    for (const i of [0, 100, 315, 500]) expect(s.y[i]).toBeCloseTo(G.sample(...L.pts[i])!.y, 3);
  });
  test("random streams are named: one never shifts another", () => {
    const a = stream(7, "paint");
    stream(7, "cut")();
    const b = stream(7, "paint");
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(stream(7, "cut")()).not.toBe(stream(7, "paint")());
  });
});

describe("routes", () => {
  const wants = { swing: 0.7, low: 0, avoid: [] };
  test("start and end on the shape's edge midpoints", () => {
    for (const shape of SHAPES) {
      const { mouths } = mouthsOf(shape);
      const [R] = routes(shape, 3, wants, () => 0.25);
      for (const m of mouths) {
        const d = Math.min(
          ...[R.line[0], R.line[R.line.length - 1]].map((p) =>
            Math.hypot(p[0] - m.at[0], p[1] - m.at[1]),
          ),
        );
        expect(d, shape).toBeLessThan(1e-6);
      }
    }
  });
  test("wander, and the two east-west tiles are not one line twice", () => {
    const [a] = routes("e_w_a", 3, { ...wants, tilt: 1 }, () => 0.25);
    const [b] = routes("e_w_b", 3, { ...wants, tilt: -1 }, () => 0.25);
    expect(a.length).toBeGreaterThan(5.2);
    expect(Math.max(...a.line.map((p) => nearest(b, ...p).d))).toBeGreaterThan(0.25);
  });
});

describe.each([
  ["forest", SHAPES],
  ["mountains", [...SHAPES, ...SOURCES]],
  ["hills", SHAPES],
  ["pasture", SHAPES],
  ["fields", SHAPES],
  ["swamp", SHAPES],
])("%s rivers", (ground, shapes) => {
  test.each(shapes)(
    "%s",
    (shape) => {
      const { model, log } = make(ground, shape);
      const { mouths, source } = mouthsOf(shape);
      const water = points(part(model, "water"));

      // The mouths: 0.60 of water at 0.193, centred on the edge, and none elsewhere.
      for (const m of mouths) {
        const across = water
          .filter(([x, , z]) => x * m.n[0] + z * m.n[1] > 2.597)
          .map(([x, , z]) => x * m.t[0] + z * m.t[1]);
        expect(Math.max(...across)).toBeCloseTo(MOUTH_WATER, 4);
        expect(Math.min(...across)).toBeCloseTo(-MOUTH_WATER, 4);
      }
      for (const [x, , z] of water)
        if (hexApothem(x, z) > 2.48)
          expect(Math.min(...mouths.map((m) => Math.hypot(x - m.at[0], z - m.at[1])))).toBeLessThan(
            MOUTH_WATER + 1e-4,
          );

      // The number.
      expect(Math.min(...water.map(([x, , z]) => fromNumber(x, z)))).toBeGreaterThanOrEqual(
        CHIP_KEEP,
      );

      // The waterline: every water corner is a lattice point, or one of a mouth's.
      const off = water.filter(([x, , z]) => hexApothem(x, z) < 2.48 && !onLattice(x, z));
      expect(off).toHaveLength(0);

      // A river level from mouth to mouth, or falling all the way from its spring.
      const top = Math.max(...water.map((p) => p[1]));
      if (source) expect(top).toBeGreaterThan(0.3);
      else expect(top).toBeCloseTo(0.193, 4);

      // Everything that must be kept was, and nothing clashes, floats, hovers or hangs over the rim.
      const { pools } = RIVER_TERRAINS[ground];
      if (pools) expect(log.pools.length).toBeGreaterThanOrEqual(pools.keep);
      for (const r of RIVER_TERRAINS[ground].props) {
        if (r.cut) {
          expect(log.rows).toBeGreaterThanOrEqual(r.keep);
          continue;
        }
        const kept = log.kept.filter((k) => new RegExp(`_${r.node}(_\\d+)*@`).test(k.id)).length;
        expect(kept, r.node).toBeGreaterThanOrEqual(r.keep);
      }
      const found = counts(auditTile(model, bases[ground], baseProps(bases[ground])));
      expect(found).toEqual({ a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0, h: 0 });
      expect(log.tris).toBeLessThanOrEqual(RIVER_TERRAINS[ground].tris);
    },
    60_000,
  );
});

describe("pools", () => {
  test("the base's pond is filled and dug again: level, lattice cut, above the river", () => {
    const { model, log } = make("pasture", "ne_w");
    const water = points(part(model, "pondwater_01"));
    const ys = water.map((p) => p[1]);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1e-6);
    expect(ys[0]).toBeGreaterThan(0.22);
    expect(water.filter(([x, , z]) => !onLattice(x, z))).toHaveLength(0);
    // Its bed is under it, and its old hollow is no pit in the new ground.
    const G = new HeightField(part(model, "ground").prims);
    const [px, pz] = log.pools[0];
    expect(G.sample(px, pz)!.y).toBeLessThan(ys[0] - 0.03);
  });
  test("the hut on stilts goes where its pool goes", () => {
    const { log } = make("swamp", "ne_w");
    const hut = log.kept.find((k) => k.id.includes("_hut@"))!;
    const near = Math.min(...log.pools.map(([x, z]) => Math.hypot(hut.at[0] - x, hut.at[1] - z)));
    expect(near).toBeLessThan(0.7);
  });
});

describe("rows", () => {
  test("a cut end is a face of its own, facing out", () => {
    // A box a unit long, open underneath, cut across the middle.
    const v = (x: number, y: number, z: number): [number, number, number] => [x, y, z];
    const quad = (a: number[], b: number[], c: number[], d: number[]) =>
      [
        [a, b, c],
        [a, c, d],
      ].map((t) => ({ m: "corn", t: t.map(([x, y, z]) => v(x, y, z)) })) as Parameters<
        typeof slice
      >[0];
    const box = [
      ...quad([0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]),
      ...quad([0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]),
      ...quad([1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]),
    ];
    const out = slice(box, (p) => 0.5 - p[0], "end");
    const cap = out.filter((t) => t.m === "end");
    expect(cap.length).toBeGreaterThanOrEqual(2);
    let area = 0;
    for (const { t } of cap) {
      for (const p of t) expect(p[0]).toBeCloseTo(0.5, 6);
      const [a, b, c] = t;
      const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
      expect(nx).toBeGreaterThanOrEqual(0);
      area += nx / 2;
    }
    expect(area).toBeCloseTo(1, 6);
    expect(Math.max(...out.flatMap(({ t }) => t.map((p) => p[0])))).toBeCloseTo(0.5, 6);
  });
  test("no row reaches the water", () => {
    const { model } = make("fields", "e_w_a");
    const water = new KeepOut().add(part(model, "water").prims).finish();
    for (const p of model.parts.filter((q) => q.name.includes("_croprows_")))
      for (const [x, , z] of points(p)) expect(water.at(x, z), p.name).toBeGreaterThan(0.1);
  });
});

describe("the forest's look", () => {
  /** The middle of the water where the river crosses a line down the tile. */
  const middle = (m: TileModel, at: number) => {
    const zs = points(part(m, "water"))
      .filter(([x]) => Math.abs(x - at) < 0.2)
      .map((p) => p[2]);
    return (Math.min(...zs) + Math.max(...zs)) / 2;
  };
  test("both east-west rivers wander, one the other way about", () => {
    const [a, b] = ["e_w_a", "e_w_b"].map((shape) => {
      const { model } = make("forest", shape);
      return middle(model, 1.1) - middle(model, -1.1);
    });
    expect(a).toBeGreaterThan(0.4);
    expect(b).toBeLessThan(-0.4);
  }, 60_000);
  test.each(SHAPES)(
    "%s: banks are one brown band, pale stone only at a mouth, bar or ford",
    (shape) => {
      const { model } = make("forest", shape);
      const pale = model.parts.filter((p) =>
        p.prims.some((q) => q.material === "Mat_River_shingle"),
      );
      // The channel's own shingle is the bed, under water.
      for (const p of pale) expect(p.name).toMatch(/_(fan|bar_\d+|ford_\d+|channel)$/);
      const channel = part(model, "channel").prims.filter(
        (q) => q.material === "Mat_River_shingle",
      );
      for (const q of channel)
        for (let i = 0; i < q.pos.length; i += 9)
          expect(Math.min(q.pos[i + 1], q.pos[i + 4], q.pos[i + 7])).toBeLessThan(0.15);
      for (const q of part(model, "margin").prims) expect(q.material).toMatch(/^Mat_Forest_trail/);
    },
  );
});

test("the same inputs write the same bytes, and another seed another river", async () => {
  const bytes = async (seed: number) =>
    Buffer.from(await modelToGlb(make("forest", "ne_se", seed).model));
  const a = await bytes(5);
  expect(a.equals(await bytes(5))).toBe(true);
  expect(a.equals(await bytes(6))).toBe(false);
}, 60_000);

test("most seeds make a river, so a recipe can shop for one", () => {
  let made = 0;
  for (let seed = 1; seed <= 6; seed++) {
    try {
      make("mountains", "e_sw", seed);
      made++;
    } catch {
      // counted below
    }
  }
  expect(made).toBeGreaterThanOrEqual(5);
}, 60_000);

describe("placing", () => {
  const body = (r = 0.2, h = 0.3, rule = {}): Body => {
    const box: [number, number][] = [
      [-r, -r],
      [r, -r],
      [r, r],
      [-r, r],
    ];
    return {
      id: "Test_box",
      rule: {
        node: "box",
        keep: 1,
        scale: [0.8, 1],
        turn: 0,
        water: 0.1,
        flat: 0.1,
        stay: 1,
        ...rule,
      },
      clusters: [],
      at: [0, 0.5],
      tris: 12,
      all: box,
      foot: box,
      sky: box.map(([x, z]) => [x, z, h]),
      reach: r * Math.SQRT2,
      height: h,
    };
  };
  const at = (b: Body, x: number, z: number): Standing =>
    stand(b, { x, z, yaw: 0, scale: 1, cost: 0 });
  /** A flat tile with a straight river west to east along z = -0.1. */
  const site = (slope = 0): Site => {
    const quad = (x0: number, z0: number, x1: number, z1: number, y: (x: number) => number) => ({
      material: "m",
      nrm: new Float32Array(18),
      pos: new Float32Array(
        [
          [x0, z0],
          [x1, z1],
          [x1, z0],
          [x0, z0],
          [x0, z1],
          [x1, z1],
        ].flatMap(([x, z]) => [x, y(x), z]),
      ),
    });
    const water = new KeepOut().add([quad(-2.6, -0.3, 2.6, 0.1, () => 0)]).finish();
    return {
      water,
      shore: water,
      ground: new HeightField([quad(-3, -3, 3, 3, (x) => 0.25 + x * slope)]),
      mouths: mouthsOf("e_w_a").mouths,
    };
  };

  test("each hard rule refuses by name", () => {
    const S = site();
    const why = (b: Body, x: number, z: number, others: Standing[] = []) =>
      breaks(at(b, x, z), S, others, 0.1);
    expect(why(body(), 0, 1)).toBeNull();
    expect(why(body(), 2.4, 1)).toBe("border");
    expect(why(body(), 0, -1)).toBe("number");
    expect(why(body(), 0, 0.2)).toBe("water");
    expect(why(body(), 0, 0.35)).toBe("water"); // clear of it, by less than the rule asks
    expect(why(body(), 2.1, 0.6)).toBe("bridge");
    expect(why(body(0.1, 0.9), 0.4, 2.1)).toBeNull();
    expect(why(body(0.1, 0.9), 0.1, 2.3)).toBe("corner");
    expect(why(body(), 0, 1, [at(body(), 0.3, 1)])).toBe("each other");
    expect(why(body(), 0, 1, [at(body(), 0.6, 1)])).toBeNull();
  });
  test("a crown may overlap its neighbour's, a trunk may not", () => {
    const tree = body(0.3, 0.9, { crowd: 0.5 });
    tree.foot = tree.foot.map(([x, z]) => [x * 0.1, z * 0.1]);
    const S = site();
    expect(breaks(at(tree, 0, 1), S, [at(tree, 0.5, 1)], 0.1)).toBeNull();
    expect(breaks(at(tree, 0, 1), S, [at(tree, 0.2, 1)], 0.1)).toBe("each other");
  });
  test("nothing tall stands in front of the number", () => {
    // Beyond the number a tall thing leans away up the screen; before it, it covers it.
    expect(hidesNumber(at(body(0.1, 1.2), 0, -3))).toBe(true);
    expect(hidesNumber(at(body(0.1, 1.2), 0, 1))).toBe(false);
  });
  test("nothing tall stands between the camera and a crossing", () => {
    const ford: Standing = { ...at(body(0.2, 0.05), 0, 1), open: true };
    const tree = body(0.15, 1.2);
    expect(hidesCrossing(at(tree, 0, 0.5), ford)).toBe(true);
    expect(breaks(at(tree, 0, 0.5), site(), [ford], 0.1)).toBe("crossing");
    expect(hidesCrossing(at(tree, 0, 1.6), ford)).toBe(false); // behind it
    expect(hidesCrossing(at(tree, 0.8, 0.5), ford)).toBe(false); // beside it
    expect(breaks(at(tree, 0, 0.5), site(), [{ ...ford, open: false }], 0.1)).toBeNull();
  });
  test("a body keeps its authored spot when it can, and moves no further than it must", () => {
    const S = site();
    expect(findSpot(body(), S, [])).toMatchObject({ x: 0, z: 0.5, scale: 1, yaw: 0 });
    const b = body();
    b.at = [0, 0];
    const s = findSpot(b, S, [])!;
    expect(breaks(stand(b, s), S, [], 0.1)).toBeNull();
    expect(Math.hypot(s.x, s.z)).toBeLessThan(0.6);
  });
  test("scale stays in its range, and a slope past `flat` is refused", () => {
    const wide = body(0.5, 0.3, { scale: [0.6, 1] });
    const s = findSpot(wide, site(), [])!;
    expect(s.scale).toBeGreaterThanOrEqual(0.6);
    expect(s.scale).toBeLessThanOrEqual(1);
    expect(findSpot(body(0.2, 0.3, { flat: 0.05 }), site(1), [])).toBeNull();
  });
  test("overlap is the push that parts two outlines", () => {
    const a = at(body(), 0, 0).all;
    expect(overlap(a, at(body(), 0.3, 0).all)).toBeCloseTo(0.1, 6);
    expect(overlap(a, at(body(), 0.5, 0).all)).toBeCloseTo(-0.1, 6);
  });
});

describe("saying no", () => {
  const rules = (over: object): RiverTerrain => ({ ...RIVER_TERRAINS.forest, ...over });
  test("a must-keep prop with no room fails the build by name", () => {
    const props = RIVER_TERRAINS.forest.props.map((p) =>
      p.node === "woodcutter" ? { ...p, water: 3 } : p,
    );
    expect(() => make("forest", "e_nw", 1, rules({ props }))).toThrow(
      /River_forest_e_nw: no river fits.*no room for Forest_woodcutter/,
    );
  });
  test("a base prop with no rule, and a rule with no prop, both say so", () => {
    const some = RIVER_TERRAINS.forest.props;
    expect(() => bodiesOf(bases.forest, some.slice(1))).toThrow(
      /no river rule for its prop Forest_woodcutter/,
    );
    expect(() => bodiesOf(bases.forest, [...some, { ...some[0], node: "barn" }])).toThrow(
      /names barn, which the tile has not got/,
    );
  });
  test("a generated river's recipe holds a seed and nothing that names a place", () => {
    const parts: Parts = {
      grounds: {
        forest: { terrain: "Forest", file: "f" },
        fields: { terrain: "Fields", file: "f" },
      },
      river: { generate: ["forest"] },
    };
    expect(parseRecipe("river_forest_e_nw", { seed: 4 }, parts).seed).toBe(4);
    expect(() => parseRecipe("river_forest_e_nw", { nudge: { a: [0, 1] } }, parts)).toThrow(
      /takes only a seed/,
    );
    expect(() => parseRecipe("river_fields_e_nw", {}, parts)).toThrow(/generates no fields/);
    expect(() => parseRecipe("trade_forest_nw", { seed: 4 }, parts)).toThrow(/only a river/);
    expect(() => parseRecipe("river_forest_e_nw", { seed: 1.5 }, parts)).toThrow(/whole number/);
  });
});

test("a sharp bend reads as one: curvature carries its sign", () => {
  const R = makeRoute([
    [-2, 0],
    [0, 0.8],
    [2, 0],
  ]);
  const mid = R.bend[Math.floor(R.bend.length / 2)];
  expect(Math.abs(mid)).toBeGreaterThan(0.2);
});
