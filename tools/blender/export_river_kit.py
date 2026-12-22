"""Export the river kit: the stones, reeds and timber the river generator sets out.

    blender --background --factory-startup --python tools/blender/export_river_kit.py

Reads `art/rivers/kit.blend` and writes `art/rivers/kit.glb`. Nothing here
ships: it is an input of `frontend/scripts/compose-tiles.ts`, like
`art/trade/parts/`, so it is not in `naming.TERRAIN_TO_RESOURCE` and never
reaches the manifest.

One object per detail, `Kit_<name>`, standing on its own origin (z 0 is the
ground line; +x is downstream for the spring and along the trunk for the log).
Where the object is parked in the blend does not matter: it is exported at its
origin. A `Kit_<tone>` material is a placeholder each terrain maps to its own
(`riverTerrains.ts`); `Kit_swatch` carries the river's own materials.
"""

import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import export_assets  # noqa: E402

SOURCE = os.path.join(export_assets.REPO, "art", "rivers", "kit.blend")
OUT = os.path.join(export_assets.REPO, "art", "rivers", "kit.glb")


def main():
    bpy.ops.wm.open_mainfile(filepath=SOURCE)
    root = bpy.data.objects["River_Kit"]
    parts = sorted((o for o in root.children if o.type == "MESH"), key=lambda o: o.name)
    for obj in parts:
        if not obj.name.startswith("Kit_"):
            raise SystemExit(f"RIVER_KIT {obj.name}: a kit part is named Kit_<name>")
        obj.location = Vector((0, 0, 0))
    export_assets.export_glb([root] + parts, OUT, staged=False)
    print("RIVER_KIT", len(parts), "parts")


main()
