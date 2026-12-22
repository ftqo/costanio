// The robber skins this client can draw, keyed by catalog id.
//
// This table, the row in cosmetics/catalog.go and the model under
// public/models/robbers/ must agree; `robbers.assets.test.ts` checks them.
// The designs come from art/robbers.blend via make robber-skins.
//
// A design is a shape; a chroma is one colourway of it. A chroma names the
// same file and carries six colours, one per slot, so it adds no download.
// Colours are linear RGB, as in the glb's baseColorFactor and palette.json, so
// they are assigned without conversion. Keep these in sync with
// `robber_designs.CHROMAS`.

/**
 * The material slots of a skin, in the order of `robber_designs.SLOTS`.
 *
 * `light` is the lit neighbour of `body` and `trim` the neighbour of `shade`,
 * so adjoining planes differ in tone. `detail` is the design's second colour
 * and `accent` the small bright one.
 */
export type RobberSlot = "body" | "shade" | "detail" | "light" | "trim" | "accent";

export interface RobberSkin {
  file: string;
  label: string;
  /** Per-slot override, linear RGB. Absent = the colour baked into the file. */
  colors?: Record<RobberSlot, [number, number, number]>;
}

export const ROBBERS: Record<string, RobberSkin> = {
  "robber.brigand": { file: "robbers/brigand.glb", label: "Brigand" },
  "robber.sentinel": { file: "robbers/sentinel.glb", label: "Sentinel" },
  "robber.cutpurse": { file: "robbers/cutpurse.glb", label: "Cutpurse" },
  "robber.keg": { file: "robbers/keg.glb", label: "Keg" },
  "robber.crow": { file: "robbers/crow.glb", label: "Crow" },
  "robber.hourglass": { file: "robbers/hourglass.glb", label: "Hourglass" },
  "robber.brazier": { file: "robbers/brazier.glb", label: "Brazier" },
  "robber.shard": { file: "robbers/shard.glb", label: "Crystal" },
  "robber.shard.rose": {
    file: "robbers/shard.glb",
    label: "Crystal Rose",
    colors: {
      body: [0.345, 0.07, 0.175],
      shade: [0.062, 0.024, 0.038],
      detail: [0.69, 0.39, 0.49],
      light: [0.52, 0.15, 0.29],
      trim: [0.105, 0.052, 0.07],
      accent: [0.88, 0.69, 0.74],
    },
  },
  "robber.shard.verdant": {
    file: "robbers/shard.glb",
    label: "Crystal Verdant",
    colors: {
      body: [0.04, 0.235, 0.135],
      shade: [0.02, 0.052, 0.036],
      detail: [0.31, 0.6, 0.42],
      light: [0.085, 0.385, 0.225],
      trim: [0.05, 0.092, 0.07],
      accent: [0.62, 0.85, 0.68],
    },
  },
};

/** Material names the skins ship with, one per slot. */
export const ROBBER_MATERIAL = {
  body: "Mat_RobberSkin_Body",
  shade: "Mat_RobberSkin_Shade",
  detail: "Mat_RobberSkin_Detail",
  light: "Mat_RobberSkin_Light",
  trim: "Mat_RobberSkin_Trim",
  accent: "Mat_RobberSkin_Accent",
} as const satisfies Record<RobberSlot, string>;
