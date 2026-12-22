// The water's material and its movement.
//
// The sheet itself (its triangles, their tones and their resting tilt) is
// `seaSheet.ts`, baked once per board. This file lifts it on a slow swell in the
// vertex shader, shades each triangle flat, and tints the lot for a look.
//
// The rest of the board is cut against the heights here. The swell and the
// resting unevenness have to fit between the dry sand above and the foot of the
// beach below; `ocean.test.ts` holds both fences.
//
// The water tiles that carry something (a harbour, a shoal, the Council) still
// ship with the hull and wave sheet they were modelled in. Those are taken out
// as the file loads (`dressOcean`): the one sheet runs under all of them.
import * as THREE from "three";
import type { LoadedAsset } from "./loader";
import { LATTICE_SCALE } from "./coords";
import { BEACH_FOOT_Y, TOP_Y as BEACH_DRY_Y, WATER_Y as BEACH_TOE_Y } from "./beachGeometry";
import { BOARD_LOOKS, type BoardLook } from "./boardTheme";
import { currentBoardLook } from "@/lib/boardPostFx";
import { SEA_RELIEF } from "./seaSheet";

/** The solid body a water tile was modelled in. Never drawn. */
export const OCEAN_HULL_MATERIAL = "Mat_Ocean";
/** The wave sheet it was modelled with. Never drawn. */
export const OCEAN_WATER_MATERIAL = "Mat_Ocean_water";
/** The sea the board draws. */
export const SEA_MATERIAL = "Mat_Sea";

/** The scale a water tile's art is drawn at: it fills its lattice cell. */
export const OCEAN_ART_SCALE = LATTICE_SCALE;

/**
 * Where the water sits on average: the height the beach is cut against, ships
 * float at and `SURFACE.sea` reports.
 */
export const OCEAN_MEAN_Y = BEACH_TOE_Y;

/**
 * Half the swell's peak-to-trough travel, in world units. Enough that light
 * moves across the facets, little enough that a ship does not look sunk.
 */
export const WAVE_AMPLITUDE = 0.034;

/** The highest and lowest the surface can ever be, swell and unevenness both. */
export const OCEAN_MAX_Y = OCEAN_MEAN_Y + SEA_RELIEF + WAVE_AMPLITUDE;
export const OCEAN_MIN_Y = OCEAN_MEAN_Y - SEA_RELIEF - WAVE_AMPLITUDE;

/** Gap kept between the highest water and the dry sand. */
export const SHORE_CLEARANCE = 0.01;

/** The highest the water may ever be: past it the sea stands on the island. */
export const OCEAN_CREST_CEILING = BEACH_DRY_Y - SHORE_CLEARANCE;

/**
 * How much sand there is under the deepest trough. Must be positive, or the
 * beach's cut end shows as a bright band round the island.
 */
export const SHORE_FOOT_CLEARANCE = OCEAN_MIN_Y - BEACH_FOOT_Y;

/** A harbour pier's walking surface, measured off sea_port.glb. */
export const PIER_DECK_Y = 0.27 * OCEAN_ART_SCALE;

/**
 * How often the swell's clock advances, in frames per second. A sampling rate,
 * so it bounds the wave speeds; `Board3D`'s ticker reads it from here.
 */
export const OCEAN_CLOCK_HZ = 30;

/** The most phase a train may advance in one tick before it strobes, radians. */
export const OCEAN_MAX_PHASE_STEP = 0.1;

/**
 * One sinusoidal train in the swell. Several, in directions and lengths with no
 * small common multiple, because one reads as a corrugated roof.
 */
export interface WaveTrain {
  /** Unit direction of travel in world XZ. */
  dir: readonly [number, number];
  /** Radians of phase per world unit: 2*pi / wavelength. */
  freq: number;
  /** Radians of phase per second. */
  speed: number;
  /** Share of the swell. The weights sum to 1. */
  weight: number;
}

/**
 * Sets how fast water of a given length travels, as deep water does it (long
 * waves outrun short ones by the square root of their length). Low, for a calm
 * sea: the trains below roll in 5 to 10 seconds.
 */
const GRAVITY = 0.45;

function train(wavelength: number, degrees: number, weight: number): WaveTrain {
  const freq = (2 * Math.PI) / wavelength;
  const a = (degrees * Math.PI) / 180;
  return { dir: [Math.cos(a), Math.sin(a)], freq, speed: Math.sqrt(GRAVITY * freq), weight };
}

/**
 * The swell. Three trains close in heading, so crests line up into rows, and one
 * across them, so the rows break up and never look ruled. The shortest is over
 * four facets long: under that, light stops rolling and starts to flicker.
 */
export const WAVE_TRAINS: readonly WaveTrain[] = [
  train(4.1, 68, 0.36),
  train(3.1, 84, 0.27),
  train(2.3, 53, 0.17),
  train(6.7, 141, 0.2),
];

/** The swell at a world point and time, -1 to 1. */
export function oceanUnit(x: number, z: number, t: number): number {
  let h = 0;
  for (const w of WAVE_TRAINS) {
    h += w.weight * Math.sin((x * w.dir[0] + z * w.dir[1]) * w.freq + t * w.speed);
  }
  return h;
}

const glsl = (n: number): string => n.toFixed(6);

/** `oceanUnit` as GLSL, generated so the shader cannot drift from the tests. */
export function oceanUnitGLSL(): string {
  const terms = WAVE_TRAINS.map(
    (w) =>
      `  h += ${glsl(w.weight)} * sin(dot(p, vec2(${glsl(w.dir[0])}, ${glsl(w.dir[1])})) * ${glsl(
        w.freq,
      )} + uSeaTime * ${glsl(w.speed)});`,
  ).join("\n");
  const slopes = WAVE_TRAINS.map(
    (w) =>
      `  s += vec2(${glsl(w.dir[0])}, ${glsl(w.dir[1])}) * ${glsl(w.weight * w.freq)} * cos(dot(p, vec2(${glsl(w.dir[0])}, ${glsl(w.dir[1])})) * ${glsl(w.freq)} + uSeaTime * ${glsl(w.speed)});`,
  ).join("\n");
  return `
uniform float uSeaTime;
uniform float uSeaLean;
attribute float aSwell;
attribute vec2 aFacet;
flat varying vec3 vSeaNormal;
float costanSeaUnit(vec2 p) {
  float h = 0.0;
${terms}
  return h;
}
vec2 costanSeaSlope(vec2 p) {
  vec2 s = vec2(0.0);
${slopes}
  return s;
}
`;
}

/**
 * Lift the corner. The sheet is built in world space, so \`position\` is where
 * the corner is.
 */
const LIFT = `
  transformed.y += aSwell * ${glsl(WAVE_AMPLITUDE)} * costanSeaUnit(position.xz);
`;

/**
 * Light the facet by the wave under its centre.
 *
 * The fences leave the swell a few hundredths of a unit, a degree or two over a
 * facet, which flat colour hardly shows. So the shading takes the swell's slope
 * and exaggerates it (`uSeaLean`) and the surface itself is left alone. One
 * normal a facet, so each is a single flat colour like the land's.
 *
 * The slope is gathered onto three values, face, level and back, with a quick
 * ease between them. Left continuous, every facet was a blue of its own.
 */
const ROWS = WAVE_TRAINS[0].dir;
/** The slope that counts as a full face, in the swell's own units. */
const SLOPE_STEP = 0.75;
const FACET_NORMAL = `
  vec2 seaRows = vec2(${glsl(ROWS[0])}, ${glsl(ROWS[1])});
  float seaStep = dot(costanSeaSlope(aFacet), seaRows) * ${glsl(1 / SLOPE_STEP)};
  seaStep = clamp(seaStep - sin(seaStep * 6.283185) / 6.283185, -1.0, 1.0);
  vec2 seaSlope = seaRows * seaStep * aSwell * uSeaLean;
  vSeaNormal = normalize((viewMatrix * vec4(-seaSlope.x, 1.0, -seaSlope.y, 0.0)).xyz);
`;

/**
 * The sky in the water: nothing from overhead, and at a low angle a pale glint
 * on every facet that leans away. The Fresnel term of real water.
 */
const GLINT = `
  {
    float seaFacing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    outgoingLight += uSeaSky * pow(1.0 - seaFacing, 5.0);
  }
`;

/** Shared by reference with the compiled program; one sea per tab. */
const time = { value: 0 };
const lean = { value: 1 };
const sky = { value: new THREE.Color() };

/** Advance the water. Called by the board's animation loop, in seconds. */
export function setOceanTime(seconds: number): void {
  time.value = seconds;
}

export function oceanTime(): number {
  return time.value;
}

let sea: THREE.MeshStandardMaterial | null = null;

/**
 * The sea's material. One for the life of the tab, like the loader's, so a
 * rebuilt board does not recompile it.
 *
 * Its colour is the look's tint: the tones are in the sheet's vertices.
 */
export function seaMaterial(look: BoardLook = currentBoardLook()): THREE.MeshStandardMaterial {
  if (!sea) {
    sea = new THREE.MeshStandardMaterial({
      name: SEA_MATERIAL,
      vertexColors: true,
      flatShading: true,
      metalness: 0,
    });
    sea.onBeforeCompile = (shader) => {
      shader.uniforms.uSeaTime = time;
      shader.uniforms.uSeaLean = lean;
      shader.uniforms.uSeaSky = sky;
      shader.vertexShader =
        oceanUnitGLSL() +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>${LIFT}${FACET_NORMAL}`,
        );
      shader.fragmentShader =
        "uniform vec3 uSeaSky;\nflat varying vec3 vSeaNormal;\n" +
        shader.fragmentShader
          .replace(
            "#include <normal_fragment_begin>",
            "#include <normal_fragment_begin>\n  normal = normalize(vSeaNormal);",
          )
          .replace("#include <opaque_fragment>", `${GLINT}\n#include <opaque_fragment>`);
    };
    sea.customProgramCacheKey = () => "costan-sea";
  }
  applyOceanLook(look);
  return sea;
}

/** Tint the sea for a look. Uniforms only, so a theme switch is free. */
export function applyOceanLook(look: BoardLook = BOARD_LOOKS.light): void {
  lean.value = look.water.lean;
  sky.value.setRGB(...look.water.sky, THREE.LinearSRGBColorSpace);
  if (!sea) return;
  sea.color.setRGB(...look.water.tint, THREE.LinearSRGBColorSpace);
  sea.roughness = look.water.roughness;
}

/**
 * Whether a mesh is the sea. It draws in its own pass over the cached board
 * (`oceanPass.ts`) and takes no part in shadows: the shadow material never sees
 * the swell, and the water is too shallow to shade itself.
 */
export function isSea(mesh: THREE.Mesh): boolean {
  return !Array.isArray(mesh.material) && mesh.material.name === SEA_MATERIAL;
}

/**
 * Take a tile's own water out of it, leaving what stands in the water.
 *
 * Every file passes through here once, as it loads. A no-op for anything that
 * is not a water tile.
 */
export function dressOcean(asset: LoadedAsset): void {
  for (const name of [OCEAN_HULL_MATERIAL, OCEAN_WATER_MATERIAL]) {
    for (const mesh of asset.byMaterial.get(name) ?? []) {
      // The pier is a child of the hull in some exports, so children stay.
      mesh.updateMatrixWorld(true);
      for (const child of [...mesh.children]) asset.scene.attach(child);
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    asset.byMaterial.delete(name);
  }
}
