"""Build a high-detail luxury built-in villa safe in Blender 4.5 and export src/textures/safe.glb.

Coordinate convention:
- Blender (X right, -Y front / aisle, +Z up) -> glTF/Three.js (X right, +Y up, +Z front / aisle).
- Fits flush inside Wardrobe 6 lower section (84 x 47 x 64.7 cm including leveling feet).
- Exports three articulated root groups: SafeBody, SafeDoor (pivoted at right jamb), SafeItems.
"""
import math
import os
import bpy
import bmesh
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_GLB = os.path.join(ROOT, "src", "textures", "safe.glb")
TMP_TEX = "/tmp/safe_tex"
os.makedirs(TMP_TEX, exist_ok=True)

SW, SH, SD = 0.84, 0.635, 0.47
T = 0.036
BASE_Z = 0.012  # leveling feet height


def make_textures():
    """Generate crisp procedural/graphic PBR maps: keypad, powder-coat steel, quilted suede."""
    # 1. Electronic biometric keypad + LCD display + engraved nameplate (768x1024)
    kw, kh = 768, 1024
    img = Image.new("RGB", (kw, kh), (12, 14, 18))
    emi = Image.new("RGB", (kw, kh), (0, 0, 0))
    d = ImageDraw.Draw(img)
    de = ImageDraw.Draw(emi)

    # Subtle brushed dark-glass sheen border
    d.rounded_rectangle([14, 14, kw - 14, kh - 14], radius=28, fill=(14, 16, 21), outline=(42, 46, 54), width=4)

    # Top brand header
    try:
        font_lg = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 44)
        font_md = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 28)
        font_sm = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 20)
        font_lcd = ImageFont.truetype("/System/Library/Fonts/Menlo.ttc", 30)
    except Exception:
        font_lg = font_md = font_sm = font_lcd = ImageFont.load_default()

    d.text((kw // 2, 56), "VILLA 512 · TRESOR", fill=(198, 168, 114), font=font_sm, anchor="mm")

    # Recessed OLED status display
    d.rounded_rectangle([72, 92, kw - 72, 224], radius=16, fill=(7, 13, 12), outline=(48, 56, 62), width=3)
    d.text((112, 142), "SECURED", fill=(96, 226, 158), font=font_lcd, anchor="lm")
    de.text((112, 142), "SECURED", fill=(42, 150, 92), font=font_lcd, anchor="lm")
    d.text((112, 188), "BIOMETRIC · PIN", fill=(116, 156, 138), font=font_sm, anchor="lm")
    de.text((112, 188), "BIOMETRIC · PIN", fill=(28, 66, 48), font=font_sm, anchor="lm")
    # Emerald status LED + battery indicator
    d.ellipse([kw - 134, 134, kw - 102, 166], fill=(92, 245, 162))
    de.ellipse([kw - 134, 134, kw - 102, 166], fill=(70, 235, 140))

    # 3x4 backlit touch keypad
    labels = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], ["*", "0", "#"]]
    bx0, by0 = 96, 270
    bw, bh = 166, 108
    gx, gy = 39, 28
    for r in range(4):
        for c in range(3):
            x0 = bx0 + c * (bw + gx)
            y0 = by0 + r * (bh + gy)
            d.rounded_rectangle([x0, y0, x0 + bw, y0 + bh], radius=18, fill=(24, 27, 34), outline=(70, 74, 84), width=3)
            # Subtle inner highlight line at top of key
            d.line([x0 + 18, y0 + 5, x0 + bw - 18, y0 + 5], fill=(92, 96, 108), width=2)
            ch = labels[r][c]
            col = (224, 204, 164) if ch in ("*", "#") else (232, 236, 244)
            ecol = (80, 66, 42) if ch in ("*", "#") else (76, 86, 102)
            d.text((x0 + bw // 2, y0 + bh // 2), ch, fill=col, font=font_lg, anchor="mm")
            de.text((x0 + bw // 2, y0 + bh // 2), ch, fill=ecol, font=font_lg, anchor="mm")

    # Biometric fingerprint scanner ring at bottom
    cx, cy = kw // 2, 896
    d.rounded_rectangle([cx - 82, cy - 66, cx + 82, cy + 66], radius=34, fill=(10, 12, 16), outline=(176, 146, 94), width=4)
    for rad in (16, 28, 40, 52):
        d.arc([cx - rad, cy - int(rad * 1.1), cx + rad, cy + int(rad * 1.1)], 20, 330, fill=(68, 148, 126), width=3)
        de.arc([cx - rad, cy - int(rad * 1.1), cx + rad, cy + int(rad * 1.1)], 20, 330, fill=(26, 78, 64), width=2)

    kp_col = os.path.join(TMP_TEX, "keypad_color.png")
    kp_emi = os.path.join(TMP_TEX, "keypad_emissive.png")
    img.save(kp_col, optimize=True)
    emi.save(kp_emi, optimize=True)

    # 2. Powder-coat steel micro-stipple normal & roughness (256x256 tileable)
    rng = np.random.default_rng(512)
    n = 256
    noise = rng.normal(0.0, 1.0, (n, n)).astype(np.float32)
    # Soft 3x3 blur for organic powder-coat grain
    h = (
        noise * 0.4
        + (np.roll(noise, 1, 0) + np.roll(noise, -1, 0) + np.roll(noise, 1, 1) + np.roll(noise, -1, 1)) * 0.12
        + (np.roll(np.roll(noise, 1, 0), 1, 1) + np.roll(np.roll(noise, -1, 0), -1, 1)) * 0.06
    )
    rough = np.clip(0.37 + h * 0.055, 0.25, 0.54)
    steel_rough = os.path.join(TMP_TEX, "steel_rough.png")
    Image.fromarray((rough * 255).astype(np.uint8), mode="L").save(steel_rough, optimize=True)

    gx_n = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.45
    gy_n = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.45
    nz = np.ones_like(h)
    norm = np.stack([-gx_n, -gy_n, nz], axis=-1)
    norm /= np.linalg.norm(norm, axis=-1, keepdims=True)
    steel_norm = os.path.join(TMP_TEX, "steel_normal.png")
    Image.fromarray(((norm * 0.5 + 0.5) * 255).astype(np.uint8), mode="RGB").save(steel_norm, optimize=True)

    # 3. Diamond-quilted warm taupe suede for safe interior (256x256 tileable)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32) / n
    u = (xx + yy) * 4.0
    v = (xx - yy) * 4.0
    du = np.abs(u - np.round(u))
    dv = np.abs(v - np.round(v))
    seam = np.minimum(du, dv)
    puff = np.clip(seam * 4.0, 0.0, 1.0)
    puff = np.sqrt(puff)
    grain = rng.normal(0.0, 0.018, (n, n)).astype(np.float32)
    base_rgb = np.array([76, 62, 54], dtype=np.float32)
    col = base_rgb[None, None, :] * (0.76 + 0.28 * puff[:, :, None] + grain[:, :, None])
    suede_col = os.path.join(TMP_TEX, "suede_color.png")
    Image.fromarray(np.clip(col, 0, 255).astype(np.uint8), mode="RGB").save(suede_col, optimize=True)

    s_gx = (np.roll(puff, -1, 1) - np.roll(puff, 1, 1)) * 2.2
    s_gy = (np.roll(puff, -1, 0) - np.roll(puff, 1, 0)) * 2.2
    sn = np.stack([-s_gx, -s_gy, np.ones_like(puff)], axis=-1)
    sn /= np.linalg.norm(sn, axis=-1, keepdims=True)
    suede_norm = os.path.join(TMP_TEX, "suede_normal.png")
    Image.fromarray(((sn * 0.5 + 0.5) * 255).astype(np.uint8), mode="RGB").save(suede_norm, optimize=True)

    return kp_col, kp_emi, steel_rough, steel_norm, suede_col, suede_norm


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, metallic=0.0, roughness=0.5, clearcoat=0.0, emission=None, emission_strength=0.0,
             color_tex=None, rough_tex=None, norm_tex=None, emi_tex=None, uv_scale=1.0, normal_strength=0.6):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs and clearcoat > 0:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
        bsdf.inputs["Coat Roughness"].default_value = 0.12
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    mapping = None
    if uv_scale != 1.0 and (color_tex or rough_tex or norm_tex or emi_tex):
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
        nt.links.new(tc.outputs["UV"], mapping.inputs["Vector"])

    def add_img(path, colorspace="sRGB"):
        node = nt.nodes.new("ShaderNodeTexImage")
        img = bpy.data.images.load(path, check_existing=True)
        img.colorspace_settings.name = colorspace
        img.pack()
        node.image = img
        if mapping:
            nt.links.new(mapping.outputs["Vector"], node.inputs["Vector"])
        return node

    if color_tex:
        nt.links.new(add_img(color_tex, "sRGB").outputs["Color"], bsdf.inputs["Base Color"])
    if rough_tex:
        nt.links.new(add_img(rough_tex, "Non-Color").outputs["Color"], bsdf.inputs["Roughness"])
    if norm_tex:
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = normal_strength
        nt.links.new(add_img(norm_tex, "Non-Color").outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if emi_tex:
        nt.links.new(add_img(emi_tex, "sRGB").outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 1.4
    return mat


def add_box(parent, name, loc, size, mat, bevel=0.004, segs=3):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segs, affect="EDGES", clamp_overlap=True)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        n = face.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for loop in face.loops:
            co = loop.vert.co
            if ax == 0:
                u, v = co.y, co.z
            elif ax == 1:
                u, v = co.x, co.z
            else:
                u, v = co.x, co.y
            loop[uv_layer].uv = (u * 2.5 + 0.5, v * 2.5 + 0.5)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = loc
    obj.data.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = True
    return obj


def add_cyl(parent, name, loc, radius, depth, mat, rot=(0, 0, 0), segs=24, bevel=0.0018, r2=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs,
        radius1=radius, radius2=r2 if r2 is not None else radius, depth=depth
    )
    if bevel > 0:
        cap_edges = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.link_faces[0].normal.dot(e.link_faces[1].normal)) < 0.5]
        if cap_edges:
            bmesh.ops.bevel(bm, geom=cap_edges, offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = True
    return obj


def add_sphere(parent, name, loc, radius, mat, segs=16):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=segs // 2, radius=radius)
    bm.to_mesh(mesh)
    bm.free()
    obj.location = loc
    obj.data.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = True
    return obj


def add_uv_plane(parent, name, loc, w, h, mat):
    """Vertical plane facing -Y (front / aisle) with full 0..1 UVs."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    bm = bmesh.new()
    v0 = bm.verts.new((-w / 2, 0, -h / 2))
    v1 = bm.verts.new((w / 2, 0, -h / 2))
    v2 = bm.verts.new((w / 2, 0, h / 2))
    v3 = bm.verts.new((-w / 2, 0, h / 2))
    face = bm.faces.new((v0, v1, v2, v3))
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for loop, uv in zip(face.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop[uv_layer].uv = uv
    bm.to_mesh(mesh)
    bm.free()
    obj.location = loc
    obj.data.materials.append(mat)
    return obj


def build_safe():
    clear_scene()
    kp_col, kp_emi, steel_rough, steel_norm, suede_col, suede_norm = make_textures()

    # Luxury PBR material palette matching Villa 512 Onyx Wave
    m_steel = make_mat("SafeSteel", (0.042, 0.047, 0.056), metallic=0.72, roughness=0.38, clearcoat=0.14,
                       rough_tex=steel_rough, norm_tex=steel_norm, uv_scale=4.0, normal_strength=0.35)
    m_dark_steel = make_mat("SafeDarkSteel", (0.022, 0.025, 0.030), metallic=0.68, roughness=0.44,
                            rough_tex=steel_rough, norm_tex=steel_norm, uv_scale=4.0, normal_strength=0.3)
    m_brass = make_mat("SafeBrass", (0.76, 0.57, 0.30), metallic=0.94, roughness=0.24)
    m_chrome = make_mat("SafeChrome", (0.82, 0.84, 0.86), metallic=0.96, roughness=0.16)
    m_suede = make_mat("SafeSuede", (0.14, 0.11, 0.095), metallic=0.0, roughness=0.92,
                       color_tex=suede_col, norm_tex=suede_norm, uv_scale=2.2, normal_strength=0.45)
    m_felt = make_mat("SafeFelt", (0.10, 0.082, 0.070), metallic=0.0, roughness=0.95)
    m_keypad = make_mat("SafeKeypad", (0.04, 0.04, 0.05), metallic=0.15, roughness=0.14, clearcoat=0.6,
                        color_tex=kp_col, emi_tex=kp_emi)
    m_led_bar = make_mat("SafeWarmLED", (1.0, 0.86, 0.62), roughness=0.2,
                         emission=(1.0, 0.82, 0.52), emission_strength=3.2)
    m_leather = make_mat("SafeLeather", (0.18, 0.10, 0.065), roughness=0.58)
    m_folio = make_mat("SafeFolio", (0.05, 0.04, 0.035), roughness=0.62)
    m_dial_dark = make_mat("WatchDialDark", (0.02, 0.025, 0.035), metallic=0.35, roughness=0.18, clearcoat=0.8)
    m_dial_champ = make_mat("WatchDialChamp", (0.68, 0.56, 0.38), metallic=0.65, roughness=0.22, clearcoat=0.7)

    # Root empties (articulated in Three.js)
    safe_body = bpy.data.objects.new("SafeBody", None)
    safe_door = bpy.data.objects.new("SafeDoor", None)
    safe_items = bpy.data.objects.new("SafeItems", None)
    for o in (safe_body, safe_door, safe_items):
        bpy.context.scene.collection.objects.link(o)

    # Pivot SafeDoor at right front jamb: Blender (SW/2 - T/2, -0.002, BASE_Z) -> Three.js (+0.402, +0.012, +0.002)
    safe_door.location = (SW / 2 - T / 2, -0.002, BASE_Z)

    # -------------------------------------------------------------------------
    # 1. ARMORED SAFE BODY (hollow 5-wall shell + fire-seal rebate + suede interior)
    # -------------------------------------------------------------------------
    # Four low rubberized steel leveling feet
    for sx in (-1, 1):
        for sy in (0.05, SD - 0.05):
            add_box(safe_body, f"Foot_{sx}_{sy:.2f}", (sx * (SW / 2 - 0.055), sy, BASE_Z / 2),
                    (0.052, 0.052, BASE_Z), m_dark_steel, bevel=0.003, segs=2)

    # 5 thick beveled armored walls (y=0 front .. y=SD back, z=BASE_Z .. BASE_Z+SH)
    add_box(safe_body, "BottomWall", (0, SD / 2, BASE_Z + T / 2), (SW, SD, T), m_steel, bevel=0.005, segs=3)
    add_box(safe_body, "TopWall", (0, SD / 2, BASE_Z + SH - T / 2), (SW, SD, T), m_steel, bevel=0.005, segs=3)
    for sx in (-1, 1):
        add_box(safe_body, f"SideWall_{sx}", (sx * (SW / 2 - T / 2), SD / 2, BASE_Z + SH / 2),
                (T, SD, SH - 2 * T + 0.004), m_steel, bevel=0.005, segs=3)
    add_box(safe_body, "BackWall", (0, SD - T / 2, BASE_Z + SH / 2), (SW - 2 * T + 0.004, T, SH - 2 * T + 0.004),
            m_steel, bevel=0.004, segs=2)

    # Stepped inner fire-seal rebate jamb (visible when door opens!)
    reb_y = 0.046
    for sy_z in (-1, 1):
        add_box(safe_body, f"RebateH_{sy_z}", (0, reb_y, BASE_Z + SH / 2 + sy_z * (SH / 2 - T - 0.007)),
                (SW - 2 * T, 0.022, 0.014), m_dark_steel, bevel=0.002, segs=2)
    for sx in (-1, 1):
        add_box(safe_body, f"RebateV_{sx}", (sx * (SW / 2 - T - 0.007), reb_y, BASE_Z + SH / 2),
                (0.014, 0.022, SH - 2 * T - 0.024), m_dark_steel, bevel=0.002, segs=2)

    # Fine machined champagne-brass perimeter inlay on the outer front face
    for sz in (-1, 1):
        add_box(safe_body, f"TrimH_{sz}", (0, -0.0015, BASE_Z + SH / 2 + sz * (SH / 2 - 0.007)),
                (SW - 0.012, 0.004, 0.005), m_brass, bevel=0.001, segs=2)
    for sx in (-1, 1):
        add_box(safe_body, f"TrimV_{sx}", (sx * (SW / 2 - 0.007), -0.0015, BASE_Z + SH / 2),
                (0.005, 0.004, SH - 0.012), m_brass, bevel=0.001, segs=2)

    # Heavy turned right-side external barrel hinges with brass end caps
    for hz in (BASE_Z + 0.145, BASE_Z + SH - 0.145):
        add_cyl(safe_body, f"Hinge_{hz:.2f}", (SW / 2 + 0.002, -0.008, hz), 0.0115, 0.076, m_steel, segs=20, bevel=0.002)
        for cap_s in (-1, 1):
            add_cyl(safe_body, f"HingeCap_{hz:.2f}_{cap_s}", (SW / 2 + 0.002, -0.008, hz + cap_s * 0.040),
                    0.011, 0.006, m_brass, segs=20, bevel=0.0015)
        add_box(safe_body, f"HingeLeaf_{hz:.2f}", (SW / 2 - 0.006, -0.003, hz), (0.020, 0.012, 0.032), m_steel, bevel=0.002, segs=2)

    # Recessed chrome bolt-strike plates on left inner jamb
    for bz in (-0.165, 0.0, 0.165):
        add_box(safe_body, f"Strike_{bz:.2f}", (-SW / 2 + T + 0.001, 0.042, BASE_Z + SH / 2 + bz),
                (0.004, 0.036, 0.044), m_chrome, bevel=0.001, segs=2)
        add_box(safe_body, f"StrikeHole_{bz:.2f}", (-SW / 2 + T + 0.0025, 0.042, BASE_Z + SH / 2 + bz),
                (0.003, 0.022, 0.028), m_dark_steel, bevel=0.001, segs=1)

    # Quilted taupe-suede interior lining (back, floor, side panels)
    inner_w = SW - 2 * T - 0.006
    inner_h = SH - 2 * T - 0.006
    inner_d = SD - T - 0.062
    add_box(safe_body, "SuedeBack", (0, SD - T - 0.005, BASE_Z + SH / 2), (inner_w, 0.008, inner_h), m_suede, bevel=0.002, segs=2)
    add_box(safe_body, "SuedeFloor", (0, 0.056 + inner_d / 2, BASE_Z + T + 0.004), (inner_w, inner_d, 0.008), m_felt, bevel=0.002, segs=2)
    for sx in (-1, 1):
        add_box(safe_body, f"SuedeSide_{sx}", (sx * (SW / 2 - T - 0.004), 0.058 + inner_d / 2, BASE_Z + SH / 2),
                (0.006, inner_d - 0.004, inner_h), m_felt, bevel=0.001, segs=1)

    # Suede-wrapped removable middle shelf with chamfered brass front edge
    shelf_z = BASE_Z + SH * 0.50
    add_box(safe_body, "MiddleShelf", (0, 0.066 + (inner_d - 0.014) / 2, shelf_z),
            (inner_w - 0.006, inner_d - 0.014, 0.018), m_felt, bevel=0.003, segs=2)
    add_box(safe_body, "ShelfBrassNose", (0, 0.060, shelf_z), (inner_w - 0.006, 0.008, 0.016), m_brass, bevel=0.002, segs=2)

    # Concealed warm LED light bar under top inner lip
    add_box(safe_body, "InteriorLED", (0, 0.072, BASE_Z + SH - T - 0.006), (inner_w - 0.12, 0.012, 0.008), m_led_bar, bevel=0.001, segs=1)

    # -------------------------------------------------------------------------
    # 2. ARTICULATED ARMORED VAULT DOOR (local origin = right jamb pivot)
    # -------------------------------------------------------------------------
    dw = SW - 2 * T - 0.008
    dh = SH - 2 * T - 0.008
    dx = -(SW / 2 - T / 2)
    dz = SH / 2

    # Heavy beveled steel door slab + inner lockwork gearbox housing
    add_box(safe_door, "DoorSlab", (dx, 0.018, dz), (dw, 0.036, dh), m_steel, bevel=0.005, segs=3)
    # Subtle stepped recessed front fascia plate for extra architectural depth
    add_box(safe_door, "DoorFascia", (dx, 0.001, dz), (dw - 0.034, 0.006, dh - 0.034), m_dark_steel, bevel=0.003, segs=2)
    # Inner steel lock-box housing on back of door
    add_box(safe_door, "LockBox", (dx, 0.048, dz), (dw - 0.056, 0.028, dh - 0.056), m_dark_steel, bevel=0.004, segs=2)

    # Fine champagne-brass inset frame around door fascia
    for sz in (-1, 1):
        add_box(safe_door, f"DoorTrimH_{sz}", (dx, -0.002, dz + sz * (dh / 2 - 0.015)),
                (dw - 0.026, 0.004, 0.005), m_brass, bevel=0.001, segs=2)
    for sx in (-1, 1):
        add_box(safe_door, f"DoorTrimV_{sx}", (dx + sx * (dw / 2 - 0.015), -0.002, dz),
                (0.005, 0.004, dh - 0.026), m_brass, bevel=0.001, segs=2)

    # Three heavy turned solid-chrome live locking bolts protruding from left edge
    for bz in (-0.165, 0.0, 0.165):
        add_cyl(safe_door, f"Bolt_{bz:.2f}", (dx - dw / 2 - 0.016, 0.040, dz + bz),
                0.014, 0.046, m_chrome, rot=(0, math.pi / 2, 0), segs=24, bevel=0.004)
        # Chrome collar ring around bolt exit
        add_cyl(safe_door, f"BoltCollar_{bz:.2f}", (dx - dw / 2 + 0.002, 0.040, dz + bz),
                0.018, 0.008, m_brass, rot=(0, math.pi / 2, 0), segs=24, bevel=0.0015)

    # Machined champagne-brass 3-spoke vault wheel handle (right-center of door)
    hx, hz = dx + 0.162, dz - 0.008
    add_cyl(safe_door, "HandleEscutcheon", (hx, -0.008, hz), 0.050, 0.014, m_brass,
            rot=(math.pi / 2, 0, 0), segs=32, bevel=0.003, r2=0.044)
    add_cyl(safe_door, "HandleCollar", (hx, -0.017, hz), 0.026, 0.012, m_dark_steel,
            rot=(math.pi / 2, 0, 0), segs=24, bevel=0.002)
    add_cyl(safe_door, "HandleHub", (hx, -0.030, hz), 0.022, 0.026, m_brass,
            rot=(math.pi / 2, 0, 0), segs=28, bevel=0.004, r2=0.018)
    for k in range(3):
        ang = k * (2 * math.pi / 3) - math.pi / 6
        ca, sa = math.cos(ang), math.sin(ang)
        # Tapered turned spoke extending radially in X-Z plane at y = -0.036
        add_cyl(safe_door, f"Spoke_{k}", (hx + ca * 0.048, -0.036, hz + sa * 0.048),
                0.0095, 0.082, m_brass, rot=(0, math.pi / 2 - ang, 0), segs=18, bevel=0.002, r2=0.007)
        add_sphere(safe_door, f"SpokeKnob_{k}", (hx + ca * 0.092, -0.036, hz + sa * 0.092), 0.0125, m_brass, segs=18)

    # Recessed digital biometric keypad module (left-center of door)
    kx, kz = dx - 0.132, dz + 0.006
    add_box(safe_door, "KeypadHousing", (kx, -0.007, kz), (0.172, 0.014, 0.228), m_brass, bevel=0.004, segs=3)
    add_box(safe_door, "KeypadFrame", (kx, -0.011, kz), (0.160, 0.010, 0.216), m_dark_steel, bevel=0.003, segs=2)
    add_uv_plane(safe_door, "KeypadGlass", (kx, -0.0165, kz), 0.152, 0.204, m_keypad)

    # Concealed brass emergency override keyhole cover below keypad
    add_cyl(safe_door, "KeyCover", (kx, -0.008, kz - 0.145), 0.016, 0.010, m_brass,
            rot=(math.pi / 2, 0, 0), segs=24, bevel=0.002)
    add_box(safe_door, "KeySlot", (kx, -0.0135, kz - 0.145), (0.003, 0.002, 0.012), m_dark_steel, bevel=0.0, segs=1)

    # -------------------------------------------------------------------------
    # 3. LUXURY INTERIOR VALUABLES (SafeItems - toggled by "Hide contents")
    # -------------------------------------------------------------------------
    # Upper shelf: 3-slot stitched leather watch valet tray + 3 detailed watches
    tray_z = shelf_z + 0.009
    add_box(safe_items, "WatchTrayBase", (-0.11, 0.24, tray_z + 0.006), (0.34, 0.19, 0.012), m_leather, bevel=0.003, segs=2)
    for sx in (-1, 1):
        add_box(safe_items, f"TrayRimX_{sx}", (-0.11 + sx * 0.164, 0.24, tray_z + 0.018), (0.012, 0.19, 0.024), m_leather, bevel=0.003, segs=2)
    for sy in (-1, 1):
        add_box(safe_items, f"TrayRimY_{sy}", (-0.11, 0.24 + sy * 0.089, tray_z + 0.018), (0.34, 0.012, 0.024), m_leather, bevel=0.003, segs=2)
    for idx, wx in enumerate((-0.21, -0.11, -0.01)):
        # Suede watch cushion
        add_box(safe_items, f"Cushion_{idx}", (wx, 0.24, tray_z + 0.024), (0.056, 0.084, 0.026), m_suede, bevel=0.009, segs=3)
        # Watch case, bezel, dial & crown
        case_mat = m_brass if idx != 1 else m_chrome
        dial_mat = m_dial_dark if idx != 2 else m_dial_champ
        add_cyl(safe_items, f"WatchCase_{idx}", (wx, 0.24, tray_z + 0.041), 0.021, 0.010, case_mat, segs=24, bevel=0.002)
        add_cyl(safe_items, f"WatchDial_{idx}", (wx, 0.24, tray_z + 0.0465), 0.017, 0.002, dial_mat, segs=24, bevel=0.0005)
        add_cyl(safe_items, f"WatchCrown_{idx}", (wx + 0.022, 0.24, tray_z + 0.041), 0.0035, 0.005, case_mat,
                rot=(0, math.pi / 2, 0), segs=12, bevel=0.001)

    # Suede jewelry box with chamfered brass clasp on upper shelf
    add_box(safe_items, "JewelryBox", (0.19, 0.25, tray_z + 0.036), (0.19, 0.14, 0.072), m_suede, bevel=0.006, segs=3)
    add_box(safe_items, "JewelryLidSeam", (0.19, 0.25, tray_z + 0.056), (0.192, 0.142, 0.003), m_brass, bevel=0.001, segs=1)
    add_box(safe_items, "JewelryClasp", (0.19, 0.178, tray_z + 0.054), (0.034, 0.008, 0.016), m_brass, bevel=0.002, segs=2)

    # Lower compartment: stitched leather document portfolio + ledger + passport wallet
    deck_z = BASE_Z + T + 0.008
    add_box(safe_items, "DocPortfolio", (-0.12, 0.25, deck_z + 0.018), (0.31, 0.34, 0.036), m_folio, bevel=0.006, segs=3)
    add_box(safe_items, "DocTrim", (-0.12, 0.082, deck_z + 0.018), (0.12, 0.006, 0.014), m_brass, bevel=0.002, segs=2)
    add_box(safe_items, "LeatherLedger", (0.16, 0.26, deck_z + 0.016), (0.17, 0.23, 0.032), m_leather, bevel=0.005, segs=3)
    add_box(safe_items, "PassportWallet", (0.15, 0.23, deck_z + 0.041), (0.11, 0.15, 0.018), m_folio, bevel=0.004, segs=2)

    # Export clean GLB with embedded textures
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_texcoords=True,
        export_normals=True,
    )
    print(f"Exported Blender luxury safe to {OUT_GLB} ({os.path.getsize(OUT_GLB):,} bytes)")


if __name__ == "__main__":
    build_safe()
