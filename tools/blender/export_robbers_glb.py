"""Export art/robbers.blend for the dev shot rig or ship individual skins.

    blender -b --factory-startup -P tools/blender/export_robbers_glb.py
    make robber-skins

The dev file contains overlapping designs selected by node prefix. Shipping
files carry one base mesh each. The client applies chromas at load time.
"""

import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import assetmeta  # noqa: E402
import robber_assets as br  # noqa: E402
import robber_designs as rd  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(REPO, "frontend", "public", "models", "robbers.glb")


def export(path, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        # Flat-shaded pieces: no UVs, tangents or animation to carry.
        export_normals=True,
        export_texcoords=False,
        export_tangents=False,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )
    # Drop the exporter's signature (see assetmeta).
    assetmeta.strip_path(path)
    print(f"WROTE {path}: {len(objects)} pieces")


def main():
    if "--skins" in sys.argv:
        for name in sorted(rd.CHROMAS):
            obj = br.place(name)
            # The loader identifies chroma slots by the shipping material names.
            obj.name = "Robber_" + name
            materials = obj.data.materials
            original = [m.name for m in materials]
            for mat, slot in zip(materials, rd.SLOTS):
                mat.name = "Mat_RobberSkin_" + slot.capitalize()
            export(os.path.join(os.path.dirname(OUT), "robbers", name + ".glb"), [obj])
            for mat, old_name in zip(materials, original):
                mat.name = old_name
    else:
        export(OUT, [
            br.place(name, chroma=chroma)
            for name in ["classic"] + rd.ORDER
            for chroma in rd.chromas(name)
        ])


if __name__ == "__main__":
    main()
