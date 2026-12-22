"""Load the authored robber meshes and finish swatches for export and review."""

import os
from functools import cache

import bpy

import robber_designs as rd

SOURCE = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../art/robbers.blend"))
FINISHES = ("matte", "chrome", "pitch", "clay", "glass")


@cache
def sources():
    # Append without linking the display grid into the board scene.
    names = ["Robber_" + name for name in ["classic"] + rd.ORDER]
    names.extend("Robber_classic_" + f for f in FINISHES if f != "matte")
    with bpy.data.libraries.load(SOURCE) as (library, target):
        missing = set(names) - set(library.objects)
        if missing:
            raise ValueError(f"Missing from {SOURCE}: {sorted(missing)}")
        target.objects = names.copy()
    # Free the original names for the nodes in the individual store files.
    for obj in target.objects:
        obj.name = "Source_" + obj.name
    return dict(zip(names, target.objects))


def material(name, spec):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    r, g, b = spec["color"]
    bsdf.inputs["Base Color"].default_value = (r, g, b, 1.0)
    bsdf.inputs["Metallic"].default_value = spec["metallic"]
    bsdf.inputs["Roughness"].default_value = spec["roughness"]
    return mat


def node_name(design, chroma=rd.BASE_CHROMA):
    """Name of a preview node in the combined glTF.

    Double underscore before the chroma, so a name works as a prefix without
    matching its own variants (`thumbnail.ts` selects by node-name prefix).
    """
    return f"Robber_{design}__{chroma}"


def place(name, finish="matte", chroma=rd.BASE_CHROMA):
    source = sources()["Robber_" + name]
    mesh = source.data.copy()
    slots = tuple(mat.name.split(".")[0].split("_")[-1].lower() for mat in mesh.materials)
    if slots not in (rd.SLOTS, rd.PROTOTYPE_SLOTS):
        raise ValueError(f"{name} needs its slots in the order {rd.SLOTS}")
    if finish != "matte":
        swatch = sources()["Robber_classic_" + finish]
        # A swatch has the three prototype materials. Light, trim and accent wear
        # those of body, shade and detail, their neighbours in tone.
        finishes = swatch.data.materials
        for i in range(len(mesh.materials)):
            mesh.materials[i] = finishes[i % len(finishes)]
    elif chroma != rd.BASE_CHROMA:
        for i, slot in enumerate(rd.SLOTS):
            mesh.materials[i] = material(
                f"Robber_{name}_{chroma}_{slot.capitalize()}",
                {"color": rd.colors(name, chroma)[slot], "metallic": 0.0, "roughness": 0.88},
            )
    obj = bpy.data.objects.new(node_name(name, chroma), mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj
