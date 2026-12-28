"""Blender 4.5 LTS: Full-Suite Cycles Path-Traced Global Illumination & Floor Contact AO Baker
for Room 2 (Kids' Sculptural Suite).

Imports all 4 sculpted GLBs (feature wall + archway, twin-ring ceiling + alcove S-ribbons,
hero furniture + botanical planters, and drapes) alongside structural room walls, then bakes:
- src/kids/assets/kids-floor-bounce.jpg (512x840 indirect morning daylight + warm bounce across oak floor & rugs)
- src/kids/assets/kids-floor-ao.jpg     (512x840 tight velvety Cycles contact occlusion grounding every piece)
- src/kids/assets/kids-south-bounce.jpg (512x300 soft indirect daylight gradient on South media & entry wall)
"""
import math
from pathlib import Path
import bpy
import bmesh
import mathutils as mu
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "src" / "kids" / "assets"

SUITE_W = 5.60
SUITE_D = 9.20
CEIL_H = 3.30


def v3(x, z_three, y_up):
    return mu.Vector((x, -z_three, y_up))


def add_box(col, name, x0, x1, z0, z1, y0, y1, mat):
    bm = bmesh.new()
    cx, cz, cy = (x0 + x1) * 0.5, (z0 + z1) * 0.5, (y0 + y1) * 0.5
    m = mu.Matrix.Translation(v3(cx, cz, cy)) @ mu.Matrix.Diagonal((abs(x1 - x0), abs(z1 - z0), abs(y1 - y0), 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


def make_diffuse_mat(name, rgba, rough=0.82):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = rough
    return mat


def make_emissive_mat(name, rgba, strength):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = rgba
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return mat


def setup_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    col = scene.collection
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 36
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 3
    scene.cycles.sample_clamp_indirect = 6.0

    # Import all 4 sculpted Kids' Suite GLBs
    for name in ("kids-feature-wall.glb", "kids-ceiling.glb", "kids-furniture.glb", "kids-drapes.glb"):
        p = ASSETS / name
        if p.exists():
            bpy.ops.import_scene.gltf(filepath=str(p))

    mat_plaster = make_diffuse_mat("GI_Plaster", (0.86, 0.82, 0.76, 1.0), 0.85)
    mat_wood = make_diffuse_mat("GI_Walnut", (0.30, 0.19, 0.12, 1.0), 0.75)
    mat_oak = make_diffuse_mat("GI_Oak", (0.72, 0.58, 0.41, 1.0), 0.65)
    mat_fabric = make_diffuse_mat("GI_Fabric", (0.82, 0.78, 0.72, 1.0), 0.92)
    mat_dark = make_diffuse_mat("GI_Dark", (0.20, 0.22, 0.19, 1.0), 0.90)
    mat_led = make_emissive_mat("GI_Led", (1.0, 0.72, 0.36, 1.0), 14.0)

    # Assign physically representative bounce albedos to imported meshes
    for obj in list(scene.objects):
        if obj.type != "MESH":
            continue
        nm = obj.name
        obj.data.materials.clear()
        if "LED" in nm or "Lamp_Glass" in nm:
            obj.data.materials.append(mat_led)
        elif "Timber" in nm or "Walnut" in nm or "Trunk" in nm or "Foliage" in nm:
            obj.data.materials.append(mat_wood)
        elif "Drapes_Sheer" in nm or "GlassTable" in nm or "GlassFrame" in nm:
            # Don't block incoming window daylight bounce with sheer plane
            obj.hide_render = True
        elif "Drapes_Outer" in nm:
            obj.data.materials.append(mat_dark)
        elif "WoodVault" in nm or "OuterDrum" in nm:
            obj.data.materials.append(mat_oak)
        elif "Bed" in nm or "Pouf" in nm or "Armchair" in nm:
            obj.data.materials.append(mat_fabric)
        else:
            obj.data.materials.append(mat_plaster)

    # Structural enclosure walls + wardrobe block + floor
    add_box(col, "GI_WestWall", -0.20, 0.00, 0.00, SUITE_D, 0.00, CEIL_H, mat_plaster)
    add_box(col, "GI_NorthWall", 0.00, SUITE_W, -0.20, 0.00, 0.00, CEIL_H, mat_wood)
    add_box(col, "GI_SouthWall", 0.00, SUITE_W, SUITE_D, SUITE_D + 0.20, 0.00, CEIL_H, mat_plaster)
    add_box(col, "GI_EastPierN", SUITE_W, SUITE_W + 0.20, 0.00, 0.35, 0.00, CEIL_H, mat_plaster)
    add_box(col, "GI_EastPierM", SUITE_W, SUITE_W + 0.20, 3.10, 3.95, 0.00, CEIL_H, mat_plaster)
    add_box(col, "GI_EastPierS", SUITE_W, SUITE_W + 0.20, 8.75, SUITE_D, 0.00, CEIL_H, mat_plaster)
    add_box(col, "GI_WardrobeBlock", 0.00, 0.60, 0.28, 3.12, 0.00, 3.10, mat_wood)
    add_box(col, "GI_FloorBase", -0.1, SUITE_W + 0.1, -0.1, SUITE_D + 0.1, -0.1, 0.00, mat_oak)

    # Soft sunlit morning sky world
    world = bpy.data.worlds.new("GI_World")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (1.0, 0.96, 0.90, 1.0)
    bg.inputs["Strength"].default_value = 2.8
    scene.world = world

    # Physical East Window Area Lights (Main bedroom + Alcove)
    for nm, zc, w_z, power in (("MainWinLight", 6.35, 4.70, 580.0), ("AlcoveWinLight", 1.72, 2.70, 320.0)):
        ld = bpy.data.lights.new(nm, type="AREA")
        ld.shape = "RECTANGLE"
        ld.size = w_z
        ld.size_y = 3.05
        ld.energy = power
        ld.color = (1.0, 0.96, 0.89)
        lo = bpy.data.objects.new(nm, ld)
        lo.location = v3(SUITE_W + 0.22, zc, 1.62)
        # Point -X (westward into the room)
        lo.rotation_euler = (0.0, math.radians(90), 0.0)
        col.objects.link(lo)

    # Diagonal morning sun beam streaming across the oak planks from East
    sd = bpy.data.lights.new("MorningSun", type="SUN")
    sd.energy = 3.8
    sd.angle = math.radians(5.5)
    sd.color = (1.0, 0.93, 0.82)
    so = bpy.data.objects.new("MorningSun", sd)
    so.rotation_euler = (math.radians(16), math.radians(58), math.radians(12))
    col.objects.link(so)

    return scene, col


def make_receiver(col, name, origin, u_vec, v_vec, flip=False):
    uv = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    verts = [origin + u * u_vec + v * v_vec for u, v in uv]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], [(0, 3, 2, 1) if flip else (0, 1, 2, 3)])
    layer = mesh.uv_layers.new(name="UVMap")
    for loop in mesh.loops:
        layer.data[loop.index].uv = uv[loop.vertex_index]
    obj = bpy.data.objects.new(name, mesh)
    mat = bpy.data.materials.new(name + "_Mat")
    mat.use_nodes = True
    obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj


def bake_pass(obj, bake_type, pass_filter, w, h, out_path, scale=1.0, blur=1.6, clamp_lo=0.0):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    im = bpy.data.images.new(obj.name + "_" + bake_type, w, h, alpha=False, float_buffer=True)
    im.colorspace_settings.name = "Non-Color"
    nt = obj.active_material.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = im
    nt.nodes.active = tex
    kwargs = {"type": bake_type, "margin": 4}
    if pass_filter:
        kwargs["pass_filter"] = pass_filter
    bpy.ops.object.bake(**kwargs)
    px = np.asarray(im.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1, :, :3]
    px = np.clip(px * scale, clamp_lo, 1.0)
    # Apply clean sRGB curve for Three.js lightMap / aoMap
    srgb = np.where(px <= 0.0031308, px * 12.92, 1.055 * (px ** (1.0 / 2.4)) - 0.055) if bake_type == "DIFFUSE" else px
    img = Image.fromarray(np.clip(srgb * 255.0, 0, 255).astype(np.uint8), "RGB")
    if blur > 0:
        img = img.filter(ImageFilter.GaussianBlur(blur))
    img.save(out_path, quality=93)
    nt.nodes.remove(tex)
    bpy.data.images.remove(im)
    print(f"Saved {out_path.name} ({w}x{h}) p50={np.median(px):.3f} p95={np.percentile(px, 95):.3f}")


def main():
    scene, col = setup_scene()

    # 1. Floor receiver at Y = 0.003: u -> +X (0..SUITE_W), v -> +Z_three (0..SUITE_D, Blender Y: 0..-SUITE_D)
    # Note: In Blender coords (x, -z_t, y), normal +Z_up requires (0, 3, 2, 1) when u=+X and v=-Y_blender!
    floor_rec = make_receiver(
        col,
        "GI_FloorReceiver",
        mu.Vector((0.0, 0.0, 0.003)),
        mu.Vector((SUITE_W, 0.0, 0.0)),
        mu.Vector((0.0, -SUITE_D, 0.0)),
        flip=True,
    )
    print("Baking Kids Suite Floor Cycles GI Bounce...")
    scene.cycles.samples = 40
    bake_pass(floor_rec, "DIFFUSE", {"DIRECT", "INDIRECT"}, 512, 840, ASSETS / "kids-floor-bounce.jpg", scale=0.42, blur=2.2, clamp_lo=0.06)

    print("Baking Kids Suite Floor Contact Ambient Occlusion...")
    scene.cycles.samples = 48
    scene.world.light_settings.distance = 0.72
    bake_pass(floor_rec, "AO", None, 512, 840, ASSETS / "kids-floor-ao.jpg", scale=1.0, blur=1.2, clamp_lo=0.14)
    bpy.data.objects.remove(floor_rec, do_unlink=True)

    # 2. South Media & Entry Wall receiver at Z_three = SUITE_D - 0.04 (Blender Y = -(SUITE_D - 0.04))
    south_rec = make_receiver(
        col,
        "GI_SouthReceiver",
        mu.Vector((0.0, -(SUITE_D - 0.045), 0.0)),
        mu.Vector((SUITE_W, 0.0, 0.0)),
        mu.Vector((0.0, 0.0, CEIL_H)),
        flip=True,
    )
    print("Baking Kids Suite South Wall Cycles GI Bounce...")
    scene.cycles.samples = 32
    bake_pass(south_rec, "DIFFUSE", {"DIRECT", "INDIRECT"}, 512, 300, ASSETS / "kids-south-bounce.jpg", scale=0.45, blur=2.5, clamp_lo=0.08)
    bpy.data.objects.remove(south_rec, do_unlink=True)
    print("Full-Suite Cycles GI Baking Complete!")


if __name__ == "__main__":
    main()
