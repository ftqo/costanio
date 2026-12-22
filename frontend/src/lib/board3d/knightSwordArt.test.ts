// The sword has to end up in the hand, and that is a measurement.
//
// The six sword objects are authored at their grips as children of the
// knight, so the offset that puts one in a hand is a node translation in
// `knights.glb`, not a renderer constant. Everything below measures that file;
// a sword that misses the hand reads as a knight beside a floating blade.
//
// Read straight out of the GLB rather than through the loader, like
// pieceFacing.test.ts, because the loader needs WebGL. Node transforms are
// applied because the export writes placement as a node transform rather
// than baking it in, so accessor bounds alone would miss a moved node.
import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { KNIGHT_PREFIX, KNIGHT_SWORD_PREFIX, SWORD_STATE } from "./layers/knights";
import { planChips } from "./layers/chips";
import { vertexToWorld, type Vec3 } from "./coords";
import { CHIP_DISC_RADIUS, CHIP_HALF_THICKNESS } from "./flip";
import { BULGE_SCALE, bulgeScale } from "./ghost";
import { instanceGeometry, poseInstanceAt, type InstancePose } from "./instancing";
import { HOP_TOTAL_MS, hopPose } from "./knightMotion";
import {
  boardExtent,
  boardFitPoints,
  CAMERA_TILT_DEG,
  fitDistance,
  frameTarget,
  makeCamera,
  orbitDir,
} from "./scene";
import type { BoardTile } from "@/lib/types";
import {
  KNIGHT_ART_HEIGHT,
  KNIGHT_GRIP,
  KNIGHT_GROW_MS,
  knightGrowPose,
  SWORD_FLIP_AXIS_Y,
  SWORD_LOWER_MS,
  SWORD_RAISE_MS,
  SWORD_READY_LEAN,
  SWORD_REST_TILT,
  swordGuardTilt,
  swordLowerPose,
  swordPivot,
  swordRaisePose,
} from "./knightSword";
import { MODULE_SCALE } from "./pieceArt";
import { SURFACE } from "./seating";
import { PLAIN_MODELS } from "@/testGlbFixtures";

// The plain copies: the shipped ones are meshopt-encoded and this parses the
// container. See src/testGlbFixtures.ts.
const MODELS = PLAIN_MODELS;

interface ArtNode {
  name: string;
  /** The node's own translation, x/y/z. */
  at: [number, number, number];
  /** Bounds of the node's geometry, with its translation and scale applied. */
  lo: [number, number, number];
  hi: [number, number, number];
  /** Every triangle's corners, x/y/z, with the translation and scale applied. */
  tris: number[];
}

/**
 * The nodes named `prefix*` in a GLB, with each node's own transform applied.
 *
 * A yaw does not touch y, and nothing here is tipped (asserted, since a tipped
 * node would make every number wrong). That also lets the dark and gold
 * swords be compared by bounding box: both poses are baked into geometry, so
 * their nodes carry only a translation.
 */
function nodesUnder(file: string, prefix: string): ArtNode[] {
  const buf = readFileSync(join(MODELS, file));
  expect(buf.readUInt32LE(0), `${file} is not a GLB`).toBe(0x46546c67);
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));

  /** An accessor's numbers: float positions or integer indices. */
  const values = (index: number): number[] => {
    const acc = gltf.accessors[index];
    const view = gltf.bufferViews[acc.bufferView];
    const start = 28 + jsonLen + (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const wide = acc.type === "VEC3" ? 3 : 1;
    const size = acc.componentType === 5123 ? 2 : 4;
    const stride = view.byteStride ?? wide * size;
    const read = (at: number) =>
      acc.componentType === 5126
        ? buf.readFloatLE(at)
        : size === 2
          ? buf.readUInt16LE(at)
          : buf.readUInt32LE(at);
    const nums: number[] = [];
    for (let i = 0; i < acc.count; i++) {
      for (let c = 0; c < wide; c++) nums.push(read(start + i * stride + c * size));
    }
    return nums;
  };

  const out: ArtNode[] = [];
  for (const node of gltf.nodes) {
    if (typeof node.name !== "string" || !node.name.startsWith(prefix)) continue;
    if (node.mesh === undefined) continue;
    const q = node.rotation ?? [0, 0, 0, 1];
    expect(Math.abs(q[0]) + Math.abs(q[2]), `${node.name} is tipped, not just turned`).toBeLessThan(
      1e-6,
    );
    const t = (node.translation ?? [0, 0, 0]) as [number, number, number];
    const s = (node.scale ?? [1, 1, 1]) as [number, number, number];
    const lo: [number, number, number] = [Infinity, Infinity, Infinity];
    const hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    const tris: number[] = [];
    for (const prim of gltf.meshes[node.mesh].primitives) {
      // POSITION accessors are required to carry bounds, so no vertex walk.
      const acc = gltf.accessors[prim.attributes.POSITION];
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], acc.min[i] * s[i] + t[i], acc.max[i] * s[i] + t[i]);
        hi[i] = Math.max(hi[i], acc.min[i] * s[i] + t[i], acc.max[i] * s[i] + t[i]);
      }
      const points = values(prim.attributes.POSITION);
      for (const i of values(prim.indices)) {
        for (let c = 0; c < 3; c++) tris.push(points[i * 3 + c] * s[c] + t[c]);
      }
    }
    out.push({ name: node.name, at: t, lo, hi, tris });
  }
  expect(out.length, `${prefix}: no geometry found in ${file}`).toBeGreaterThan(0);
  return out;
}

/** The combined bounds of every node under a prefix. */
function span(file: string, prefix: string): { lo: number[]; hi: number[] } {
  const found = nodesUnder(file, prefix);
  return {
    lo: [0, 1, 2].map((i) => Math.min(...found.map((n) => n.lo[i]))),
    hi: [0, 1, 2].map((i) => Math.max(...found.map((n) => n.hi[i]))),
  };
}

/** The single node under a prefix, which is what each of the six swords is. */
function only(file: string, prefix: string): ArtNode {
  const found = nodesUnder(file, prefix);
  expect(
    found.map((n) => n.name),
    `${prefix} is not exactly one node`,
  ).toHaveLength(1);
  return found[0];
}

/**
 * A sword's point relative to its grip, `[x, y]`. The vertex furthest from the
 * hand, which is the point in any pose, where a bounding box corner is not.
 */
function point(sword: ArtNode): [number, number] {
  let best: [number, number] = [0, 0];
  for (let i = 0; i < sword.tris.length; i += 3) {
    const at: [number, number] = [sword.tris[i] - sword.at[0], sword.tris[i + 1] - sword.at[1]];
    if (Math.hypot(...at) > Math.hypot(...best)) best = at;
  }
  return best;
}

/** How Board3D seats a piece: `seatY`, spelled out. See seating.ts. */
const seatY = (surface: number, baseY: number, scale: number) => surface - scale * baseY;

const KNIGHTS = "knights.glb";
const S = MODULE_SCALE.knight;

const LEVELS = KNIGHT_PREFIX.map((body, level) => ({ level, body }));

/** The gold (raised) and dark (at ease) sword of one level. */
const swordsOf = (level: number) => ({
  gold: only(KNIGHTS, `${KNIGHT_SWORD_PREFIX[level]}${SWORD_STATE.ready}`),
  dark: only(KNIGHTS, `${KNIGHT_SWORD_PREFIX[level]}${SWORD_STATE.atEase}`),
});

test("every knight is anchored with its base on y = 0", () => {
  // `Board3D` gives a sword the knight's seat, so the knight's base must be
  // the art's zero or every grip below is measured from the wrong place.
  for (const prefix of KNIGHT_PREFIX) {
    expect(span(KNIGHTS, prefix).lo[1], `${prefix} is not anchored at y = 0`).toBeCloseTo(0, 5);
  }
});

test("the three knight heights match the promotion growth", () => {
  // `KNIGHT_GROW_START` is a ratio of two of these, so a body height change
  // changes how far a promotion grows.
  const heights = KNIGHT_PREFIX.map((p) => span(KNIGHTS, p).hi[1]);
  heights.forEach((h, level) => expect(h).toBeCloseTo(KNIGHT_ART_HEIGHT[level], 5));
  // Three different heights, in order, or a promotion shows no size change.
  expect(heights[0]).toBeLessThan(heights[1]);
  expect(heights[1]).toBeLessThan(heights[2]);
});

test.each(LEVELS)("$body ships both of its swords", ({ level }) => {
  for (const state of Object.values(SWORD_STATE)) {
    const prefix = `${KNIGHT_SWORD_PREFIX[level]}${state}`;
    expect(only(KNIGHTS, prefix).name).toBe(prefix);
  }
});

test.each(LEVELS)("$body's sword hangs from the grip it is drawn at", ({ level }) => {
  // The grip is the node's own translation, shared by both states: one sword
  // in two poses, turned about the point the hand closes on.
  const [gx, gy] = KNIGHT_GRIP[level];
  for (const state of Object.values(SWORD_STATE)) {
    const sword = only(KNIGHTS, `${KNIGHT_SWORD_PREFIX[level]}${state}`);
    expect(sword.at[0], `${sword.name} x`).toBeCloseTo(gx, 5);
    expect(sword.at[1], `${sword.name} y`).toBeCloseTo(gy, 5);
    // Held forward of the body, toward the viewer and away from the token
    // behind. The same for both, since `swordPivot` returns no z: the sword
    // turns about that axis, so the turn never needs it.
    expect(sword.at[2], `${sword.name} z`).toBeGreaterThan(0.1);
    expect(sword.at[2], `${sword.name} z`).toBeCloseTo(swordsOf(level).gold.at[2], 5);
    expect(sword.at[2], `${sword.name} z`).toBeLessThan(span(KNIGHTS, KNIGHT_PREFIX[level]).hi[2]);
  }
});

test.each(LEVELS)("$body's grip is in its hand", ({ level, body }) => {
  const knight = span(KNIGHTS, body);
  const [gx, gy] = KNIGHT_GRIP[level];

  // Inside the knight's silhouette. The arm is part of the body mesh and
  // cannot be measured alone, so this stands in: a grip outside the knight's
  // bounding box is a sword held by nothing.
  expect(gx).toBeGreaterThanOrEqual(knight.lo[0]);
  expect(gy).toBeGreaterThan(knight.lo[1]);
  expect(gy).toBeLessThan(knight.hi[1]);

  // At the outer edge, away from the shield. A grip near the middle would be
  // inside the chest; this fails if a re-authored arm stops reaching.
  expect(gx - knight.lo[0]).toBeLessThan(0.04);
  expect(gx).toBeLessThan(0);
  // The shield (`Seat_Detail`, the one flat panel) is on +x on all three
  // bodies, so the sword is on -x and the raise sweeps away from it.
  expect(knight.hi[0]).toBeGreaterThan(0);

  // At chest to shoulder height: 58-65% of the body. A hand lower than that
  // drags the blade through the next tile, and one higher is an arm over the head.
  const height = knight.hi[1] - knight.lo[1];
  expect(gy / height).toBeGreaterThan(0.55);
  expect(gy / height).toBeLessThan(0.7);
});

test.each(LEVELS)(
  "$body's blade is over half a body long, and under four fifths",
  ({ level, body }) => {
    // The size check. The reach is grip to point. Below about half the knight's
    // height it is a dagger at board zoom; above about three quarters the raise
    // carries the point into the next hex's number (see the token tests at the
    // end, which are what set the ceiling).
    const height = span(KNIGHTS, body).hi[1];
    const reach = Math.hypot(...point(swordsOf(level).gold));
    expect(reach / height, `level ${level} reach`).toBeGreaterThan(0.55);
    expect(reach / height, `level ${level} reach`).toBeLessThan(0.8);
  },
);

test.each(LEVELS)("$body's crossguard reads from every bearing", ({ level, body }) => {
  // At forty units away the crossguard is what says "sword": a quarter of the
  // knight's width, measured against the piece so it survives rescaling.
  //
  // Both ways, across the blade and front to back. The sword's plane is fixed
  // (SWORD_FLIP_AXIS_Y) while the board orbits, so a bar guard would be edge-on
  // from some bearings.
  const knight = span(KNIGHTS, body);
  const { gold } = swordsOf(level);
  const quarter = 0.25 * (knight.hi[0] - knight.lo[0]);
  const across = { lo: Infinity, hi: -Infinity };
  for (let i = 0; i < gold.tris.length; i += 3) {
    const [x, y] = [gold.tris[i] - gold.at[0], gold.tris[i + 1] - gold.at[1]];
    const d = x * Math.cos(SWORD_READY_LEAN) + y * Math.sin(SWORD_READY_LEAN);
    across.lo = Math.min(across.lo, d);
    across.hi = Math.max(across.hi, d);
  }
  expect(across.hi - across.lo).toBeGreaterThan(quarter);
  expect(gold.hi[2] - gold.lo[2]).toBeGreaterThan(quarter);
  // Centred on the grip, so it is a crossguard rather than a hook.
  expect(across.hi + across.lo).toBeCloseTo(0, 4);
  expect((gold.hi[2] + gold.lo[2]) / 2).toBeCloseTo(gold.at[2], 4);
});

test.each(LEVELS)("$body's sword is seated in the hand on the board", ({ level, body }) => {
  // As Board3D does it: the sword takes the knight's seat with a base of 0, so
  // the node offset lands it in the hand. Seating it by its own base, as every
  // other piece is, would stand each sword on the ground.
  const knight = span(KNIGHTS, body);
  const at = seatY(SURFACE.gutter, 0, S);
  const [, gy] = KNIGHT_GRIP[level];
  const gripY = at + S * gy;

  expect(at).toBeCloseTo(SURFACE.gutter, 5);
  expect(gripY).toBeGreaterThan(SURFACE.gutter);
  expect(gripY).toBeLessThan(SURFACE.gutter + knight.hi[1] * S);
  // The naive seating would not: the gold sword's own base is above the
  // knight's, so seating by it lifts the sword clear of the hand.
  const { gold } = swordsOf(level);
  expect(gold.lo[1]).toBeGreaterThan(0);
  expect(seatY(SURFACE.gutter, gold.lo[1], S) + S * gy).toBeLessThan(gripY);
});

test.each(LEVELS)("$body's resting sword points down and outward", ({ level }) => {
  const [, gy] = KNIGHT_GRIP[level];
  const { gold, dark } = swordsOf(level);

  // Down: the dark sword reaches below its grip, the gold one above it.
  expect(dark.lo[1]).toBeLessThan(gy);
  expect(gold.hi[1]).toBeGreaterThan(gy);
  // Outward: away from the body, which is -x, so the raise sweeps into open air.
  expect(dark.lo[0]).toBeLessThan(dark.at[0]);

  // Clear of the ground, though. The point is over the neighbouring tile, not
  // the gutter, whose face is 0.015 up and whose ledges and undergrowth stand
  // higher: a point resting on the ground was buried in them, hilt showing.
  expect(dark.lo[1]).toBeGreaterThan(0.11);
});

test.each(LEVELS)("$body's dark sword is its gold one at SWORD_REST_TILT", ({ level }) => {
  // The raise turns the gold sword from SWORD_REST_TILT back to zero, so on
  // its first frame it must stand exactly where the dark sword was, or
  // activation jumps.
  //
  // Checked on the point, not the box: the bounding box of rotated geometry is
  // not the rotation of its bounding box, so comparing boxes fails by several
  // centimetres on correct art.
  const { gold, dark } = swordsOf(level);
  const [ux, uy] = point(gold);
  const [dx, dy] = point(dark);
  const reach = Math.hypot(ux, uy);

  // The raised lean first, then the turn about world +Z that SWORD_FLIP_AXIS_Y
  // selects: a point at `reach` leaning by `a` is at (-reach sin a, reach cos a).
  expect(ux).toBeCloseTo(-reach * Math.sin(SWORD_READY_LEAN), 4);
  expect(uy).toBeCloseTo(reach * Math.cos(SWORD_READY_LEAN), 4);
  expect(dx).toBeCloseTo(-reach * Math.sin(SWORD_READY_LEAN + SWORD_REST_TILT), 4);
  expect(dy).toBeCloseTo(reach * Math.cos(SWORD_READY_LEAN + SWORD_REST_TILT), 4);
  // The turn is about a vertical plane's normal, so depth cannot change. Equal
  // depth says these are the same blade.
  expect(dark.hi[2] - dark.lo[2]).toBeCloseTo(gold.hi[2] - gold.lo[2], 5);
  expect(dark.at).toEqual(gold.at);
});

test("a mightier knight carries a bigger sword", () => {
  // Rank shows in the weapon as well as the crest: the raised sword is where
  // the eye goes, and three identical blades would flatten the levels.
  const reach = KNIGHT_SWORD_PREFIX.map((_p, level) => Math.hypot(...point(swordsOf(level).gold)));
  expect(reach[0]).toBeLessThan(reach[1]);
  expect(reach[1]).toBeLessThan(reach[2]);
});

test("a raised sword breaks the knight's outline", () => {
  // A raised sword must change the silhouette, not just the colour: the point
  // goes out past everything else on that side and ends up by the helm, where
  // the resting one ends by the knees. That is what shows which are ready.
  for (const { level, body } of LEVELS) {
    const knight = span(KNIGHTS, body);
    const { gold, dark } = swordsOf(level);
    expect(knight.lo[0] - gold.lo[0], `level ${level} hidden by the body`).toBeGreaterThan(0.2);
    expect(gold.hi[1], `level ${level} too low`).toBeGreaterThan(knight.hi[1] * 0.95);
    expect(gold.hi[1], `level ${level} too tall`).toBeLessThan(knight.hi[1] * 1.25);
    expect(gold.hi[1] - dark.hi[1], `level ${level} states alike`).toBeGreaterThan(0.1);
  }
});

test("the three knights differ in plan as well as in height", () => {
  // The camera looks down at 56 degrees, so rank has to show in the massing: a
  // round foot soldier, a broad man at arms, a cloaked champion. Each covers
  // clearly more ground than the one below. Same-footprint knights told apart by
  // a crest were not told apart.
  const plan = KNIGHT_PREFIX.map((p) => {
    const { lo, hi } = span(KNIGHTS, p);
    return (hi[0] - lo[0]) * (hi[2] - lo[2]);
  });
  expect(plan[1]).toBeGreaterThan(plan[0] * 1.3);
  expect(plan[2]).toBeGreaterThan(plan[1] * 1.3);
});

// --- the swords and the number tokens -------------------------------------
//
// A sword may not cover a number, at rest, raised, or on the way between. The
// blade used to be a body long, laid out sideways, and crossed the token of the hex beside
// it. Measured with the board's own placements and the board's own pose code,
// at every vertex of a board: on a tile's top corner the nearest tokens are 2.72
// away on either side, and on a bottom corner there is one 1.64 behind.

/** A standard board, every hex numbered, so every vertex has all its tokens. */
const TILES: BoardTile[] = [-2, -1, 0, 1, 2].flatMap((q) =>
  [-2, -1, 0, 1, 2]
    .filter((r) => Math.abs(q + r) <= 2)
    .map((r) => ({ hex: { q, r }, res: "wheat", num: 6 })),
);
const TOKENS = planChips(TILES).map((c) => c.position);

/** Every vertex of it, both ways up. */
const VERTICES = [
  ...new Map(
    TILES.flatMap(({ hex: { q, r } }) => [
      [q, r, 0],
      [q, r, 1],
      [q, r - 1, 1],
      [q, r + 1, 0],
      [q + 1, r - 1, 1],
      [q - 1, r + 1, 0],
    ]).map(([q, r, side]) => [`${q},${r},${side}`, vertexToWorld({ q, r, side })]),
  ).values(),
];

/** Where the camera stands when a wide window opens on that board. */
const EYE = (() => {
  const extent = boardExtent(TILES);
  const target = frameTarget(extent);
  const dir = orbitDir(CAMERA_TILT_DEG);
  const cam = makeCamera(16 / 9, extent);
  return target.addScaledVector(dir, fitDistance(cam, target, dir, boardFitPoints(TILES)));
})();

/** The top of a token, which is the face the number is printed on. */
const TOKEN_TOP = SURFACE.land + 2 * CHIP_HALF_THICKNESS;

/**
 * Every pose a standing knight's sword is drawn in, by state. A piece dropping
 * in from above is left out: it crosses whatever is behind it, whole.
 */
function posesOf(level: number, state: "gold" | "dark"): [string, InstancePose][] {
  const pivot = swordPivot(level, S);
  const turn = (tilt: number): InstancePose => ({
    tilt,
    tiltAxisY: SWORD_FLIP_AXIS_Y,
    tiltPivotX: pivot.x,
    tiltPivotY: pivot.y,
  });
  const out: [string, InstancePose][] = [["standing", {}]];
  for (let t = 0; t <= 1; t += 0.05) {
    const scale = bulgeScale(t);
    const k = (scale - 1) / (BULGE_SCALE - 1);
    out.push([`guard ${t.toFixed(2)}`, { ...turn(swordGuardTilt(state === "gold", k)), scale }]);
    out.push([`growth ${t.toFixed(2)}`, { scale: knightGrowPose(t * KNIGHT_GROW_MS).scale }]);
    if (state === "gold") {
      const ms = t * Math.max(SWORD_RAISE_MS, HOP_TOTAL_MS);
      out.push([`raise ${t.toFixed(2)}`, { ...turn(swordRaisePose(ms).tilt), ...hopPose(ms) }]);
    } else {
      out.push([`lower ${t.toFixed(2)}`, turn(swordLowerPose(t * SWORD_LOWER_MS).tilt)]);
    }
  }
  return out;
}

/** A sword's surface as the board draws it at the origin, sampled along every triangle's edges. */
function drawn(sword: ArtNode, pose: InstancePose): THREE.Vector3[] {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(sword.tris, 3));
  const placement = {
    key: sword.name,
    position: [0, seatY(SURFACE.gutter, 0, S), 0] as [number, number, number],
    scale: S,
    groundY: SURFACE.gutter,
  };
  const [mesh] = instanceGeometry(geometry, new THREE.MeshBasicMaterial(), [placement]);
  poseInstanceAt(mesh, 0, pose);
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(0, m);
  const corner = (i: number) => new THREE.Vector3().fromArray(sword.tris, i * 3).applyMatrix4(m);
  const out = new Map<string, THREE.Vector3>();
  for (let t = 0; t < sword.tris.length / 3; t += 3) {
    const tri = [corner(t), corner(t + 1), corner(t + 2)];
    for (let e = 0; e < 3; e++) {
      for (const k of [0, 0.25, 0.5, 0.75]) {
        const p = tri[e].clone().lerp(tri[(e + 1) % 3], k);
        out.set(
          p
            .toArray()
            .map((n) => n.toFixed(4))
            .join(),
          p,
        );
      }
    }
  }
  return [...out.values()];
}

/**
 * World units from the nearest token's rim to the nearest of `points`, with the
 * sword standing at `at`. Negative is over the token.
 *
 * `eye` measures it on screen, carrying each point along its own line of sight
 * to the face the number is printed on. Without one it is measured in plan.
 */
function clearance(points: readonly THREE.Vector3[], at: Vec3, eye?: THREE.Vector3): number {
  const tokens = TOKENS.filter(([x, , z]) => Math.hypot(x - at[0], z - at[2]) < 6);
  let near = Infinity;
  for (const p of points) {
    let x = p.x + at[0];
    let z = p.z + at[2];
    if (eye) {
      const k = (eye.y - TOKEN_TOP) / (eye.y - p.y);
      x = eye.x + (x - eye.x) * k;
      z = eye.z + (z - eye.z) * k;
    }
    for (const [cx, , cz] of tokens) near = Math.min(near, Math.hypot(x - cx, z - cz));
  }
  return near - CHIP_DISC_RADIUS;
}

test("the token measurement has the tokens, the vertices and the poses", () => {
  // Guards the guard: with any of the three missing, the test below passes.
  expect(TOKENS).toHaveLength(19);
  expect(VERTICES).toHaveLength(54);
  const nearest = VERTICES.map(([x, , z]) =>
    Math.min(...TOKENS.map(([cx, , cz]) => Math.hypot(cx - x, cz - z))),
  );
  expect(Math.min(...nearest)).toBeCloseTo(1.644, 2);
  // A raise that starts where the dark sword is, so the poses really turn it.
  const { gold, dark } = swordsOf(2);
  const low = (points: THREE.Vector3[]) => Math.min(...points.map((p) => p.y));
  const start = Object.fromEntries(posesOf(2, "gold"))["raise 0.00"];
  expect(low(drawn(gold, start))).toBeCloseTo(low(drawn(dark, {})), 3);
});

test.each(LEVELS.flatMap((l) => (["gold", "dark"] as const).map((state) => ({ ...l, state }))))(
  "$body's $state sword never crosses a number token",
  ({ level, state }) => {
    for (const [name, pose] of posesOf(level, state)) {
      const points = drawn(swordsOf(level)[state], pose);
      // In plan: it never hangs over a token, whichever way the board is turned.
      const plan = Math.min(...VERTICES.map((at) => clearance(points, at)));
      // On screen: nor does it stand in front of one, at any vertex.
      const seen = Math.min(...VERTICES.map((at) => clearance(points, at, EYE)));
      expect(plan, `${name}, in plan`).toBeGreaterThan(0.3);
      expect(seen, `${name}, on screen`).toBeGreaterThan(0.1);
    }
  },
);
