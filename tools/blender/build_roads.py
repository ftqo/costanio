"""Build the road of each piece set into its .blend, replacing what is there.

    blender --background --factory-startup --python tools/blender/build_roads.py

A road is something to travel on, in the manner of its set's buildings: a
cobbled street for the stock set, a railed boardwalk for Pagoda, a
stepping-stone path for Toadstool. Classic keeps its plain bar.

Every design is written in one frame: x along the edge, y across, z up from the
ground. It must stay inside HALF_LENGTH and HALF_WIDTH (a camel straddles the
road, see MODULE_SCALE.camel in pieceArt.ts) and under TOP. The seat colour is
the body, so most of what faces up has to be body.
"""

import math
import os
import random
import sys

import bpy
from mathutils import Matrix, Vector

HALF_LENGTH = 0.915
#: The stock road shares its slot with the Rivers bridge, and `bridgeArt.test.ts`
#: holds the two to one length and the road to this height.
STOCK_HALF_LENGTH = 0.98
STOCK_TOP = 0.16
HALF_WIDTH = 0.125
TOP = 0.2
GROUND = 0.25

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "art")


class Mesh:
    """Faces per seat slot, as closed prisms."""

    def __init__(self):
        self.parts = {"Body": ([], []), "Shade": ([], []), "Detail": ([], [])}

    def prism(self, slot, ring, z0, z1, inset=0.0, tilt=(0.0, 0.0)):
        """A counter-clockwise (x, y) ring raised from z0 to z1, its top drawn
        in by `inset` and leaned by `tilt` (rise per unit x and y)."""
        verts, faces = self.parts[slot]
        n, base = len(ring), len(verts)
        cx, cy = sum(p[0] for p in ring) / n, sum(p[1] for p in ring) / n
        verts += [(x, y, z0) for x, y in ring]
        for x, y in ring:
            dx, dy = x - cx, y - cy
            k = 1.0 - inset / max(math.hypot(dx, dy), 1e-6)
            verts.append((cx + dx * k, cy + dy * k, z1 + dx * tilt[0] + dy * tilt[1]))
        faces.append([base + i for i in reversed(range(n))])
        faces.append([base + n + i for i in range(n)])
        for i in range(n):
            j = (i + 1) % n
            faces.append([base + i, base + j, base + n + j, base + n + i])

    def box(self, slot, x0, x1, y0, y1, z0, z1, **kw):
        self.prism(slot, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, **kw)


def street():
    """Cobbles in staggered courses between two low kerbs."""
    m, rng = Mesh(), random.Random(4)
    m.box("Shade", -STOCK_HALF_LENGTH, STOCK_HALF_LENGTH, -0.112, 0.112, 0.0, 0.07)
    n = 6
    step = 2 * STOCK_HALF_LENGTH / n
    for side in (-1, 1):
        for i in range(n):
            x = -STOCK_HALF_LENGTH + i * step
            y = sorted((side * 0.1, side * HALF_WIDTH))
            m.box("Shade", x + 0.004, x + step - 0.004, y[0], y[1], 0.0, 0.088, inset=0.006)
    courses = 11
    step = 2 * STOCK_HALF_LENGTH / courses
    for i in range(courses):
        x0, x1 = -STOCK_HALF_LENGTH + i * step + 0.007, -STOCK_HALF_LENGTH + (i + 1) * step - 0.007
        split = (-0.026, 0.026)[i % 2] + rng.uniform(-0.008, 0.008)
        for y0, y1 in ((-0.094, split - 0.006), (split + 0.006, 0.094)):
            # The crown of the road: each stone falls away to its own side.
            lean = (rng.uniform(-0.1, 0.1), -0.22 if y0 > -0.05 else 0.22)
            m.box("Body", x0, x1, y0, y1, 0.05, rng.uniform(0.122, 0.136), inset=0.011, tilt=lean)
    top = max(v[2] for verts, _ in m.parts.values() for v in verts)
    for verts, _ in m.parts.values():
        verts[:] = [(x, y, z * STOCK_TOP / top) for x, y, z in verts]
    return m


def boardwalk():
    """Planks on two bearers, with a low rail down each side. Flat, because an
    arch is what tells the Rivers bridge from a road."""
    m, rng = Mesh(), random.Random(7)
    deck, rail = 0.082, 0.152
    for side in (-1, 1):
        y = side * 0.108
        m.box("Shade", -HALF_LENGTH, HALF_LENGTH, side * 0.07 - 0.018, side * 0.07 + 0.018, 0.0, deck - 0.02)
        m.box("Body", -HALF_LENGTH + 0.02, HALF_LENGTH - 0.02, y - 0.011, y + 0.011, rail - 0.02, rail)
        for i in range(7):
            x = (HALF_LENGTH - 0.018) * (i / 3 - 1)
            m.box("Shade", x - 0.018, x + 0.018, y - 0.016, y + 0.016, 0.0, rail + 0.014)
    planks = 15
    step = 2 * HALF_LENGTH / planks
    for i in range(planks):
        x = -HALF_LENGTH + (i + 0.5) * step
        w, z = 0.092 - rng.uniform(0.0, 0.008), deck + rng.uniform(-0.005, 0.005)
        lean = (rng.uniform(-0.07, 0.07), 0.0)
        m.box("Body", x - step / 2 + 0.006, x + step / 2 - 0.006, -w, w, z - 0.022, z, tilt=lean)
    return m


def stepping_stones():
    """Broad flat stones bedded in a worn track, with mushrooms at its edge."""
    m, rng = Mesh(), random.Random(11)
    n = 12
    xs = [-HALF_LENGTH + i * 2 * HALF_LENGTH / n for i in range(n + 1)]
    low = [-(0.098 + rng.uniform(0.0, 0.022)) for _ in xs]
    high = [0.098 + rng.uniform(0.0, 0.022) for _ in xs]
    for i in range(n):
        ring = [(xs[i], low[i]), (xs[i + 1], low[i + 1]), (xs[i + 1], high[i + 1]), (xs[i], high[i])]
        m.prism("Shade", ring, 0.0, 0.045)
    stones = 8
    step = 2 * HALF_LENGTH / stones
    for i in range(stones):
        cx, cy = -HALF_LENGTH + (i + 0.5) * step, (-0.012, 0.012)[i % 2]
        ring = []
        for k in range(7):
            a = math.tau * k / 7 + rng.uniform(-0.16, 0.16) + i
            ring.append((cx + math.cos(a) * 0.112, cy + math.sin(a) * rng.uniform(0.088, 0.1)))
        lean = (rng.uniform(-0.08, 0.08), rng.uniform(-0.1, 0.1))
        m.prism("Body", ring, 0.03, rng.uniform(0.066, 0.078), inset=0.007, tilt=lean)
    for x, y, k in ((-0.686, 0.088, 1.0), (0.0, -0.09, 0.85), (0.457, 0.088, 0.95)):
        unit = [(math.cos(math.tau * i / 6), math.sin(math.tau * i / 6)) for i in range(6)]
        m.prism("Detail", [(x + c * 0.015 * k, y + d * 0.015 * k) for c, d in unit], 0.04, 0.115 * k)
        m.prism("Body", [(x + c * 0.034 * k, y + d * 0.034 * k) for c, d in unit], 0.108 * k, 0.15 * k, inset=0.02 * k)
    return m


#: Which .blend wears which road, and the bearing each copy lies along: the
#: stock set is modelled in place on two showcase edges (see TURNS in anchors.py).
SETS = {
    "pieces.blend": (street, {"Road_A": math.pi / 6, "Road_B": -math.pi / 6}),
    "pieces/pagoda.blend": (boardwalk, {"Road_A": 0.0, "Road_B": 0.0}),
    "pieces/toadstool.blend": (stepping_stones, {"Road_A": 0.0, "Road_B": 0.0}),
}


def check(name, mesh):
    half = STOCK_HALF_LENGTH if name.endswith("pieces.blend") else HALF_LENGTH
    for verts, _ in mesh.parts.values():
        for x, y, z in verts:
            inside = abs(x) <= half + 1e-6 and abs(y) <= HALF_WIDTH + 1e-6
            if not inside or not -1e-6 <= z <= TOP + 1e-6:
                sys.exit(f"{name}: a vertex at ({x:.3f}, {y:.3f}, {z:.3f}) leaves the road's envelope")


def build(path, design, bearings):
    bpy.ops.wm.open_mainfile(filepath=path)
    mesh = design()
    check(path, mesh)
    for prefix, bearing in bearings.items():
        old = [o for o in bpy.data.objects if o.name.startswith(prefix + "_")]
        corners = [o.matrix_world @ Vector(c) for o in old for c in o.bound_box]
        centre = [(min(c[i] for c in corners) + max(c[i] for c in corners)) / 2 for i in (0, 1)]
        origin, collection = old[0].matrix_world.copy(), old[0].users_collection[0]
        for o in old:
            bpy.data.objects.remove(o, do_unlink=True)
        place = Matrix.Translation((centre[0], centre[1], GROUND)) @ Matrix.Rotation(bearing, 4, "Z")
        for slot, (verts, faces) in mesh.parts.items():
            if not verts:
                continue
            suffix = {"Body": "wall", "Shade": "roof", "Detail": "trim"}[slot]
            data = bpy.data.meshes.new(f"{prefix}_{suffix}")
            to_local = origin.inverted() @ place
            data.from_pydata([to_local @ Vector(v) for v in verts], [], faces)
            data.materials.append(bpy.data.materials[f"Seat_{slot}"])
            obj = bpy.data.objects.new(f"{prefix}_{suffix}", data)
            obj.matrix_world = origin
            collection.objects.link(obj)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
    print("built", os.path.basename(path), sum(len(f) - 2 for _, fs in mesh.parts.values() for f in fs), "triangles")


for file, (design, bearings) in SETS.items():
    build(os.path.normpath(os.path.join(ART, file)), design, bearings)
