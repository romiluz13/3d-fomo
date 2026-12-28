"""Models the 3D-FOMO takeaway, bakes its light and writes shop.glb + light.png.

blender -b --factory-startup --python site/shop/build.py -- FONT OUT_DIR [--look VIEW]
"""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1:]
FONT, OUT = args[0], Path(args[1])
LOOK = args[args.index("--look") + 1] if "--look" in args else None
random.seed(4)

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
scene = bpy.context.scene
col = scene.collection


def hexcol(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c] + [1]


def mat(name, color, rough=0.5, metal=0.0, glow=0.0):
    m = bpy.data.materials.new(name)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexcol(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if glow:
        b.inputs["Emission Color"].default_value = hexcol(color)
        b.inputs["Emission Strength"].default_value = glow
    return m


M = dict(
    tomato=mat("tomato", "#E4342B", 0.35), cream=mat("cream", "#FFF1D6", 0.45), teal=mat("teal", "#1F8A83", 0.18),
    teal2=mat("teal2", "#2A9C92", 0.16), teal3=mat("teal3", "#17746F", 0.2), plum=mat("plum", "#4A1B52", 0.55),
    night=mat("night", "#2B1230", 0.6), iron=mat("iron", "#8B6F98", 0.35), mustard=mat("mustard", "#FFC22E", 0.35), pink=mat("pink", "#F48FA6", 0.3),
    dough=mat("dough", "#D98A3D", 0.6), wood=mat("wood", "#B8693A", 0.5), steel=mat("steel", "#C9CDD2", 0.28, 1.0),
    pave=mat("pave", "#8E5A8A", 0.85), pave2=mat("pave2", "#9C6896", 0.85), tofu=mat("tofu", "#FBF7EE", 0.55),
    leaf=mat("leaf", "#3E9B4F", 0.5), white=mat("white", "#FFFFFF", 0.4), chalk=mat("chalk", "#23352F", 0.9),
    bulb=mat("bulb", "#FFD98A", 0.4, 0, 6), lantern=mat("lantern", "#FF5A3C", 0.5, 0, 2.2), lamp=mat("lamp", "#FFE3AE", 0.4, 0, 9),
)
LIVE = {}


def put(name, mesh, material, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True, live=None):
    o = bpy.data.objects.new(name, mesh)
    o.location, o.rotation_euler = loc, rot
    if material:
        mesh.materials.append(M[material])
    for p in mesh.polygons:
        p.use_smooth = smooth
    col.objects.link(o)
    if live:
        LIVE.setdefault(live, []).append(o)
    return o


def from_bm(bm, name):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return me


def flat_edges(o):
    m = o.modifiers.new("n", "WEIGHTED_NORMAL")
    m.keep_sharp = True


def box(name, size, loc, material, bevel=0.03, rot=(0, 0, 0), live=None, seg=2, taper=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.z > 0 else 1
        v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
    b = min(bevel, min(size) * 0.45)
    if b > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
    o = put(name, from_bm(bm, name), material, loc, rot, live=live)
    flat_edges(o)
    return o


def lathe(name, profile, loc, material, n=28, rot=(0, 0, 0), live=None):
    bm = bmesh.new()
    rings = [[bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in (2 * math.pi * i / n for i in range(n))] for r, z in profile]
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    o = put(name, from_bm(bm, name), material, loc, rot, live=live)
    m = o.modifiers.new("e", "EDGE_SPLIT")
    m.split_angle = math.radians(50)
    return o


def cyl(name, r, h, loc, material, rot=(0, 0, 0), n=24, b=0.02, live=None):
    b = min(b, r * 0.4, h * 0.4)
    return lathe(name, [(r - b, -h / 2), (r, -h / 2 + b), (r, h / 2 - b), (r - b, h / 2)], loc, material, n, rot, live)


def ball(name, r, loc, material, scale=(1, 1, 1), live=None, u=24, v=14, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
    bmesh.ops.transform(bm, matrix=Matrix.Diagonal((*scale, 1)), verts=bm.verts)
    return put(name, from_bm(bm, name), material, loc, rot, live=live)


def tube(name, pts, r, material, live=None, n=8, closed=False):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions, c.bevel_depth, c.bevel_resolution = "3D", r, max(1, n // 4)
    c.use_fill_caps = True
    c.resolution_u = 6
    s = c.splines.new("NURBS")
    s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts):
        p.co = (*q, 1)
    s.use_endpoint_u, s.order_u, s.use_cyclic_u = True, 4, closed
    t = bpy.data.objects.new(name, c)
    me = bpy.data.meshes.new_from_object(t)
    return put(name, me, material, live=live)


def words(name, text, size, depth, loc, material, bevel=0.015, live=None, space=1.0, sides=None):
    c = bpy.data.curves.new(name, "FONT")
    c.body, c.size, c.extrude, c.bevel_depth, c.bevel_resolution = text, size, depth, bevel, 2
    c.font = bpy.data.fonts.load(FONT, check_existing=True)
    c.space_character = space
    c.offset = -bevel if sides else 0
    c.align_x, c.align_y, c.resolution_u = "CENTER", "CENTER", 6
    me = bpy.data.meshes.new_from_object(bpy.data.objects.new(name, c))
    o = put(name, me, material, loc, (math.pi / 2, 0, 0), live=live)
    if sides:
        me.materials.append(M[sides])
        for p in me.polygons:
            p.material_index = 0 if p.normal.z > 0.6 else 1
    m = o.modifiers.new("e", "EDGE_SPLIT")
    m.split_angle = math.radians(35)
    return o


W, FRONT, BACK = 6.0, -1.2, 1.7

# pavement
box("slab", (9.8, 7.4, 0.5), (0, -0.55, -0.27), "plum", 0.22, seg=5)
for i in range(9):
    for j in range(7):
        if j < 4 or abs(i - 4) > 2.9:
            box("flag", (1.0, 1.0, 0.07), ((i - 4) * 1.045, -3.55 + j * 1.045 + 0.02, 0.0), random.choice(["pave", "pave", "pave2"]), 0.03)

# shell
box("floor", (W, BACK - FRONT, 0.16), (0, (BACK + FRONT) / 2, 0.1), "night", 0.02)
box("wall_back", (W, 0.14, 3.0), (0, BACK, 1.6), "cream", 0.03)
for s in (-1, 1):
    box("wall_side", (0.14, BACK - FRONT, 3.0), (s * W / 2, (BACK + FRONT) / 2, 1.6), "teal3", 0.03)
    box("post", (0.26, 0.26, 3.05), (s * (W / 2 - 0.02), FRONT, 1.6), "tomato", 0.05, seg=3)
    for k in range(4):
        box("vent", (0.05, 0.9, 0.09), (s * (W / 2 + 0.08), 0.3, 2.2 + k * 0.16), "steel", 0.02, rot=(0, s * 0.5, 0))
box("roof", (W + 0.5, BACK - FRONT + 0.55, 0.2), (0, (BACK + FRONT) / 2 + 0.05, 3.17), "plum", 0.06, seg=3)
box("front_in", (W - 0.2, 0.1, 1.05), (0, FRONT + 0.03, 0.62), "night", 0.01)
cols, rows = 22, 4
tw, th = (W - 0.3) / cols, 1.0 / rows
for i in range(cols):
    for j in range(rows):
        kind = "mustard" if (i + j * 2) % 11 == 0 else random.choice(["teal", "teal", "teal2", "teal3"])
        box("tile", (tw - 0.018, 0.06, th - 0.018), (-(W - 0.3) / 2 + tw * (i + 0.5), FRONT - 0.045, 0.2 + th * (j + 0.5)), kind, 0.016)
box("skirting", (W + 0.02, 0.2, 0.14), (0, FRONT - 0.03, 0.1), "night", 0.03)
box("counter", (W + 0.35, 0.95, 0.13), (0, FRONT - 0.12, 1.245), "wood", 0.05, seg=4)
box("counter_edge", (W + 0.4, 0.07, 0.17), (0, FRONT - 0.6, 1.245), "mustard", 0.03, seg=3)
tube("foot_rail", [(-2.8, FRONT - 0.42, 0.33), (-1, FRONT - 0.42, 0.33), (1, FRONT - 0.42, 0.33), (2.8, FRONT - 0.42, 0.33)], 0.035, "steel", n=12)
for x in (-2.7, -0.9, 0.9, 2.7):
    tube("rail_arm", [(x, FRONT - 0.42, 0.33), (x, FRONT - 0.25, 0.33), (x, FRONT - 0.06, 0.33), (x, FRONT - 0.02, 0.33)], 0.022, "steel")

# awning
n = 14
sw = (W + 0.5) / n
top, low = Vector((0, FRONT - 0.02, 3.1)), Vector((0, FRONT - 1.25, 2.78))
slope = math.atan2(top.z - low.z, top.y - low.y)
mid = (top + low) / 2
for i in range(n):
    c = "tomato" if i % 2 == 0 else "cream"
    x = -(W + 0.5) / 2 + sw * (i + 0.5)
    box("awn", (sw - 0.004, (top - low).length, 0.05), (x, mid.y, mid.z), c, 0.012, rot=(slope, 0, 0))
    r = sw / 2 - 0.002
    bm = bmesh.new()
    ring = [(-r, 0.0)] + [(r * math.cos(a), -0.06 - r * 0.6 * math.sin(-a)) for a in (math.pi + math.pi * k / 12 for k in range(13))] + [(r, 0.0)]
    f = [bm.verts.new((u, -0.018, v)) for u, v in ring]
    g = [bm.verts.new((u, 0.018, v)) for u, v in ring]
    bm.faces.new(f), bm.faces.new(g[::-1])
    for a in range(len(ring)):
        b = (a + 1) % len(ring)
        bm.faces.new((f[b], f[a], g[a], g[b]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    put("scallop", from_bm(bm, "scallop"), c, (x, low.y - 0.005, low.z + 0.015), smooth=False)
for s in (-1, 1):
    tube("awn_arm", [(s * 2.95, FRONT - 0.1, 2.35), (s * 2.95, FRONT - 0.5, 2.42), (s * 2.95, low.y + 0.25, low.z), (s * 2.95, low.y + 0.1, low.z + 0.02)], 0.025, "steel")

# sign
sign_y = FRONT - 0.18
box("sign_back", (4.75, 0.3, 1.06), (-0.55, sign_y, 3.86), "tomato", 0.12, seg=5)
box("sign_face", (4.5, 0.1, 0.82), (-0.55, sign_y - 0.13, 3.86), "night", 0.06, seg=4)
words("sign_text", "3D-FOMO", 0.74, 0.06, (-0.55, sign_y - 0.27, 3.87), "mustard", 0.011, space=1.16, sides="tomato")
for s in (-1.9, 1.0):
    box("sign_leg", (0.14, 0.14, 0.3), (s - 0.1, sign_y + 0.05, 3.27), "steel", 0.02)
bx, bz = 2.275, 0.43
per = [(-bx + 2 * bx * i / 17, bz) for i in range(18)] + [(bx, bz - 2 * bz * i / 4) for i in range(1, 4)] + [(bx - 2 * bx * i / 17, -bz) for i in range(18)] + [(-bx, -bz + 2 * bz * i / 4) for i in range(1, 4)]
for i, (u, v) in enumerate(per):
    ball("bulb", 0.048, (-0.55 + u, sign_y - 0.185, 3.86 + v), "bulb", live=f"bulbs_{i % 3}", u=10, v=6)

# the donut everybody starts with
DX, DY, DZ = 2.62, 0.25, 4.62
def torus(name, R, r, material, keep=None, wob=0.0, off=0.0, nu=72, nv=26):
    bm = bmesh.new()
    vs = []
    for i in range(nu):
        a = 2 * math.pi * i / nu
        row = []
        for j in range(nv):
            b = 2 * math.pi * j / nv
            rr = r + off + wob * (math.sin(a * 3 + b) * 0.5 + math.sin(a * 5 - b * 2) * 0.3)
            row.append(bm.verts.new(((R + rr * math.cos(b)) * math.cos(a), (R + rr * math.cos(b)) * math.sin(a), rr * math.sin(b) * 0.86)))
        vs.append(row)
    for i in range(nu):
        for j in range(nv):
            a, b = 2 * math.pi * (i + 0.5) / nu, 2 * math.pi * (j + 0.5) / nv
            if keep is None or keep(a, b):
                bm.faces.new((vs[i][j], vs[(i + 1) % nu][j], vs[(i + 1) % nu][(j + 1) % nv], vs[i][(j + 1) % nv]))
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    return from_bm(bm, name)

tilt = Matrix.Translation((DX, DY, DZ)) @ Matrix.Rotation(math.radians(66), 4, "X") @ Matrix.Rotation(math.radians(-14), 4, "Y")
dough = put("dough", torus("dough", 0.62, 0.34, "dough", wob=0.018), "dough", live="donut")
drip = lambda a: -0.12 - 0.42 * (0.5 + 0.5 * math.sin(a * 7 + math.sin(a * 3) * 1.4))
icing = put("icing", torus("icing", 0.62, 0.34, "pink", wob=0.018, off=0.032, nu=120, nv=48,
            keep=lambda a, b: (lambda bb: bb > drip(a) and bb < math.pi - drip(a + 2) * 0.55)(b if b < 1.5 * math.pi else b - 2 * math.pi)), "pink", live="donut")
so = icing.modifiers.new("s", "SOLIDIFY")
so.thickness, so.offset = 0.055, -0.4
sb = icing.modifiers.new("b", "SUBSURF")
sb.levels = sb.render_levels = 1
for k in range(74):
    a, b = random.uniform(0, 2 * math.pi), random.uniform(0.25, math.pi - 0.25)
    rr = 0.34 + 0.045
    nrm = Vector((math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b) * 0.86)).normalized()
    p = Vector(((0.62 + rr * math.cos(b)) * math.cos(a), (0.62 + rr * math.cos(b)) * math.sin(a), rr * math.sin(b) * 0.86))
    q = nrm.to_track_quat("Z", "Y") @ Matrix.Rotation(random.uniform(0, math.pi), 3, "Z").to_quaternion() @ Matrix.Rotation(math.pi / 2, 3, "X").to_quaternion()
    s = cyl("sprinkle", 0.018, 0.12, (0, 0, 0), random.choice(["mustard", "teal2", "tomato", "white", "cream"]), n=8, b=0.012, live="donut")
    s.matrix_world = tilt @ Matrix.Translation(p) @ q.to_matrix().to_4x4()
dough.matrix_world = icing.matrix_world = tilt
cyl("donut_pole", 0.07, 0.6, (DX, DY + 0.05, 3.5), "steel")
cyl("donut_foot", 0.3, 0.12, (DX, DY + 0.05, 3.32), "night", b=0.03)
cyl("chimney", 0.2, 0.75, (-2.35, 0.7, 3.6), "steel")
lathe("chimney_hat", [(0.3, 0), (0.32, 0.03), (0.05, 0.2), (0.02, 0.21)], (-2.35, 0.7, 4.04), "steel")

# kitchen
box("shelf", (5.3, 0.36, 0.06), (0, BACK - 0.27, 1.62), "wood", 0.02)
box("bench", (5.5, 0.6, 1.0), (0, BACK - 0.42, 0.68), "steel", 0.03)
box("bench_top", (5.6, 0.68, 0.06), (0, BACK - 0.42, 1.2), "steel", 0.02)
bottle = [(0.075, 0), (0.085, 0.02), (0.085, 0.2), (0.05, 0.27), (0.03, 0.29), (0.012, 0.38)]
for i, x in enumerate([-2.45, -2.22, -1.99, 2.1, 2.33]):
    lathe("sauce", bottle, (x, BACK - 0.3, 1.65), ["tomato", "mustard", "leaf", "mustard", "tomato"][i], 18)
for i in range(5):
    box("stack_box", (0.27, 0.27, 0.24), (-1.45 + 0.0 + (i % 3) * 0.3 - (0.15 if i > 2 else 0) + (0.3 if i > 2 else 0), BACK - 0.3, 1.78 + (0.25 if i > 2 else 0)), "cream" if i % 2 else "tomato", 0.02, taper=1.16)
for i in range(6):
    lathe("bowl", [(0.07, 0), (0.09, 0.02), (0.17, 0.1), (0.18, 0.12)], (0.55, BACK - 0.3, 1.65 + i * 0.045), "teal2" if i % 2 else "white", 24)
for i, x in enumerate([1.0, 1.24, 1.48]):
    cyl("jar", 0.1, 0.24, (x, BACK - 0.3, 1.78), ["pink", "cream", "leaf"][i])
    cyl("jar_lid", 0.105, 0.05, (x, BACK - 0.3, 1.92), "night")
lathe("wok", [(0.1, 0), (0.24, 0.05), (0.36, 0.17), (0.38, 0.2), (0.34, 0.18), (0.2, 0.07)], (-1.2, BACK - 0.5, 1.26), "iron", 32)
lathe("pot", [(0.25, 0), (0.27, 0.03), (0.27, 0.3), (0.29, 0.32)], (0.3, BACK - 0.45, 1.23), "iron", 28)
for x in (-2.6, 2.6):
    tube("cord", [(x, -0.35, 3.05), (x, -0.35, 2.98), (x, -0.35, 2.92), (x, -0.35, 2.86)], 0.012, "night")
    lathe("shade", [(0.2, 0), (0.205, 0.02), (0.065, 0.19), (0.04, 0.23)], (x, -0.35, 2.64), "tomato", 28)
    ball("lampglow", 0.08, (x, -0.35, 2.64), "lamp", u=14, v=8)

# counter
C = 1.31
DISH = [-1.55, 0.0, 1.55]
for i, x in enumerate(DISH):
    y = FRONT - 0.2
    box("tray", (0.62, 0.46, 0.04), (x, y, C + 0.02), "night", 0.02, live=f"dish_{i + 1}")
    box("noodlebox", (0.27, 0.27, 0.34), (x, y, C + 0.21), ["tomato", "teal2", "mustard"][i], 0.018, taper=1.3, live=f"dish_{i + 1}")
    for k in range(26):
        a, r = random.uniform(0, 6.28), random.uniform(0.02, 0.1)
        z = C + 0.4
        a2 = a + random.uniform(1.6, 3.4)
        pts = [(x + r * math.cos(a), y + r * math.sin(a), z - 0.04), (x + 0.12 * math.cos((a + a2) / 2), y + 0.12 * math.sin((a + a2) / 2), z + random.uniform(0.02, 0.1)), (x + 0.05 * math.cos(a2 + 1), y + 0.05 * math.sin(a2 + 1), z + random.uniform(0.04, 0.1)), (x + r * math.cos(a2), y + r * math.sin(a2), z - 0.04)]
        tube("noodle", pts, 0.013, ["mustard", "cream", "dough"][i], live=f"dish_{i + 1}")
    ball("tofu_top", 0.05, (x + 0.06, y - 0.05, C + 0.47), ["leaf", "tomato", "pink"][i], live=f"dish_{i + 1}", u=14, v=8)
    for s in (-1, 1):
        cyl("chopstick", 0.011, 0.42, (x - 0.02 + s * 0.022, y + 0.03, C + 0.53), "tomato" if i else "teal2", rot=(-0.35, 0.34 + s * 0.05, 0), n=8, b=0.004, live=f"dish_{i + 1}")
for i, x in enumerate([-2.72, -2.55]):
    lathe("table_sauce", bottle, (x, FRONT - 0.12, C), ["mustard", "tomato"][i], 18)

# lucky cat
cx, cy = 2.55, FRONT - 0.18
ball("cat_body", 0.2, (cx, cy, C + 0.18), "white", (0.95, 0.85, 1.05))
ball("cat_head", 0.17, (cx, cy - 0.02, C + 0.46), "white", (1.12, 0.95, 0.92))
for s in (-1, 1):
    lathe("cat_ear", [(0.062, 0), (0.05, 0.05), (0.008, 0.12)], (cx + s * 0.115, cy - 0.01, C + 0.555), "white", 14, rot=(0, s * 0.3, 0))
    lathe("cat_ear_in", [(0.036, 0), (0.028, 0.035), (0.005, 0.075)], (cx + s * 0.112, cy - 0.042, C + 0.57), "pink", 12, rot=(0, s * 0.3, 0))
    ball("cat_eye", 0.02, (cx + s * 0.065, cy - 0.17, C + 0.485), "night", (0.8, 0.5, 1.25), u=12, v=8)
    ball("cat_foot", 0.062, (cx + s * 0.09, cy - 0.15, C + 0.05), "white", (1, 1.3, 0.8), u=16, v=10)
    for k in (-1, 1):
        tube("whisker", [(cx + s * 0.09, cy - 0.165, C + 0.435 + k * 0.012), (cx + s * 0.14, cy - 0.17, C + 0.437 + k * 0.02), (cx + s * 0.2, cy - 0.16, C + 0.44 + k * 0.03), (cx + s * 0.24, cy - 0.15, C + 0.44 + k * 0.035)], 0.004, "night", n=4)
ball("cat_nose", 0.018, (cx, cy - 0.182, C + 0.448), "pink", (1.2, 0.6, 0.8), u=10, v=6)
ball("cat_arm", 0.055, (cx + 0.16, cy - 0.12, C + 0.2), "white", (0.8, 1, 1.3), u=16, v=10)
bm = bmesh.new()
for t in range(9):
    bm.verts.new((0, 0, 0))
bm.free()
ball("paw_arm", 0.055, (cx - 0.21, cy - 0.03, C + 0.36), "white", (0.9, 0.9, 2.3), live="paw", u=16, v=12)
ball("paw_hand", 0.068, (cx - 0.215, cy - 0.045, C + 0.5), "white", (1, 1, 0.85), live="paw", u=16, v=10)
put("collar", torus("collar", 0.125, 0.021, "tomato", nu=30, nv=8), "tomato", (cx, cy - 0.01, C + 0.335), (0.1, 0, 0))
ball("bell", 0.032, (cx, cy - 0.15, C + 0.31), "mustard", u=14, v=8)

# street furniture
for x in (-1.9, -0.35, 1.2):
    y = -2.75 + abs(x) * 0.05
    cyl("stool_seat", 0.27, 0.11, (x, y, 0.86), "tomato" if x > -1 else "mustard", b=0.045)
    cyl("stool_ring", 0.275, 0.03, (x, y, 0.8), "steel", b=0.01)
    cyl("stool_leg", 0.045, 0.76, (x, y, 0.42), "steel")
    lathe("stool_foot", [(0.24, 0), (0.25, 0.02), (0.08, 0.07), (0.05, 0.1)], (x, y, 0.035), "steel")
    put("stool_rest", torus("stool_rest", 0.17, 0.014, "steel", nu=28, nv=8), "steel", (x, y, 0.32))
for s in (-1, 1):
    box("aframe", (0.82, 0.05, 1.12), (-3.75, -2.55 + s * 0.17, 0.58), "wood", 0.02, rot=(-s * 0.26, 0, 0))
box("aframe_board", (0.68, 0.02, 0.86), (-3.75, -2.755, 0.62), "chalk", 0.005, rot=(-0.26 + 0.52, 0, 0) if False else (0.26, 0, 0))
crate_x, crate_y = 3.85, -1.75
for k in range(3):
    for s in (-1, 1):
        box("crate_side", (0.86, 0.04, 0.13), (crate_x, crate_y + s * 0.31, 0.12 + k * 0.16), "wood", 0.012)
        box("crate_end", (0.04, 0.6, 0.13), (crate_x + s * 0.41, crate_y, 0.12 + k * 0.16), "wood", 0.012)
box("crate_base", (0.84, 0.6, 0.04), (crate_x, crate_y, 0.07), "wood", 0.01)
for i in range(5):
    box("cube", (0.27, 0.27, 0.27), (crate_x - 0.26 + (i % 3) * 0.27, crate_y - 0.13 + (i // 3) * 0.27, 0.43 + 0.02 * (i % 2)), "tofu", 0.014, rot=(0, 0, random.uniform(-0.15, 0.15)))
box("cube_top", (0.27, 0.27, 0.27), (crate_x - 0.05, crate_y - 0.02, 0.73), "tofu", 0.014, rot=(0, 0, 0.5))
lathe("pot_plant", [(0.2, 0), (0.22, 0.03), (0.29, 0.42), (0.32, 0.44), (0.32, 0.5), (0.27, 0.5), (0.26, 0.45)], (-3.7, -0.75, 0.03), "mustard", 28)
for k in range(15):
    a = k * 2.4
    L = random.uniform(0.55, 1.0)
    bm = bmesh.new()
    prev = None
    for t in range(9):
        u = t / 8
        w = 0.085 * math.sin(math.pi * min(1, u * 0.93 + 0.07)) + 0.004
        c = Vector((0.1 * u + L * 0.55 * u * u, 0, L * (u - 0.32 * u * u)))
        row = [bm.verts.new(c + Vector((0, -w, 0.02))), bm.verts.new(c), bm.verts.new(c + Vector((0, w, 0.02)))]
        if prev:
            bm.faces.new((prev[0], prev[1], row[1], row[0]))
            bm.faces.new((prev[1], prev[2], row[2], row[1]))
        prev = row
    lf = put("leaf", from_bm(bm, "leaf"), "leaf", (-3.7, -0.75, 0.46), (0, 0, a))
    lm = lf.modifiers.new("s", "SOLIDIFY")
    lm.thickness = 0.014
for i, (x, y) in enumerate([(-2.95, FRONT - 1.12), (2.95, FRONT - 1.12)]):
    tube("lantern_cord", [(x, y, 2.8), (x, y, 2.5), (x, y, 2.45), (x, y, 2.36)], 0.008, "night")
    ribs = [(0.09, 0)] + [(0.09 + 0.14 * math.sin(math.pi * (t + 0.5) / 9) - (0.008 if t % 2 else 0), 0.02 + 0.34 * (t + 0.5) / 9) for t in range(9)] + [(0.09, 0.38)]
    lathe("lantern", ribs, (x, y, 1.96), "lantern", 28, live=f"lantern_{i}")
    cyl("lantern_cap", 0.1, 0.04, (x, y, 2.35), "night", live=f"lantern_{i}")
    cyl("lantern_cup", 0.1, 0.04, (x, y, 1.95), "night", live=f"lantern_{i}")

# boards are drawn live on the page, so here they are only frames and named places
for i, x in enumerate([-1.72, 0.0, 1.72]):
    box("board_frame", (1.62, 0.08, 0.98), (x, BACK - 0.13, 2.5), "night", 0.03, seg=3)
    e = bpy.data.objects.new(f"board_{i + 1}", None)
    e.location = (x, BACK - 0.178, 2.5)
    col.objects.link(e)
e = bpy.data.objects.new("chalk", None)
e.location, e.rotation_euler = (-3.75, -2.768, 0.622), (0.26, 0, 0)
col.objects.link(e)
e = bpy.data.objects.new("steam", None)
e.location = (-2.35, 0.7, 4.3)
col.objects.link(e)


def light(kind, name, loc, energy, color, size=0.5, rot=(0, 0, 0), size_y=None):
    l = bpy.data.lights.new(name, kind)
    l.energy, l.color = energy, hexcol(color)[:3]
    if kind == "AREA":
        l.size = size
        if size_y:
            l.shape, l.size_y = "RECTANGLE", size_y
    else:
        l.shadow_soft_size = size
    o = bpy.data.objects.new(name, l)
    o.location, o.rotation_euler = loc, rot
    col.objects.link(o)


light("AREA", "kitchen", (0, 0.2, 3.0), 330, "#FFC98A", 5.0, (0, 0, 0), 1.6)
for x in (-1.75, 0.0, 1.75):
    light("POINT", "heat", (x, -0.35, 2.4), 42, "#FFB067", 0.09)
light("AREA", "boards", (0, 0.9, 2.95), 60, "#FFF0D0", 5.0, (math.radians(38), 0, 0), 0.3)
light("AREA", "awning_strip", (0, FRONT - 0.75, 2.66), 75, "#FFC37A", 5.6, (0, 0, 0), 0.12)
light("AREA", "sign_wash", (-0.55, FRONT - 1.5, 4.4), 45, "#FFD79A", 3.4, (math.radians(62), 0, 0), 0.4)
for x in (-2.95, 2.95):
    light("POINT", "lantern", (x, FRONT - 1.45, 2.1), 28, "#FF5A3C", 0.2)
light("AREA", "moon", (-6, -7, 9), 900, "#8FA6FF", 4.0, (math.radians(38), 0, math.radians(-38)))
light("AREA", "pink_rim", (7, 3.5, 5.5), 520, "#FF6FA8", 3.0, (math.radians(62), 0, math.radians(118)))
light("AREA", "donut_key", (4.6, -4.6, 6.4), 130, "#FFE1C0", 1.6, (math.radians(52), 0, math.radians(26)))
world = bpy.data.worlds.new("w")
scene.world = world
world.node_tree.nodes["Background"].inputs[0].default_value = hexcol("#4B2A78")
world.node_tree.nodes["Background"].inputs[1].default_value = 0.42

scene.render.engine = "CYCLES"
pref = bpy.context.preferences.addons["cycles"].preferences
try:
    if "--quick" in args or "--cpu" in args:
        raise TypeError
    pref.compute_device_type = "METAL"
    pref.get_devices()
    for d in pref.devices:
        d.use = d.type != "CPU"
    scene.cycles.device = "GPU"
except TypeError:
    pass

if LOOK:
    cams = {"hero": ((-6.6, -11.4, 2.3), (-0.1, -0.4, 2.35), 38), "counter": ((0.6, -5.0, 2.5), (0.3, -0.6, 1.75), 32), "donut": ((4.4, -5.6, 5.0), (2.3, 0, 4.3), 40), "cat": ((3.0, -3.5, 2.0), (2.2, -1.2, 1.6), 50)}
    pos, at, lens = cams[LOOK]
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = lens
    cam.location = pos
    cam.rotation_euler = (Vector(at) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    col.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 900, 650
    if "--quick" in args:
        scene.render.engine = "BLENDER_EEVEE"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.filepath = str(OUT / f"look-{LOOK}.png")
    bpy.ops.render.render(write_still=True)
    sys.exit()

exec(compile((Path(__file__).parent / "bake.py").read_text(), "bake.py", "exec"))
