// The swell and the two fences it runs between: the dry sand above and the foot
// of the beach below. The sheet it moves is `seaSheet.test.ts`.
import { beforeEach, expect, test } from "vitest";
import * as THREE from "three";
import {
  OCEAN_ART_SCALE,
  OCEAN_CLOCK_HZ,
  OCEAN_CREST_CEILING,
  OCEAN_HULL_MATERIAL,
  OCEAN_MAX_PHASE_STEP,
  OCEAN_MAX_Y,
  OCEAN_MEAN_Y,
  OCEAN_MIN_Y,
  OCEAN_WATER_MATERIAL,
  PIER_DECK_Y,
  SEA_MATERIAL,
  SHORE_CLEARANCE,
  SHORE_FOOT_CLEARANCE,
  WAVE_AMPLITUDE,
  WAVE_TRAINS,
  applyOceanLook,
  dressOcean,
  isSea,
  oceanTime,
  oceanUnit,
  oceanUnitGLSL,
  seaMaterial,
  setOceanTime,
} from "./ocean";
import { BOARD_LOOKS, boardLook } from "./boardTheme";
import { LATTICE_SCALE } from "./coords";
import {
  BEACH_FOOT_Y,
  BEACH_REACH,
  BEACH_TUCK,
  TOP_Y,
  WATER_Y,
  beachProfileU,
  beachProfileY,
} from "./beachGeometry";
import { SEA_FACET, SEA_RELIEF } from "./seaSheet";
import type { LoadedAsset } from "./loader";

beforeEach(() => setOceanTime(0));

test("no wave ever runs up onto the dry sand", () => {
  expect(OCEAN_CREST_CEILING).toBe(TOP_Y - SHORE_CLEARANCE);
  expect(OCEAN_MAX_Y).toBeLessThanOrEqual(OCEAN_CREST_CEILING);
  expect(OCEAN_MAX_Y).toBeCloseTo(OCEAN_MEAN_Y + SEA_RELIEF + WAVE_AMPLITUDE, 12);
});

test("the deepest trough still has sand under it", () => {
  // The sand ends at BEACH_FOOT_Y and drops as a wall below it, so a trough
  // below the foot would expose a bright band round the island.
  expect(SHORE_FOOT_CLEARANCE).toBeCloseTo(OCEAN_MIN_Y - BEACH_FOOT_Y, 12);
  expect(SHORE_FOOT_CLEARANCE).toBeGreaterThan(0.01);
});

test("the water's whole travel lands on sand, up and back down", () => {
  const up = beachProfileU(OCEAN_MAX_Y);
  const rest = beachProfileU(OCEAN_MEAN_Y);
  const down = beachProfileU(OCEAN_MIN_Y);
  expect(up).toBeGreaterThan(0);
  expect(up).toBeLessThan(rest);
  expect(rest).toBeLessThan(down);
  expect(down).toBeLessThan(1);
  // The mean is where the board is cut: ships float there.
  expect(OCEAN_MEAN_Y).toBe(WATER_Y);
});

test("the swell never leaves its amplitude, and nearly fills it", () => {
  expect(WAVE_TRAINS.reduce((a, w) => a + w.weight, 0)).toBeCloseTo(1, 12);
  let low = Infinity;
  let high = -Infinity;
  for (let t = 0; t < 60; t += 0.73) {
    for (let x = -30; x <= 30; x += 0.7) {
      for (let z = -30; z <= 30; z += 0.9) {
        const h = oceanUnit(x, z, t);
        low = Math.min(low, h);
        high = Math.max(high, h);
      }
    }
  }
  expect(high).toBeLessThanOrEqual(1);
  expect(low).toBeGreaterThanOrEqual(-1);
  expect(high).toBeGreaterThan(0.95);
  expect(low).toBeLessThan(-0.95);
});

test("the swell stays subtle", () => {
  // Peak to trough. A ship or a pier post beside it would look sunk past this.
  expect(2 * WAVE_AMPLITUDE).toBeLessThanOrEqual(0.07);
  // But it is most of the shape there is: the resting unevenness must not leave
  // facets that look frozen while the water moves.
  expect(WAVE_AMPLITUDE).toBeGreaterThan(2 * SEA_RELIEF);
});

test("no wave ever washes over a harbour pier", () => {
  expect(OCEAN_CREST_CEILING).toBeLessThan(PIER_DECK_Y);
  // The deck is art, drawn at the tile's scale.
  expect(OCEAN_ART_SCALE).toBe(LATTICE_SCALE);
  expect(PIER_DECK_Y).toBeCloseTo(0.27 * OCEAN_ART_SCALE, 12);
});

test("the pier still comes down on sand at the height it always did", () => {
  // The deck's landward end stops 0.027 short of the lattice line, measured off
  // sea_port.glb. The ribbon's crest is there and its lip runs further back.
  const gap = 0.027;
  expect(gap).toBeLessThan(BEACH_TUCK);
  expect(beachProfileY(gap / BEACH_REACH)).toBeCloseTo(TOP_Y, 2);
  // The deck's underside ramps from 0.283 at the shore down to 0.173, and the
  // sand stays under the planks.
  const underside = (t: number) => 0.283 - (0.11 * t) / 3.35;
  for (let t = 0.1; t < BEACH_REACH; t += 0.05) {
    expect(beachProfileY(t / BEACH_REACH), `sand under the deck at ${t}`).toBeLessThan(
      underside(t),
    );
  }
});

test("a crest is several facets long and never runs along a row of them", () => {
  // Each facet is lit whole, by the wave under its centre. Shorter than four
  // facets and the light flickers instead of rolling; along a lattice row, it
  // draws a ruled stripe.
  for (const w of WAVE_TRAINS) {
    expect(Math.hypot(...w.dir)).toBeCloseTo(1, 12);
    expect((2 * Math.PI) / w.freq, "wavelength").toBeGreaterThan(4 * SEA_FACET);
    const crest = (Math.atan2(w.dir[1], w.dir[0]) * 180) / Math.PI + 90;
    const off = (((crest - 30) % 60) + 60) % 60;
    expect(Math.min(off, 60 - off), `crest at ${crest.toFixed(0)}`).toBeGreaterThanOrEqual(4.9);
  }
});

test("the light follows the same swell the surface does", () => {
  const glsl = oceanUnitGLSL();
  const slope = glsl.slice(glsl.indexOf("costanSeaSlope"));
  expect(slope.match(/cos\(dot/g)).toHaveLength(WAVE_TRAINS.length);
  for (const w of WAVE_TRAINS) expect(slope).toContain(`* ${(w.weight * w.freq).toFixed(6)} * cos`);
});

test("the water moves, slowly, and no train outruns the clock that samples it", () => {
  expect(oceanUnit(3, 5, 0)).not.toBeCloseTo(oceanUnit(3, 5, 1.5), 3);
  for (const w of WAVE_TRAINS) {
    expect(w.speed / OCEAN_CLOCK_HZ).toBeLessThan(OCEAN_MAX_PHASE_STEP);
    expect((2 * Math.PI) / w.speed, "seconds per roll").toBeGreaterThan(5);
  }
});

test("the shader is generated from the same trains the maths uses", () => {
  // Read the GLSL back and evaluate it, so a train added to one and not the
  // other cannot pass.
  const terms = [
    ...oceanUnitGLSL().matchAll(
      /h \+= ([\d.-]+) \* sin\(dot\(p, vec2\(([\d.-]+), ([\d.-]+)\)\) \* ([\d.-]+) \+ uSeaTime \* ([\d.-]+)\)/g,
    ),
  ].map((m) => m.slice(1).map(Number));
  expect(terms).toHaveLength(WAVE_TRAINS.length);
  const [x, z, t] = [7.3, -4.1, 3];
  const h = terms.reduce(
    (a, [w, dx, dz, f, s]) => a + w * Math.sin((x * dx + z * dz) * f + t * s),
    0,
  );
  expect(h).toBeCloseTo(oceanUnit(x, z, t), 4);
});

/** Run the material's patch over three's own shader, as a compile would. */
function compiled() {
  const lib = THREE.ShaderLib.standard;
  const shader = {
    uniforms: {} as Record<string, { value: number }>,
    vertexShader: lib.vertexShader,
    fragmentShader: lib.fragmentShader,
  };
  seaMaterial(BOARD_LOOKS.light).onBeforeCompile(shader as never, null as never);
  return shader;
}

test("the patch lands in three's own shader, and the clock reaches it", () => {
  // A three upgrade that renames a chunk would leave a sea that never moves.
  const shader = compiled();
  expect(shader.vertexShader).toContain("costanSeaUnit(position.xz)");
  expect(shader.vertexShader).toContain("costanSeaSlope(aFacet)");
  expect(shader.fragmentShader).toContain("normal = normalize(vSeaNormal)");
  expect(shader.fragmentShader.indexOf("uSeaSky * pow")).toBeGreaterThan(0);
  expect(shader.fragmentShader.indexOf("uSeaSky * pow")).toBeLessThan(
    shader.fragmentShader.indexOf("#include <opaque_fragment>"),
  );
  expect(shader.vertexShader.indexOf("float costanSeaUnit")).toBeLessThan(
    shader.vertexShader.indexOf("void main"),
  );
  setOceanTime(12.5);
  expect(shader.uniforms.uSeaTime.value).toBe(12.5);
  expect(oceanTime()).toBe(12.5);
});

test("a look tints the one material rather than building another", () => {
  // A recompile on every theme switch would stall the board.
  const day = seaMaterial(boardLook("light"));
  const shader = compiled();
  const version = day.version;
  for (const postFx of [false, true]) {
    for (const mode of ["light", "dark"] as const) {
      const look = boardLook(mode, postFx);
      applyOceanLook(look);
      expect(seaMaterial(look)).toBe(day);
      expect(day.color.toArray()).toEqual(look.water.tint);
      expect(day.roughness).toBe(look.water.roughness);
      expect(shader.uniforms.uSeaLean.value).toBe(look.water.lean);
    }
  }
  expect(day.version).toBe(version);
  expect(day.flatShading).toBe(true);
  expect(day.envMap).toBeNull();
});

test("only the sea is the sea", () => {
  // `Board3D` puts it on OCEAN_LAYER and leaves it out of the shadow pass by
  // this: anything else that matched would vanish from the cached board.
  const geo = new THREE.BufferGeometry();
  expect(isSea(new THREE.Mesh(geo, seaMaterial(BOARD_LOOKS.light)))).toBe(true);
  for (const name of [OCEAN_HULL_MATERIAL, "Mat_River_water", "Mat_Lake_water", "Mat_Sea_shore"]) {
    const other = new THREE.MeshStandardMaterial({ name });
    expect(isSea(new THREE.Mesh(geo, other)), name).toBe(false);
  }
  expect(SEA_MATERIAL).toBe("Mat_Sea");
});

/** A loaded water tile, with a prop either on the hull or beside it. */
function waterTile(propOnHull: boolean): LoadedAsset & { prop: THREE.Mesh } {
  const byMaterial = new Map<string, THREE.Mesh[]>();
  const mesh = (material: string, y: number) => {
    const m = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ name: material }),
    );
    m.position.y = y;
    byMaterial.set(material, [m]);
    return m;
  };
  const scene = new THREE.Group();
  const hull = mesh(OCEAN_HULL_MATERIAL, -0.05);
  const prop = mesh("Mat_Port_deck", 0.2);
  scene.add(hull);
  hull.add(mesh(OCEAN_WATER_MATERIAL, 0.05));
  (propOnHull ? hull : scene).add(prop);
  scene.updateMatrixWorld(true);
  return { scene, byMaterial, prop };
}

test("a water tile loses its own water and nothing standing in it moves", () => {
  // The exporter parents a harbour's pier to the hull and a shoal's bars beside
  // it, so both layouts have to keep their props where they were.
  for (const onHull of [true, false]) {
    const asset = waterTile(onHull);
    const before = asset.prop.getWorldPosition(new THREE.Vector3()).y;
    dressOcean(asset);
    asset.scene.updateMatrixWorld(true);
    const left: string[] = [];
    asset.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) left.push((o.material as THREE.Material).name);
    });
    expect(left).toEqual(["Mat_Port_deck"]);
    expect([...asset.byMaterial.keys()]).toEqual(["Mat_Port_deck"]);
    expect(asset.prop.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(before, 9);
    dressOcean(asset); // and again is harmless
    expect(asset.scene.children).toHaveLength(1);
  }
});
