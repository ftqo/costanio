"""Robber display order and colourways for the meshes in art/robbers.blend."""

#: Slot order in every skin's mesh. Six rather than one per part, so neighbouring
#: planes can differ in tone: `light` is the lit neighbour of `body`, `trim` the
#: neighbour of `shade`, `detail` the design's second colour and `accent` the
#: small bright one.
SLOTS = ("body", "shade", "detail", "light", "trim", "accent")
#: What the designs that do not ship are authored in.
PROTOTYPE_SLOTS = SLOTS[:3]
ORDER = [
    "hooded",
    "brigand",
    "cutpurse",
    "wraith",
    "sentinel",
    "menhir",
    "cairn",
    "keg",
    "lantern",
    "swagbag",
    "bruin",
    "skullpost",
    "anvil",
    "toadstool",
    "crow",
    "hourglass",
    "brazier",
    "shard",
    "padlock",
    "scarecrow",
    "ashcone",
]

#: The colour a design wears, per slot, as linear RGB (Blender's Base Color and
#: `palette.json` are both linear). A design absent from `CHROMAS` falls back to
#: this near-black.
MONOCHROME = {
    "body": (0.080, 0.080, 0.085),
    "shade": (0.045, 0.045, 0.050),
    "detail": (0.140, 0.135, 0.145),
    "light": (0.180, 0.178, 0.195),
    "trim": (0.060, 0.058, 0.062),
    "accent": (0.300, 0.290, 0.290),
}

#: Design -> chroma id -> the slot colours.
#:
#: ## What a chroma is
#:
#: A design is a shape (the crystal, the barrel, the tower); a chroma is one
#: colourway of it. A design is bought wearing its `base` chroma and may be
#: upgraded with other chromas; a chroma is not sold on its own.
#:
#: A chroma costs no bytes: the geometry ships once and the six colours are
#: applied at load, as `applyPalette` and seat tints do. A chroma that needs
#: its own mesh is a design.
#:
#: Rules (`test_robber_designs.py` enforces all three):
#:
#: 1. Every design has a `base`, what it is bought wearing.
#: 2. Every chroma fills all six slots.
#: 3. Chromas of one design stay `CHROMA_THRESHOLD` apart in ΔE2000 on the slot
#:    that carries the design, the same threshold the seat palette uses.
#:
#: Ids are lowercase and stable: they form item ids (`robber.shard.verdant`)
#: stored in entitlements, so renaming one is a migration.
CHROMAS = {
    "shard": {
        # Every crystal chroma keeps the same value structure (saturated spire,
        # dark rock, pale small shards) and moves only the hue.
        "base": {
            "body": (0.060, 0.225, 0.340),
            "shade": (0.026, 0.048, 0.068),
            "detail": (0.330, 0.590, 0.660),
            "light": (0.120, 0.370, 0.500),
            "trim": (0.060, 0.085, 0.105),
            "accent": (0.640, 0.840, 0.860),
        },
        # Green, toward blue rather than yellow, so it stands out on Pasture
        # and Forest.
        "verdant": {
            "body": (0.040, 0.235, 0.135),
            "shade": (0.020, 0.052, 0.036),
            "detail": (0.310, 0.600, 0.420),
            "light": (0.085, 0.385, 0.225),
            "trim": (0.050, 0.092, 0.070),
            "accent": (0.620, 0.850, 0.680),
        },
        # Pink, rose quartz: the spire keeps a red bias so it does not go lilac,
        # and the pale shards carry more value than chroma.
        "rose": {
            "body": (0.345, 0.070, 0.175),
            "shade": (0.062, 0.024, 0.038),
            "detail": (0.690, 0.390, 0.490),
            "light": (0.520, 0.150, 0.290),
            "trim": (0.105, 0.052, 0.070),
            "accent": (0.880, 0.690, 0.740),
        },
    },
    "hourglass": {
        # Pale glass over gold sand, in a dark timber frame.
        "base": {
            "body": (0.400, 0.520, 0.560),
            "shade": (0.085, 0.050, 0.036),
            "detail": (0.620, 0.370, 0.075),
            "light": (0.610, 0.720, 0.740),
            "trim": (0.205, 0.112, 0.060),
            "accent": (0.840, 0.590, 0.190),
        },
    },
    "brazier": {
        # Shade is the outer flame here, not a shadow.
        "base": {
            "body": (0.085, 0.083, 0.096),
            "shade": (0.420, 0.058, 0.016),
            "detail": (0.900, 0.270, 0.030),
            "light": (0.195, 0.195, 0.225),
            "trim": (0.030, 0.026, 0.028),
            "accent": (1.000, 0.660, 0.120),
        },
    },
    "crow": {
        # Blue sheen in the feathers, so the bird is not a black hole.
        "base": {
            "body": (0.046, 0.050, 0.078),
            "shade": (0.115, 0.072, 0.045),
            "detail": (0.780, 0.470, 0.045),
            "light": (0.150, 0.205, 0.335),
            "trim": (0.215, 0.138, 0.085),
            "accent": (0.500, 0.365, 0.235),
        },
    },
    "keg": {
        "base": {
            "body": (0.340, 0.160, 0.058),
            "shade": (0.028, 0.017, 0.013),
            "detail": (0.180, 0.190, 0.215),
            "light": (0.520, 0.285, 0.115),
            "trim": (0.215, 0.098, 0.040),
            "accent": (0.940, 0.580, 0.090),
        },
    },
    "sentinel": {
        "base": {
            "body": (0.300, 0.290, 0.278),
            "shade": (0.130, 0.127, 0.132),
            "detail": (0.560, 0.525, 0.450),
            "light": (0.430, 0.410, 0.375),
            "trim": (0.018, 0.016, 0.018),
            "accent": (0.980, 0.480, 0.060),
        },
    },
    "cutpurse": {
        # Charcoal cloak, red scarf, a tan sack and a pale blade.
        "base": {
            "body": (0.110, 0.110, 0.140),
            "shade": (0.030, 0.030, 0.040),
            "detail": (0.600, 0.040, 0.030),
            "light": (0.240, 0.240, 0.300),
            "trim": (0.450, 0.300, 0.155),
            "accent": (0.860, 0.800, 0.620),
        },
    },
    "brigand": {
        # Bottle green coat, dark leather, red plume and kerchief, brass.
        "base": {
            "body": (0.070, 0.185, 0.098),
            "shade": (0.055, 0.036, 0.028),
            "detail": (0.560, 0.045, 0.032),
            "light": (0.165, 0.330, 0.155),
            "trim": (0.185, 0.095, 0.048),
            "accent": (0.690, 0.430, 0.170),
        },
    },
}

#: The chroma every design is bought wearing.
BASE_CHROMA = "base"

#: The slot a design's identity lives in, so two chromas must differ on it.
#: The others are small, or near-black on most designs.
IDENTITY_SLOT = "body"


def chromas(name):
    """Every chroma id for a design, base first."""
    have = CHROMAS.get(name)
    if not have:
        return [BASE_CHROMA]
    return [BASE_CHROMA] + sorted(c for c in have if c != BASE_CHROMA)


def colors(name, chroma=BASE_CHROMA):
    """The slot colours a design wears in a chroma."""
    have = CHROMAS.get(name)
    if not have:
        return MONOCHROME
    return have.get(chroma) or have[BASE_CHROMA]


def is_colored(name):
    """True for a design that carries its own palette rather than the black."""
    return name in CHROMAS


def item_id(name, chroma=BASE_CHROMA):
    """The catalog id for a design in a chroma.

    `robber.shard` is the design (bought, arrives in its base chroma) and
    `robber.shard.verdant` is an upgrade to it. The shape mirrors
    `cosmetics.Item.ID` ("<slot>.<name>"), with the chroma as a third segment.
    """
    return f"robber.{name}" if chroma == BASE_CHROMA else f"robber.{name}.{chroma}"
