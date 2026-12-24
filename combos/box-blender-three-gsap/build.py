"""Models the takeaway box scene, bakes the counter's light with Cycles and exports box.glb."""
import math
import os
import random
import subprocess

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "assets")

H = 1.45
WB, DB = 0.72, 0.55
WT, DT = 0.98, 0.76
T = 0.045
TENT = math.radians(12)


def linear(hex_colour):
    def channel(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return tuple(channel(int(hex_colour[i : i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


def material(name, hex_colour, rough=0.5, metal=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = linear(hex_colour)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return m


def palette():
    return {
        "tomato": material("tomato", "E4342B", 0.32),
        "cream": material("cream", "FFF6E0", 0.55),
        "teal": material("teal", "1F8A83", 0.16),
        "teal2": material("teal2", "1A7C78", 0.16),
        "grout": material("grout", "BFD8C8", 0.8),
        "wood": material("wood", "8A3F2C", 0.35),
        "noodle": material("noodle", "FFC22E", 0.38),
        "aubergine": material("aubergine", "2B1230", 0.2),
        "brass": material("brass", "E0B264", 0.28, 1.0),
        "scallion": material("scallion", "55B04A", 0.45),
        "yolk": material("yolk", "FF8A00", 0.25),
        "egg": material("egg", "FFF9EC", 0.22),
        "pink": material("pink", "FF5C8A", 0.4),
    }


def link(obj, parent=None):
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def empty(name, location=(0, 0, 0), rot_z=0.0, parent=None):
    e = link(bpy.data.objects.new(name, None), parent)
    e.location = location
    e.rotation_euler.z = rot_z
    return e


def mesh_object(name, verts, faces, mats, face_mats=None, parent=None, smooth=35):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    for m in mats:
        mesh.materials.append(m)
    if face_mats:
        for poly, index in zip(mesh.polygons, face_mats):
            poly.material_index = index
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(smooth))
    return link(bpy.data.objects.new(name, mesh), parent)


def bevel(obj, width, segments=3):
    mod = obj.modifiers.new("bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(40)
    graph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(graph))
    obj.modifiers.clear()
    obj.data = mesh
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(50))
    return obj


def spline(points, per_segment, closed=False):
    pts = [Vector(p) for p in points]
    n = len(pts)
    out = []
    for i in range(n if closed else n - 1):
        p0 = pts[(i - 1) % n] if closed or i > 0 else pts[0]
        p1, p2 = pts[i], pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if closed or i + 2 < n else pts[-1]
        for s in range(per_segment):
            t = s / per_segment
            out.append(
                0.5
                * (
                    2 * p1
                    + (p2 - p0) * t
                    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                    + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t
                )
            )
    if not closed:
        out.append(pts[-1])
    return out


def tube(name, points, radius, mat, sides=8, closed=False, parent=None):
    """A round strand along points; radius is a number or a function of 0..1."""
    r = radius if callable(radius) else (lambda _t: radius)
    n = len(points)
    verts, faces = [], []
    normal = None
    for i, p in enumerate(points):
        ahead = points[(i + 1) % n] if closed else points[min(i + 1, n - 1)]
        behind = points[(i - 1) % n] if closed else points[max(i - 1, 0)]
        tangent = (ahead - behind).normalized()
        if normal is None:
            normal = tangent.orthogonal().normalized()
        else:
            normal = (normal - tangent * normal.dot(tangent)).normalized()
        side = tangent.cross(normal)
        for k in range(sides):
            a = math.tau * k / sides
            verts.append(p + (normal * math.cos(a) + side * math.sin(a)) * r(i / (n - 1)))
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for k in range(sides):
            m = (k + 1) % sides
            faces.append((i * sides + k, i * sides + m, j * sides + m, j * sides + k))
    if not closed:
        faces.append(tuple(range(sides))[::-1])
        faces.append(tuple(range((n - 1) * sides, n * sides)))
    return mesh_object(name, verts, faces, [mat], parent=parent, smooth=60)


def plate(name, outline, thickness, mats, inner_mat=0, parent=None, edge=0.012):
    """A flat shape in the XZ plane, thick along Y; the +Y face takes inner_mat."""
    n = len(outline)
    h = thickness / 2
    verts = [(x, -h, z) for x, z in outline] + [(x, h, z) for x, z in outline]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))[::-1]]
    face_mats = [0, inner_mat]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, i + n, j + n, j))
        face_mats.append(0)
    obj = mesh_object(name, verts, faces, mats, face_mats, parent)
    return bevel(obj, edge, 2)


def arc(cx, cz, r, a0, a1, steps):
    return [
        (cx + r * math.cos(a0 + (a1 - a0) * i / steps), cz + r * math.sin(a0 + (a1 - a0) * i / steps))
        for i in range(steps + 1)
    ]


def rounded_rect(cx, cy, w, h, r, steps=5):
    pts = []
    for sx, sy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        pts += arc(cx + sx * (w / 2 - r), cy + sy * (h / 2 - r), r, math.radians(a), math.radians(a + 90), steps)
    return pts


def slab(name, outline, z0, z1, mat, edge, parent=None):
    n = len(outline)
    verts = [(x, y, z0) for x, y in outline] + [(x, y, z1) for x, y in outline]
    faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, j + n, i + n))
    return bevel(mesh_object(name, verts, faces, [mat], parent=parent), edge, 3)


def build_counter(p):
    parts = [
        slab("base", rounded_rect(0, 0, 4.5, 3.4, 0.45, 8), -0.5, -0.075, p["wood"], 0.09),
        slab("grout", rounded_rect(0, 0, 4.3, 3.2, 0.34, 8), -0.09, -0.028, p["grout"], 0.012),
    ]
    cols, rows, span_x, span_y = 7, 5, 4.18, 3.08
    step_x, step_y = span_x / cols, span_y / rows
    for i in range(cols):
        for j in range(rows):
            x, y = -span_x / 2 + step_x * (i + 0.5), -span_y / 2 + step_y * (j + 0.5)
            corner = i in (0, cols - 1) and j in (0, rows - 1)
            r = 0.13 if corner else 0.05
            mat = p["teal"] if (i + j) % 2 else p["teal2"]
            parts.append(slab("tile", rounded_rect(x, y, step_x - 0.035, step_y - 0.035, r), -0.06, 0.0, mat, 0.022))
    parts.append(slab("rest", rounded_rect(0.95, -1.22, 0.16, 0.46, 0.075), 0.0, 0.11, p["cream"], 0.045))
    return parts


def width_at(z):
    return WB + (WT - WB) * z / H


def depth_at(z):
    return DB + (DT - DB) * z / H


def build_body(p, lift=0.004):
    def ring(w, d, z):
        return [(-w, -d, z), (w, -d, z), (w, d, z), (-w, d, z)]

    verts = ring(WB, DB, lift) + ring(WT, DT, H) + ring(WB - T, DB - T, lift + T) + ring(WT - T, DT - T, H)
    faces, mats = [(3, 2, 1, 0), (8, 9, 10, 11)], [0, 1]
    for i in range(4):
        j = (i + 1) % 4
        faces.append((i, j, 4 + j, 4 + i))
        mats.append(0)
        faces.append((8 + j, 8 + i, 12 + i, 12 + j))
        mats.append(1)
        faces.append((4 + i, 4 + j, 12 + j, 12 + i))
        mats.append(1)
    body = mesh_object("body", verts, faces, [p["tomato"], p["cream"]], mats)
    bm = bmesh.new()
    bm.from_mesh(body.data)
    long_edges = [e for e in bm.edges if e.calc_length() > 0.3]
    bmesh.ops.subdivide_edges(bm, edges=long_edges, cuts=11, use_grid_fill=True)
    bm.to_mesh(body.data)
    bm.free()
    return bevel(body, 0.018, 3)


def on_front(u, z, out=0.006):
    return Vector((u, -depth_at(z) - out, z))


def build_drawing(p):
    """Our own picture: a bowl, noodles rising out of it, two sticks."""
    strokes = []

    def stroke(flat, radius=0.022, closed=False):
        pts = spline([(u, z, 0) for u, z in flat], 8, closed)
        obj = tube("drawing", [on_front(v.x, v.y, radius * 0.25) for v in pts], radius, p["cream"], 8, closed)
        strokes.append(obj)

    bowl = arc(0, 0.6, 0.36, math.pi, math.tau, 12)
    stroke([(x, 0.6 + (z - 0.6) * 0.82) for x, z in bowl], 0.028)
    stroke([(-0.4, 0.6), (-0.2, 0.605), (0, 0.6), (0.2, 0.605), (0.4, 0.6)], 0.028)
    stroke([(-0.13, 0.3), (0, 0.255), (0.13, 0.3)], 0.022)
    for x in (-0.17, 0.0, 0.17):
        stroke([(x, 0.66), (x + 0.05, 0.73), (x - 0.045, 0.82), (x + 0.045, 0.91), (x, 0.97)])
    stroke([(-0.3, 0.98), (0.0, 1.06), (0.47, 1.2)], 0.019)
    stroke([(-0.3, 0.92), (0.0, 0.99), (0.48, 1.09)], 0.019)
    for u, z in ((-0.5, 0.92), (0.5, 0.78), (-0.46, 0.36), (0.44, 0.3)):
        stroke([(u - 0.04, z), (u + 0.04, z)], 0.016)
        stroke([(u, z - 0.04), (u, z + 0.04)], 0.016)
    return strokes


def flap_outline(base_half, tip_half, length, r=0.16):
    return (
        [(-base_half, 0.0), (base_half, 0.0)]
        + arc(tip_half - r, length - r, r, 0, math.pi / 2, 6)
        + arc(-tip_half + r, length - r, r, math.pi / 2, math.pi, 6)
    )


def build_flaps(p):
    flaps = {}
    long_len = DT / math.cos(TENT) - 0.008
    mats = [p["tomato"], p["cream"]]
    for name, pos, rot, outline in (
        ("front", (0, -DT, H + 0.035), 0.0, flap_outline(WT, 0.78, long_len)),
        ("back", (0, DT, H + 0.035), math.pi, flap_outline(WT, 0.78, long_len)),
        ("left", (-WT, 0, H), -math.pi / 2, flap_outline(DT - 0.035, 0.52, 0.56)),
        ("right", (WT, 0, H), math.pi / 2, flap_outline(DT - 0.035, 0.52, 0.56)),
    ):
        hinge = empty("hinge_" + name, pos, rot)
        flap = plate("flap_" + name, outline, 0.03, mats, 1, hinge)
        stripe = [Vector((x, -0.018, z)) for x, z in ((-0.36, 0.3), (-0.12, 0.33), (0.12, 0.3), (0.36, 0.33))]
        if name in ("front", "back"):
            tube("flapmark_" + name, spline(stripe, 8), 0.018, p["cream"], parent=flap)
        flaps[name] = flap
    return flaps


def build_handle(p):
    pivot = 1.12
    x = width_at(pivot) + 0.035
    half = [(x, 0, 0), (1.09, 0, 0.42), (0.9, 0, 0.82), (0.45, 0, 1.05), (0, 0, 1.11)]
    path = half + [(-a, b, c) for a, b, c in half[-2::-1]]
    handle = empty("handle", (0, 0, pivot))
    tube("wire", spline(path, 10), 0.024, p["brass"], 10, parent=handle)
    rivets = []
    for side in (-1, 1):
        r = tube(
            "rivet",
            [Vector((side * (x - 0.05), 0, pivot)), Vector((side * (x + 0.012), 0, pivot))],
            lambda t: 0.085 if t < 0.5 else 0.072,
            p["brass"],
            20,
        )
        rivets.append(bevel(r, 0.012, 2))
    return handle, rivets


def build_food(p):
    rng = random.Random(7)
    food = []

    def dome(x, y):
        return 1.17 + 0.19 * max(0.0, 1 - (x / 0.86) ** 2 - (y / 0.66) ** 2)

    n = 40
    rim = [(0.875 * math.cos(math.tau * i / n), 0.655 * math.sin(math.tau * i / n)) for i in range(n)]
    squared = [(math.copysign(abs(x / 0.875) ** 0.45, x) * 0.875, math.copysign(abs(y / 0.655) ** 0.45, y) * 0.655) for x, y in rim]
    food.append(slab("bed", squared, 1.02, 1.14, p["noodle"], 0.03))

    for _ in range(95):
        a0 = rng.uniform(0, math.tau)
        cx, cy = rng.uniform(-0.62, 0.62), rng.uniform(-0.44, 0.44)
        rx, ry = rng.uniform(0.12, 0.34), rng.uniform(0.1, 0.27)
        sweep = rng.uniform(2.6, 5.2)
        lift = rng.uniform(-0.07, 0.035)
        ctrl = []
        for i in range(9):
            a = a0 + sweep * i / 8
            wob = 1 + 0.2 * math.sin(i * 2.4 + a0)
            x = max(-0.83, min(0.83, cx + rx * wob * math.cos(a)))
            y = max(-0.62, min(0.62, cy + ry * wob * math.sin(a)))
            ctrl.append((x, y, dome(x, y) + lift + 0.025 * math.sin(i * 1.7 + a0)))
        food.append(tube("noodle", spline(ctrl, 4), 0.029, p["noodle"], 7))

    def placed(obj, at, tilt_x=0.0, tilt_y=0.0, spin=0.0):
        rot = Matrix.Rotation(tilt_x, 4, "X") @ Matrix.Rotation(tilt_y, 4, "Y") @ Matrix.Rotation(spin, 4, "Z")
        obj.data.transform(Matrix.Translation(at) @ rot)
        food.append(obj)

    def oval(rx, ry, steps=36):
        return [(rx * math.cos(math.tau * i / steps), ry * math.sin(math.tau * i / steps)) for i in range(steps)]

    egg_at = (-0.42, 0.02, 1.345)
    placed(slab("egg", oval(0.27, 0.2), -0.07, 0.025, p["egg"], 0.05), egg_at, 0.3, -0.12, 0.35)
    placed(slab("yolk", oval(0.13, 0.105), 0.0, 0.05, p["yolk"], 0.022), egg_at, 0.3, -0.12, 0.35)

    petals = [
        ((0.2 + 0.016 * math.cos(9 * a)) * math.cos(a), (0.2 + 0.016 * math.cos(9 * a)) * math.sin(a))
        for a in (math.tau * i / 72 for i in range(72))
    ]
    naruto_at = (0.43, -0.12, 1.355)
    placed(slab("naruto", petals, -0.03, 0.035, p["egg"], 0.012), naruto_at, 0.34, 0.14)
    swirl = [
        Vector(((0.012 + 0.0085 * a) * math.cos(a), (0.012 + 0.0085 * a) * math.sin(a), 0.037))
        for a in (i * 0.22 for i in range(68))
    ]
    placed(tube("swirl", swirl, 0.017, p["pink"], 6), naruto_at, 0.34, 0.14)

    for _ in range(22):
        x, y = rng.uniform(-0.2, 0.34), rng.uniform(-0.42, 0.38)
        ring = [Vector((0.042 * math.cos(math.tau * i / 12), 0.042 * math.sin(math.tau * i / 12), 0)) for i in range(12)]
        placed(tube("scallion", ring, 0.017, p["scallion"], 6, True), (x, y, dome(x, y) + 0.04), rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5))
    return food


def build_chopsticks(p):
    """Origin at the pinch point, sticks running up +Z, so a pose is one transform."""
    group = empty("chopsticks")
    for side in (-1, 1):
        a, b = Vector((side * 0.035, 0, -0.06)), Vector((side * 0.15, 0, 1.86))
        pts = [a.lerp(b, i / 16) for i in range(17)]
        tube("stick", pts, lambda t: 0.022 + 0.028 * t, p["aubergine"], 12, parent=group)
        for at, size in ((0.82, 0.05), (0.86, 0.051)):
            band = [a.lerp(b, at), a.lerp(b, at + 0.022)]
            tube("band", band, size, p["brass"] if at > 0.84 else p["cream"], 14, parent=group)
    return group


def build_lift(p):
    """Noodles draped over the sticks, 1 unit long, so scaling Z sets how far they hang."""
    rng = random.Random(11)
    group = empty("lift")
    for i in range(13):
        x = -0.13 + 0.26 * i / 12 + rng.uniform(-0.015, 0.015)
        y = rng.uniform(-0.05, 0.05)
        phase = rng.uniform(0, math.tau)
        over = rng.uniform(0.045, 0.07)
        ctrl = [(x * 0.8, y + 0.09, -rng.uniform(0.08, 0.3)), (x * 0.7, y + 0.06, 0.02), (x * 0.65, y, over)]
        for k in range(8):
            t = k / 7
            z = 0.02 - t * rng.uniform(0.96, 1.04)
            flare = 1 + 0.9 * t
            ctrl.append(
                (
                    x * flare + 0.045 * t * math.sin(t * 11 + phase),
                    y - 0.07 + 0.045 * t * math.cos(t * 9 + phase),
                    z,
                )
            )
        tube("strand", spline(ctrl, 5), 0.023, p["noodle"], 7, parent=group)
    return group


def join(name, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    objects[0].name = name
    return objects[0]


def build_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    p = palette()
    counter = join("counter", build_counter(p))
    body = build_body(p)
    drawing = join("drawing", build_drawing(p))
    flaps = build_flaps(p)
    handle, rivets = build_handle(p)
    rivets = join("rivets", rivets)
    food = join("food", build_food(p))
    chopsticks = build_chopsticks(p)
    lift = build_lift(p)
    return {
        "counter": counter,
        "body": body,
        "drawing": drawing,
        "rivets": rivets,
        "food": food,
        "flaps": flaps,
        "handle": handle,
        "chopsticks": chopsticks,
        "lift": lift,
    }


def use_cycles(samples):
    import addon_utils

    addon_utils.enable("cycles", default_set=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.cycles.device = "GPU"
    scene.cycles.samples = samples
    scene.cycles.seed = 3
    return scene


def lamps():
    world = bpy.data.worlds.new("night")
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = linear("6B3A62")
    bg.inputs["Strength"].default_value = 0.75
    bpy.context.scene.world = world

    def area(name, colour, energy, size, at, target=(0, 0, 0.6)):
        light = bpy.data.lights.new(name, "AREA")
        light.color = linear(colour)[:3]
        light.energy = energy
        light.size = size
        obj = link(bpy.data.objects.new(name, light))
        obj.location = at
        obj.rotation_euler = (Vector(target) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        return obj

    area("lamp", "FFC27A", 150, 1.3, (1.5, -1.3, 3.6))
    area("fill", "FFD9E6", 30, 2.5, (-3.4, -2.2, 2.0))
    area("rim", "FF8A4C", 45, 0.8, (-1.6, 2.4, 2.6))


def hide(obj, hidden=True):
    obj.hide_render = hidden
    for child in obj.children_recursive:
        child.hide_render = hidden


def close_box(scene_parts):
    for name, flap in scene_parts["flaps"].items():
        flap.rotation_euler.x = -(math.pi / 2 - (TENT if name in ("front", "back") else 0))


def bake_counter(parts, size=1024):
    """Diffuse light without colour, halved so bright spots survive an 8-bit image."""
    counter = parts["counter"]
    bpy.ops.object.select_all(action="DESELECT")
    counter.select_set(True)
    bpy.context.view_layer.objects.active = counter
    for layer in list(counter.data.uv_layers):
        counter.data.uv_layers.remove(layer)
    counter.data.uv_layers.new(name="light")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.003)
    bpy.ops.object.mode_set(mode="OBJECT")

    image = bpy.data.images.new("light", size, size, float_buffer=True)
    nodes = []
    for m in counter.data.materials:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        m.node_tree.nodes.active = node
        nodes.append((m, node))
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=6)
    for m, node in nodes:
        m.node_tree.nodes.remove(node)

    px = np.empty(size * size * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    rgb = px.reshape(size, size, 4)[:, :, :3]
    for _ in range(2):
        rgb = (rgb * 2 + np.roll(rgb, 1, 0) + np.roll(rgb, -1, 0) + np.roll(rgb, 1, 1) + np.roll(rgb, -1, 1)) / 6
    half = np.clip(rgb * 0.5, 0, 1)
    srgb = np.where(half <= 0.0031308, half * 12.92, 1.055 * np.power(half, 1 / 2.4) - 0.055)
    out = bpy.data.images.new("light8", size, size)
    out.pixels.foreach_set(np.dstack([srgb, np.ones((size, size))]).astype(np.float32).ravel())
    png = os.path.join(OUT, "light.png")
    out.filepath_raw = png
    out.file_format = "PNG"
    out.save()
    subprocess.run(["cwebp", "-quiet", "-q", "88", png, "-o", os.path.join(OUT, "light.webp")], check=True)
    os.remove(png)


def bake_occlusion(objects, floor=0.56):
    """Writes ambient occlusion into vertex colours, so crevices stay dark in the browser."""
    bpy.context.scene.world.light_settings.distance = 0.45
    for obj in objects:
        attr = obj.data.color_attributes.new("shade", "FLOAT_COLOR", "POINT")
        obj.data.color_attributes.active_color = attr
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
        data = np.empty(len(obj.data.vertices) * 4, dtype=np.float32)
        attr.data.foreach_get("color", data)
        data = data.reshape(-1, 4)
        data[:, :3] = floor + (1 - floor) * np.power(np.clip(data[:, :3], 0, 1), 0.8)
        data[:, 3] = 1
        attr.data.foreach_set("color", data.ravel())


def export():
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, "box.glb"),
        export_format="GLB",
        export_vertex_color="ACTIVE",
        export_texcoords=True,
        export_lights=False,
        export_cameras=False,
    )


def main():
    os.makedirs(OUT, exist_ok=True)
    parts = build_scene()
    use_cycles(160)
    lamps()
    close_box(parts)
    hidden = [parts["food"], parts["chopsticks"], parts["lift"], parts["handle"]]
    for obj in hidden:
        hide(obj)
    bake_counter(parts)
    for obj in hidden:
        hide(obj, False)

    # Food occlusion is baked with the box open; the flaps are moved out of the way.
    for flap in parts["flaps"].values():
        flap.rotation_euler.x = math.radians(125)
    hide(parts["chopsticks"])
    hide(parts["lift"])
    bpy.context.scene.cycles.samples = 96
    bake_occlusion([parts["food"], parts["body"]])
    hide(parts["chopsticks"], False)
    hide(parts["lift"], False)
    for flap in parts["flaps"].values():
        flap.rotation_euler.x = 0
    export()
    print("wrote", os.path.join(OUT, "box.glb"))


if __name__ == "__main__":
    main()
