"""Robber display order and colourways for the meshes in art/robbers.blend."""

SLOTS = ("body", "shade", "detail")
ORDER = [
    "hooded",
    "brigand",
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
#: this, the shipped `Mat_Robber` near-black.
MONOCHROME = {
    "body": (0.080, 0.080, 0.085),
    "shade": (0.045, 0.045, 0.050),
    "detail": (0.140, 0.135, 0.145),
}

#: Design -> chroma id -> the three slot colours.
#:
#: ## What a chroma is
#:
#: A design is a shape (the crystal, the barrel, the tower); a chroma is one
#: colourway of it. A design is bought wearing its `base` chroma and may be
#: upgraded with other chromas; a chroma is not sold on its own.
#:
#: A chroma costs no bytes: the geometry ships once and the three colours are
#: applied at load, as `applyPalette` and seat tints do. A chroma that needs
#: its own mesh is a design.
#:
#: Rules (`test_robber_designs.py` enforces all three):
#:
#: 1. Every design has a `base`, what it is bought wearing.
#: 2. Every chroma fills all three slots.
#: 3. Chromas of one design stay `CHROMA_THRESHOLD` apart in ΔE2000 on the slot
#:    that carries the design, the same threshold the seat palette uses.
#:
#: Ids are lowercase and stable: they form item ids (`robber.shard.verdant`)
#: stored in entitlements, so renaming one is a migration.
CHROMAS = {
    "shard": {
        # Every crystal chroma keeps the same three-value structure (saturated
        # spire, dark rubble, pale small shards) and moves only the hue.
        "base": {
            "body": (0.075, 0.230, 0.330),
            "shade": (0.030, 0.055, 0.075),
            "detail": (0.320, 0.560, 0.640),
        },
        # Green, toward blue rather than yellow, so it stands out on Pasture
        # and Forest.
        "verdant": {
            "body": (0.055, 0.245, 0.150),
            "shade": (0.025, 0.062, 0.042),
            "detail": (0.300, 0.575, 0.400),
        },
        # Pink, rose quartz: the spire keeps a red bias so it does not go lilac,
        # and the pale shards carry more value than chroma.
        "rose": {
            "body": (0.340, 0.085, 0.185),
            "shade": (0.072, 0.028, 0.045),
            "detail": (0.640, 0.370, 0.470),
        },
    },
    "hourglass": {
        "base": {
            "body": (0.400, 0.520, 0.560),
            "shade": (0.055, 0.045, 0.038),
            "detail": (0.620, 0.420, 0.130),
        },
    },
    "brazier": {
        "base": {
            "body": (0.060, 0.058, 0.062),
            "shade": (0.230, 0.055, 0.020),
            "detail": (0.950, 0.420, 0.070),
        },
    },
    "crow": {
        "base": {
            "body": (0.038, 0.036, 0.042),
            "shade": (0.105, 0.062, 0.030),
            "detail": (0.780, 0.520, 0.060),
        },
    },
    "keg": {
        "base": {
            "body": (0.230, 0.115, 0.045),
            "shade": (0.075, 0.045, 0.028),
            "detail": (0.180, 0.185, 0.200),
        },
    },
    "sentinel": {
        "base": {
            "body": (0.230, 0.220, 0.200),
            "shade": (0.070, 0.066, 0.062),
            "detail": (0.330, 0.315, 0.285),
        },
    },
    "brigand": {
        "base": {
            "body": (0.075, 0.105, 0.070),
            "shade": (0.040, 0.032, 0.028),
            "detail": (0.320, 0.055, 0.045),
        },
    },
}

#: The chroma every design is bought wearing.
BASE_CHROMA = "base"

#: The slot a design's identity lives in, so two chromas must differ on it.
#: Shade is near-black on every design and detail is a small accent.
IDENTITY_SLOT = "body"


def chromas(name):
    """Every chroma id for a design, base first."""
    have = CHROMAS.get(name)
    if not have:
        return [BASE_CHROMA]
    return [BASE_CHROMA] + sorted(c for c in have if c != BASE_CHROMA)


def colors(name, chroma=BASE_CHROMA):
    """The three slot colours a design wears in a chroma."""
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
