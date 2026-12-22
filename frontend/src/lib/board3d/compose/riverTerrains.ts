// What each terrain's rivers are made of. A terrain is one entry here: its
// tones, how its banks stand, which of its base tile's props must survive and
// what each of them needs, and which river details suit it. Nothing in an
// entry is a position: the generator finds those (riverPlace.ts), so a base
// tile can change shape, colour or layout without anything here changing.

/** Tones and how often each is used. Neighbouring triangles draw from the list, so list neighbours in colour. */
export type Tones = [material: string, weight: number][];

export interface PropRule {
  /** The base tile's prop node, without its terrain prefix (`conifers`). */
  node: string;
  /**
   * How the node comes apart: `parts` (each tree, each rock; the default),
   * `solids` (a range modelled as overlapping peaks, one per closed solid) or
   * `whole` (a hut and its woodpile move together).
   */
  as?: "parts" | "solids" | "whole";
  /** How many of them the tile must keep, largest first; the build fails if they cannot fit. The rest are filler. */
  keep: number;
  /** Smallest and largest scale. Tried from the largest down. */
  scale: [number, number];
  /** How far it may be turned, in degrees either way: a door still faces the viewer. 180 is any way round. */
  turn: number;
  /** Clear ground between its foot and the water. */
  water: number;
  /** The most the ground may rise and fall under its foot. */
  flat: number;
  /** How much it minds leaving the place the base tile gave it. */
  stay: number;
  /** How many of it are planted for one of each other filler kind (1). */
  share?: number;
  /** Must be seen: not placed behind something taller. */
  sight?: boolean;
  /** Parts of one mass that may run into each other (a range of peaks), written as one mesh. */
  mass?: boolean;
  /** Long rather than round: its distance to the number and to a board corner is measured from its outline. */
  wide?: boolean;
  /** Stays exactly where the base tile has it, or goes. */
  still?: boolean;
  /** It belongs to a pool and goes where the pool goes: floating on it, standing over it, or on its bank. */
  rides?: "float" | "over" | "bank";
  /** Rows of a field: never moved, cut square where the river or a building crosses (riverRows.ts). `cut` is the face of a cut end. */
  cut?: string;
  /** Crowns may overlap to this fraction of their joint reach (a stand of trees). */
  crowd?: number;
}

/** A base tile's still water: read off the tile, and dug again beside the river (riverPool.ts). */
export interface PoolRule {
  /** The base's prop node that holds the water (`pond`; `pool` for pool_01, pool_02...). */
  node: string;
  /** What the new water's parts are called. */
  name: string;
  /** How many the tile keeps (the build fails under this) and the most it digs. */
  keep: number;
  most: number;
  scale: [number, number];
  /** The fewest lattice points under water. */
  least: number;
  /** How much it minds leaving its place, and the most its banks may differ in height. */
  stay: number;
  steep: number;
  deep: Tones;
  edge: Tones;
  bed: Tones;
  /** Bare ground round it, and the share of that row that is bare. */
  collar: Tones;
  muddy: number;
}

export interface RiverTerrain {
  water: {
    /** Half the bed's width, narrowest and widest. */
    width: [number, number];
    /** 0 a lazy line, 1 a wandering one. */
    swing: number;
    /** The least the two east-west rivers move up and down the tile between their mouths; set, it also breaks up long straight reaches on every shape. */
    wander?: number;
    /** How strongly the river keeps to low ground. */
    low: number;
    /** Water tones by how many of a triangle's corners are off the bank: three, two, one, and one on the inside of a bend. */
    deep: Tones;
    mid: Tones;
    edge: Tones;
    shoal: Tones;
    /** The sheet hanging in a fall, and the white water at its foot. */
    fall: string;
    foam: string;
  };
  bed: Tones;
  shingle: Tones;
  bank: {
    /** Height of the first step off the water, and how unevenly it stands (0..1). */
    rise: number;
    rough: number;
    /** The bank takes up the base's own relief between these distances from the water. */
    near: number;
    far: number;
    /** A bank triangle whose normal leans past this (its y) is a cut face. */
    steepNy: number;
    wet: Tones;
    dry: Tones;
    /** Share of dry bank triangles that stay the base's own ground. */
    turf: number;
  };
  margin: { share: number; tones: Tones };
  /** Most shingle bars on one tile. */
  bars: number;
  /**
   * Heights the water steps down by between a spring and its mouth. A tile the
   * river crosses is level: both its mouths meet a neighbour at one height, and
   * the engine may run it either way. It gets rapids instead.
   */
  falls: { source: number[] };
  /** Kit tones (`Kit_stone`) in this terrain's materials: one name, or several to draw from. */
  kit: Record<string, Tones | string>;
  /** The same for the stepping stones alone, where they should stand out from the rocks. */
  fordKit?: Record<string, Tones | string>;
  details: {
    /** Stepping stones where the river runs straight and the banks are low. */
    ford: boolean;
    /** A trunk across the water, on tiles with no ford. */
    log: boolean;
    /** Boulders along the water's edge, on the outside of bends and at falls. */
    rocks: number;
    /** Boulders standing in the stream on a tile the river crosses, the water breaking white round them. */
    rapids: number;
    /** Clumps on the wet margin. */
    reeds: string[];
    reedCount: number;
    spring: boolean;
    /** Lily pads on the river's own slack water, taken from the base tile's (those that ride a pool). */
    pads?: number;
  };
  props: PropRule[];
  pools?: PoolRule;
  /** The triangle budget: filler is planted until it is spent. */
  tris: number;
}

const WATER = {
  deep: [
    ["Mat_River_water_dk", 74],
    ["Mat_River_water", 26],
  ] as Tones,
  mid: [
    ["Mat_River_water_dk", 38],
    ["Mat_River_water", 58],
    ["Mat_Pasture_water", 4],
  ] as Tones,
  edge: [
    ["Mat_River_water", 72],
    ["Mat_River_water_dk", 14],
    ["Mat_Pasture_water", 14],
  ] as Tones,
  shoal: [
    ["Mat_River_water", 45],
    ["Mat_Pasture_water", 55],
  ] as Tones,
  fall: "Mat_Pasture_water",
  foam: "Mat_Mountains_snow",
};
const BED: Tones = [
  ["Mat_River_bed", 80],
  ["Mat_River_shingle", 20],
];

/** Shaded water under trees: a soft earth bank, ferns, a trunk across it, stones where the woodcutter crosses. */
const forest: RiverTerrain = {
  water: { width: [0.17, 0.29], swing: 0.9, wander: 0.85, low: 1, ...WATER },
  bed: BED,
  shingle: [
    ["Mat_River_shingle", 80],
    ["Mat_River_bed", 12],
    ["Mat_Forest_trail", 8],
  ],
  bank: {
    rise: 0.062,
    rough: 0.35,
    near: 0.12,
    far: 0.62,
    steepNy: 0.9,
    // One unbroken band of earth: two close browns, no turf and no stone in it.
    wet: [
      ["Mat_Forest_trail_dk", 62],
      ["Mat_Forest_trail", 38],
    ],
    dry: [
      ["Mat_Forest_trail", 66],
      ["Mat_Forest_trail_dk", 34],
    ],
    turf: 0,
  },
  margin: {
    share: 0.6,
    tones: [
      ["Mat_Forest_trail", 60],
      ["Mat_Forest_trail_dk", 40],
    ],
  },
  bars: 1,
  falls: { source: [] },
  kit: {
    Kit_stone: "Mat_Forest_rock",
    Kit_stone_dk: [
      ["Mat_Forest_rock_moss", 60],
      ["Mat_River_bed", 40],
    ],
    Kit_stone_lt: [
      ["Mat_Forest_rock", 60],
      ["Mat_Forest_rock_moss", 40],
    ],
    Kit_bark: "Mat_Forest_bark",
    Kit_bark_dk: "Mat_Forest_bark_dk",
    Kit_cut: "Mat_Gold_plank",
    Kit_leaf: "Mat_Forest_fern",
    Kit_leaf_dk: "Mat_Forest_shrub",
    Kit_moss: "Mat_Forest_moss",
    Kit_dark: "Mat_Forest_bark_dk",
  },
  fordKit: {
    Kit_stone: "Mat_River_shingle",
    Kit_stone_dk: "Mat_Forest_rock",
    Kit_stone_lt: "Mat_River_shingle",
  },
  details: {
    ford: true,
    log: true,
    rocks: 4,
    rapids: 0,
    reeds: ["fern_a", "reeds_a", "fern_b", "reeds_b"],
    reedCount: 7,
    spring: false,
  },
  props: [
    {
      node: "woodcutter",
      as: "whole",
      keep: 1,
      scale: [0.82, 1],
      turn: 16,
      water: 0.1,
      flat: 0.12,
      stay: 0.5,
      sight: true,
    },
    {
      node: "broadleaf",
      keep: 2,
      scale: [0.85, 1],
      turn: 180,
      water: 0.12,
      flat: 0.2,
      stay: 0.7,
      crowd: 0.72,
    },
    {
      node: "conifers",
      keep: 5,
      scale: [0.8, 1],
      turn: 180,
      water: 0.1,
      flat: 0.25,
      stay: 0.8,
      crowd: 0.66,
      share: 3,
    },
    { node: "deadwood", keep: 0, scale: [0.85, 1], turn: 90, water: 0.06, flat: 0.12, stay: 0.6 },
    { node: "boulders", keep: 0, scale: [0.8, 1], turn: 180, water: 0.05, flat: 0.15, stay: 0.5 },
    {
      node: "undergrowth",
      keep: 1,
      scale: [0.85, 1],
      turn: 180,
      water: 0.05,
      flat: 0.15,
      stay: 0.4,
    },
  ],
  tris: 3600,
};

/** Cold water off the tops: rock banks, a ledge it breaks white over, boulders in the stream, springs under the peaks. */
const mountains: RiverTerrain = {
  water: { width: [0.16, 0.28], swing: 0.6, low: 0.8, ...WATER },
  bed: BED,
  shingle: [
    ["Mat_River_shingle", 40],
    ["Mat_Mountains_scree", 34],
    ["Mat_Mountains_scree_dk", 26],
  ],
  bank: {
    rise: 0.095,
    rough: 0.55,
    near: 0.12,
    far: 0.5,
    steepNy: 0.88,
    wet: [
      ["Mat_Mountains_shale", 46],
      ["Mat_Mountains_rock_dk", 34],
      ["Mat_Mountains_rock_mid", 20],
    ],
    dry: [
      ["Mat_Mountains_scree_dk", 40],
      ["Mat_Mountains_scree", 32],
      ["Mat_Mountains_rock_lit", 28],
    ],
    turf: 0.3,
  },
  margin: {
    share: 0.45,
    tones: [
      ["Mat_Mountains_scree_dk", 36],
      ["Mat_Mountains_moss", 34],
      ["Mat_Mountains_shale", 30],
    ],
  },
  bars: 2,
  falls: { source: [0.055, 0.055, 0.055] },
  kit: {
    Kit_stone: [
      ["Mat_Mountains_rock_mid", 70],
      ["Mat_Mountains_scree_dk", 30],
    ],
    Kit_stone_dk: [
      ["Mat_Mountains_rock_dk", 60],
      ["Mat_Mountains_shale", 40],
    ],
    Kit_stone_lt: [
      ["Mat_Mountains_scree", 55],
      ["Mat_Mountains_rock_lit", 45],
    ],
    Kit_bark: "Mat_Mountains_bark",
    Kit_bark_dk: "Mat_Mountains_bark",
    Kit_cut: "Mat_Gold_timber",
    Kit_leaf: "Mat_Mountains_scrub",
    Kit_leaf_dk: "Mat_Mountains_moss",
    Kit_moss: "Mat_Mountains_moss",
    Kit_dark: "Mat_Mountains_adit",
  },
  details: {
    ford: false,
    log: false,
    rocks: 5,
    rapids: 3,
    reeds: [],
    reedCount: 0,
    spring: true,
  },
  props: [
    {
      node: "mine",
      as: "whole",
      keep: 1,
      scale: [0.72, 1],
      turn: 35,
      water: 0.05,
      flat: 0.25,
      stay: 0.4,
      sight: true,
    },
    {
      node: "massif",
      as: "solids",
      keep: 3,
      scale: [0.55, 1],
      turn: 180,
      water: 0.04,
      flat: 0.6,
      stay: 0.7,
      mass: true,
    },
    {
      node: "slopes",
      keep: 3,
      scale: [0.85, 1],
      turn: 180,
      water: 0.05,
      flat: 0.3,
      stay: 0.5,
      crowd: 0.8,
    },
    { node: "scree", keep: 2, scale: [0.8, 1], turn: 180, water: 0.04, flat: 0.25, stay: 0.4 },
  ],
  tris: 3380,
};

/** A brook through a clay pit: cut clay banks, spoil slumped into the water, brick-pale shingle. */
const hills: RiverTerrain = {
  water: { width: [0.17, 0.27], swing: 0.85, wander: 0.8, low: 0.8, ...WATER },
  bed: BED,
  shingle: [
    ["Mat_River_shingle", 70],
    ["Mat_Hills_path", 30],
  ],
  bank: {
    rise: 0.075,
    rough: 0.45,
    near: 0.12,
    far: 0.55,
    steepNy: 0.9,
    wet: [
      ["Mat_Hills_clay_dk", 40],
      ["Mat_Hills_spoil", 34],
      ["Mat_Hills_clay_wet", 26],
    ],
    dry: [
      ["Mat_Hills_clay_wet", 42],
      ["Mat_Hills_clay_dk", 36],
      ["Mat_Hills_spoil", 22],
    ],
    turf: 0.08,
  },
  margin: {
    share: 0.5,
    tones: [
      ["Mat_Hills_clay_wet", 60],
      ["Mat_Hills_spoil", 40],
    ],
  },
  bars: 1,
  falls: { source: [] },
  kit: {
    Kit_stone: "Mat_Hills_rock",
    Kit_stone_dk: "Mat_Hills_spoil",
    Kit_stone_lt: [
      ["Mat_Hills_rock", 60],
      ["Mat_Hills_path", 40],
    ],
  },
  fordKit: {
    Kit_stone: "Mat_River_shingle",
    Kit_stone_dk: "Mat_Hills_rock",
    Kit_stone_lt: "Mat_River_shingle",
  },
  details: {
    ford: true,
    log: false,
    rocks: 5,
    rapids: 0,
    reeds: [],
    reedCount: 0,
    spring: false,
  },
  props: [
    {
      node: "kiln",
      as: "whole",
      keep: 1,
      scale: [0.8, 1],
      turn: 20,
      water: 0.1,
      flat: 0.2,
      stay: 0.6,
      sight: true,
    },
    {
      node: "dryingshed",
      as: "whole",
      keep: 1,
      scale: [0.8, 1],
      turn: 24,
      water: 0.08,
      flat: 0.2,
      stay: 0.5,
      sight: true,
      wide: true,
    },
    { node: "brickworks", keep: 2, scale: [0.85, 1], turn: 60, water: 0.06, flat: 0.2, stay: 0.5 },
    {
      node: "terrainprops",
      keep: 3,
      scale: [0.8, 1],
      turn: 180,
      water: 0.05,
      flat: 0.3,
      stay: 0.5,
    },
  ],
  tris: 3300,
};

/** A stream through grazing: low muddy banks, reeds, the flock on both sides and the pond where there is room for it. */
const pasture: RiverTerrain = {
  water: { width: [0.17, 0.29], swing: 0.95, wander: 0.85, low: 1, ...WATER },
  bed: BED,
  shingle: [
    ["Mat_River_shingle", 82],
    ["Mat_Pasture_dirt", 18],
  ],
  bank: {
    rise: 0.052,
    rough: 0.3,
    near: 0.12,
    far: 0.6,
    steepNy: 0.9,
    wet: [
      ["Mat_Pasture_mud", 72],
      ["Mat_Pasture_dirt", 28],
    ],
    dry: [
      ["Mat_Pasture_dirt", 56],
      ["Mat_Pasture_mud", 44],
    ],
    turf: 0.06,
  },
  margin: {
    share: 0.6,
    tones: [
      ["Mat_Pasture_mud", 26],
      ["Mat_Pasture_dirt", 30],
      ["Mat_Pasture_grass_dk", 44],
    ],
  },
  bars: 1,
  falls: { source: [] },
  kit: {
    Kit_stone: "Mat_Pasture_stone_dk",
    Kit_stone_dk: "Mat_Mountains_rock_mid",
    Kit_stone_lt: "Mat_Pasture_stone",
    Kit_leaf: "Mat_Pasture_reed",
    Kit_leaf_dk: "Mat_Pasture_hedge",
  },
  fordKit: {
    Kit_stone: "Mat_Pasture_stone",
    Kit_stone_dk: "Mat_Pasture_stone_dk",
    Kit_stone_lt: "Mat_Pasture_stone",
  },
  details: {
    ford: true,
    log: false,
    rocks: 4,
    rapids: 0,
    reeds: ["reeds_a", "reeds_b"],
    reedCount: 8,
    spring: false,
  },
  props: [
    {
      node: "farm",
      keep: 2,
      scale: [0.85, 1],
      turn: 20,
      water: 0.08,
      flat: 0.14,
      stay: 0.6,
      sight: true,
    },
    { node: "sheep", keep: 5, scale: [0.9, 1], turn: 60, water: 0.05, flat: 0.14, stay: 0.45 },
    {
      node: "wall",
      keep: 2,
      scale: [0.9, 1],
      turn: 30,
      water: 0.06,
      flat: 0.12,
      stay: 0.8,
      wide: true,
    },
    { node: "hedge", keep: 3, scale: [0.85, 1], turn: 180, water: 0.06, flat: 0.15, stay: 0.7 },
    {
      node: "pond",
      keep: 0,
      scale: [1, 1],
      turn: 0,
      water: 0.05,
      flat: 1,
      stay: 0,
      rides: "bank",
    },
  ],
  pools: {
    node: "pond",
    name: "pondwater",
    keep: 1,
    most: 1,
    scale: [0.6, 1],
    least: 4,
    stay: 0.7,
    steep: 0.13,
    deep: [
      ["Mat_River_water", 60],
      ["Mat_Pasture_water_dk", 40],
    ],
    edge: [
      ["Mat_Pasture_water", 66],
      ["Mat_River_water", 34],
    ],
    bed: [["Mat_Pasture_mud", 1]],
    collar: [
      ["Mat_Pasture_mud", 58],
      ["Mat_Pasture_dirt", 42],
    ],
    muddy: 0.85,
  },
  tris: 4000,
};

/** A dyke through worked land: ploughed banks, the corn and the furrows cut off square at the edge. */
const fields: RiverTerrain = {
  water: { width: [0.17, 0.27], swing: 0.9, wander: 0.85, low: 0.8, ...WATER },
  bed: BED,
  shingle: [
    ["Mat_River_shingle", 80],
    ["Mat_Fields_track", 20],
  ],
  bank: {
    rise: 0.06,
    rough: 0.3,
    near: 0.12,
    far: 0.55,
    steepNy: 0.9,
    wet: [
      ["Mat_Fields_plough_dk", 68],
      ["Mat_Fields_plough_lt", 32],
    ],
    dry: [
      ["Mat_Fields_plough_lt", 62],
      ["Mat_Fields_plough_dk", 38],
    ],
    turf: 0,
  },
  margin: {
    share: 0.45,
    tones: [
      ["Mat_Fields_plough_lt", 44],
      ["Mat_Fields_track", 34],
      ["Mat_Fields_fallow", 22],
    ],
  },
  bars: 1,
  falls: { source: [] },
  kit: {
    Kit_stone: "Mat_Pasture_stone_dk",
    Kit_stone_dk: "Mat_Mountains_rock_mid",
    Kit_stone_lt: "Mat_Castle_stone",
    Kit_leaf: "Mat_Fields_hedge",
    Kit_leaf_dk: "Mat_Fields_hedge_dk",
  },
  fordKit: {
    Kit_stone: "Mat_River_shingle",
    Kit_stone_dk: "Mat_Pasture_stone_dk",
    Kit_stone_lt: "Mat_River_shingle",
  },
  details: {
    ford: true,
    log: false,
    rocks: 4,
    rapids: 0,
    reeds: ["reeds_a", "reeds_b"],
    reedCount: 6,
    spring: false,
  },
  props: [
    {
      node: "farmstead",
      as: "whole",
      keep: 1,
      scale: [0.8, 1],
      turn: 20,
      water: 0.08,
      flat: 0.16,
      stay: 0.6,
      sight: true,
      wide: true,
    },
    {
      node: "scarecrow",
      as: "whole",
      keep: 1,
      scale: [0.9, 1],
      turn: 20,
      water: 0.08,
      flat: 0.14,
      stay: 0.5,
    },
    { node: "harvest", keep: 2, scale: [0.9, 1], turn: 60, water: 0.06, flat: 0.14, stay: 0.5 },
    { node: "hedgerow", keep: 2, scale: [0.85, 1], turn: 180, water: 0.06, flat: 0.16, stay: 0.7 },
    {
      node: "croprows",
      keep: 14,
      scale: [1, 1],
      turn: 0,
      water: 0.17,
      flat: 1,
      stay: 0,
      cut: "Mat_Fields_sheaf",
    },
  ],
  tris: 4300,
};

/** The estuary: slack water between silt banks under a lip of bog, pools either side, pads on the still reaches. */
const swamp: RiverTerrain = {
  water: { width: [0.19, 0.32], swing: 1, wander: 0.85, low: 1, ...WATER },
  bed: BED,
  shingle: [
    ["Mat_River_shingle", 64],
    ["Mat_Swamp_mud", 36],
  ],
  bank: {
    rise: 0.042,
    rough: 0.35,
    near: 0.1,
    far: 0.6,
    steepNy: 0.9,
    wet: [
      ["Mat_Swamp_mud", 62],
      ["Mat_Swamp_peat", 38],
    ],
    dry: [
      ["Mat_Swamp_mud", 40],
      ["Mat_Swamp_peat", 28],
      ["Mat_Swamp_bog_dk", 32],
    ],
    turf: 0.12,
  },
  margin: {
    share: 0.86,
    tones: [
      ["Mat_Swamp_bog_dk", 46],
      ["Mat_Swamp_mud", 34],
      ["Mat_Swamp_silt_dk", 20],
    ],
  },
  bars: 1,
  falls: { source: [] },
  kit: {
    Kit_stone: "Mat_Swamp_mud",
    Kit_stone_dk: "Mat_Swamp_peat",
    Kit_stone_lt: "Mat_River_bed",
    Kit_bark: "Mat_Swamp_deadwood",
    Kit_bark_dk: "Mat_Swamp_deadwood",
    Kit_cut: "Mat_Swamp_peat",
    Kit_leaf: "Mat_Swamp_sedge",
    Kit_leaf_dk: "Mat_Swamp_reed_dk",
    Kit_moss: "Mat_Swamp_bog_dk",
  },
  details: {
    ford: false,
    log: true,
    rocks: 3,
    rapids: 0,
    reeds: ["reeds_a", "reeds_b"],
    reedCount: 10,
    spring: false,
    pads: 4,
  },
  props: [
    {
      node: "hut",
      as: "whole",
      keep: 0,
      scale: [1, 1],
      turn: 0,
      water: 0.06,
      flat: 1,
      stay: 0,
      rides: "over",
      sight: true,
    },
    {
      node: "punt",
      as: "whole",
      keep: 0,
      scale: [1, 1],
      turn: 0,
      water: 0,
      flat: 1,
      stay: 0,
      rides: "float",
    },
    { node: "lilies", keep: 0, scale: [1, 1], turn: 0, water: 0, flat: 1, stay: 0, rides: "float" },
    { node: "deadwood", keep: 1, scale: [0.85, 1], turn: 90, water: 0.08, flat: 0.2, stay: 0.5 },
    { node: "tussock", keep: 4, scale: [0.85, 1], turn: 60, water: 0.05, flat: 0.2, stay: 0.5 },
    { node: "sedge", keep: 4, scale: [0.9, 1], turn: 60, water: 0.04, flat: 0.2, stay: 0.5 },
    { node: "reedfringe", keep: 0, scale: [1, 1], turn: 60, water: 0.04, flat: 0.2, stay: 0.5 },
  ],
  pools: {
    node: "pool",
    name: "backwater",
    keep: 2,
    most: 3,
    scale: [0.7, 1],
    least: 3,
    stay: 0.7,
    steep: 0.16,
    deep: [
      ["Mat_Swamp_pool", 70],
      ["Mat_River_water_dk", 30],
    ],
    edge: [
      ["Mat_River_water", 52],
      ["Mat_Swamp_pool", 48],
    ],
    bed: [["Mat_Swamp_mud", 1]],
    collar: [
      ["Mat_Swamp_mud", 60],
      ["Mat_Swamp_bog_dk", 40],
    ],
    muddy: 0.8,
  },
  tris: 3000,
};

export const RIVER_TERRAINS: Record<string, RiverTerrain> = {
  forest,
  mountains,
  hills,
  pasture,
  fields,
  swamp,
};
