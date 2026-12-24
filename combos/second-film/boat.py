import argparse
import math
import os
import random
import sys
import time

import bpy
import numpy as np
from mathutils import Vector, noise
from mathutils.geometry import tessellate_polygon

FPS = 30
FRAMES = 300
TAU = math.tau
rng = random.Random(7)
animators = []


def srgb(hexcol):
    def lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(lin(int(hexcol[i:i + 2], 16) / 255) for i in (0, 2, 4))


# ---------------------------------------------------------------- materials

def paper(name, col, rough=0.88, fibre=1.0, trans=0.0, trans_col=None, emit=0.0, emit_col=None,
          gradient=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    out = N('ShaderNodeOutputMaterial')
    tc = N('ShaderNodeTexCoord')

    def noise_tex(scale, detail, stretch=(1, 1, 1), rot=0.0):
        mp = N('ShaderNodeMapping')
        mp.inputs['Rotation'].default_value = (0, rot, 0)
        L(tc.outputs['Object'], mp.inputs['Vector'])
        sc = N('ShaderNodeMapping')
        sc.inputs['Scale'].default_value = stretch
        L(mp.outputs['Vector'], sc.inputs['Vector'])
        n = N('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = 0.6
        L(sc.outputs['Vector'], n.inputs['Vector'])
        return n.outputs['Fac']

    def math_node(op, a, b=None):
        m = N('ShaderNodeMath')
        m.operation = op
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                L(v, m.inputs[i])
        return m.outputs[0]

    mottle = noise_tex(1.6, 3)
    grain = noise_tex(38, 2)
    fib_a = noise_tex(9, 2, (1, 1, 6), 0.5)
    fib_b = noise_tex(9, 2, (6, 1, 1), -0.35)
    # fibres are the thin ridges of stretched noise, not the noise itself
    ridges = []
    for f in (fib_a, fib_b):
        r = math_node('ABSOLUTE', math_node('SUBTRACT', f, 0.5))
        r = math_node('SUBTRACT', 1.0, math_node('MULTIPLY', r, 22.0))
        ridges.append(math_node('MAXIMUM', r, 0.0))
    fibres = math_node('ADD', ridges[0], ridges[1])

    fac = math_node('ADD', 1.0, math_node('MULTIPLY', math_node('SUBTRACT', mottle, 0.5), 0.5 * fibre))
    fac = math_node('ADD', fac, math_node('MULTIPLY', math_node('SUBTRACT', grain, 0.5), 0.55 * fibre))
    fac = math_node('ADD', fac, math_node('MULTIPLY', fibres, 0.16 * fibre))

    rgb = N('ShaderNodeRGB')
    rgb.outputs[0].default_value = (*col, 1)
    base = rgb.outputs[0]
    if gradient:
        low_col, z0, z1 = gradient
        sep = N('ShaderNodeSeparateXYZ')
        L(tc.outputs['Object'], sep.inputs[0])
        mr = N('ShaderNodeMapRange')
        mr.interpolation_type = 'SMOOTHSTEP'
        mr.inputs['From Min'].default_value = z0
        mr.inputs['From Max'].default_value = z1
        L(sep.outputs['Z'], mr.inputs['Value'])
        mix = N('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.inputs[6].default_value = (*low_col, 1)
        L(base, mix.inputs[7])
        L(mr.outputs['Result'], mix.inputs[0])
        base = mix.outputs[2]
    colm = N('ShaderNodeVectorMath')
    colm.operation = 'SCALE'
    L(base, colm.inputs[0])
    L(fac, colm.inputs['Scale'])
    colour = colm.outputs[0]

    bump = N('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.55 * fibre
    bump.inputs['Distance'].default_value = 0.014
    height = math_node('ADD', grain, math_node('MULTIPLY', fibres, 0.6))
    height = math_node('ADD', height, math_node('MULTIPLY', mottle, 2.0))
    L(height, bump.inputs['Height'])

    bsdf = N('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Specular IOR Level'].default_value = 0.2
    L(colour, bsdf.inputs['Base Color'])
    L(bump.outputs['Normal'], bsdf.inputs['Normal'])
    if emit:
        if emit_col:
            bsdf.inputs['Emission Color'].default_value = (*emit_col, 1)
        else:
            L(colour, bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = emit
    shader = bsdf.outputs[0]
    if trans:
        tb = N('ShaderNodeBsdfTranslucent')
        if trans_col:
            tm = N('ShaderNodeVectorMath')
            tm.operation = 'SCALE'
            tm.inputs[0].default_value = trans_col
            L(fac, tm.inputs['Scale'])
            L(tm.outputs[0], tb.inputs['Color'])
        else:
            L(colour, tb.inputs['Color'])
        L(bump.outputs['Normal'], tb.inputs['Normal'])
        ms = N('ShaderNodeMixShader')
        ms.inputs[0].default_value = trans
        L(shader, ms.inputs[1])
        L(tb.outputs[0], ms.inputs[2])
        shader = ms.outputs[0]
    L(shader, out.inputs['Surface'])
    return mat


# ---------------------------------------------------------------- mesh helpers

def link(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def mesh_obj(name, verts, faces, mats, midx=None, parent=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    for m in mats:
        me.materials.append(m)
    if midx:
        me.polygons.foreach_set('material_index', midx)
    me.update()
    return link(bpy.data.objects.new(name, me), parent)


def empty(name, loc=(0, 0, 0), parent=None):
    e = link(bpy.data.objects.new(name, None), parent)
    e.location = loc
    return e


def cut(name, loops, thick, face, edge, loc=(0, 0, 0), parent=None):
    """A sheet cut to 2D outlines in XZ (first loop outer, the rest holes), front at y=0."""
    pts = [Vector((x, z, 0)) for loop in loops for x, z in loop]
    tris = tessellate_polygon([[Vector((x, z, 0)) for x, z in loop] for loop in loops])
    n = len(pts)
    verts = [Vector((p.x, 0, p.y)) for p in pts] + [Vector((p.x, thick, p.y)) for p in pts]
    faces, midx = [], []
    for t in tris:
        a, b, c = (verts[i] for i in t)
        t = tuple(t) if (b - a).cross(c - a).y < 0 else tuple(reversed(t))
        faces.append(t)
        faces.append(tuple(i + n for i in reversed(t)))
        midx += [0, 0]
    start = 0
    for loop in loops:
        k = len(loop)
        for i in range(k):
            a, b = start + i, start + (i + 1) % k
            faces.append((a, b, b + n, a + n))
            midx.append(1)
        start += k
    o = mesh_obj(name, verts, faces, [face, edge], midx, parent)
    o.location = loc
    return o


def strip(name, pts, width, mat, parent=None):
    """A thin round thread or crease along a polyline."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = width
    cu.bevel_resolution = 2
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1)
    cu.materials.append(mat)
    return link(bpy.data.objects.new(name, cu), parent)


def circle(cx, cz, r, n=96, wob=0.0, seed=0):
    out = []
    for i in range(n):
        a = TAU * i / n
        rr = r * (1 + wob * noise.noise(Vector((math.cos(a) * 1.7 + seed, math.sin(a) * 1.7, seed))))
        out.append((cx + rr * math.cos(a), cz + rr * math.sin(a)))
    return out


# ---------------------------------------------------------------- sea

def crest(u, seed):
    """0 in the trough, 1 at a sharp leaning peak."""
    cell = math.floor(u)
    s = u - cell
    s = s + 0.11 * math.sin(math.pi * s) ** 2
    peak = 1 - abs(math.sin(math.pi * s)) ** 0.62
    k = cell if s < 0.5 else cell + 1
    return peak * (0.8 + 0.4 * random.Random(k * 977 + seed).random())


CAM_Z_AT = lambda y: 4.5 - 0.23 * (13 + y)
# sky pieces were composed for a level view; this keeps their place in the picture
SKY_DROP = lambda y: CAM_Z_AT(y) - (2.6 - 0.083 * (13 + y))
HALF_AT = lambda y: (13 + y) * 0.3


def boat_x(t):
    return -0.85 + 1.25 * t / 10


def boat_lift(t):
    return 0.06 * math.sin(TAU * t / 10 * 4 + 0.4)


def fade_from_lantern(mat):
    """Keeps the bright cut lines near the boat and lets the far ones sink."""
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    source = bsdf.inputs['Base Color'].links[0].from_socket
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    away = nt.nodes.new('ShaderNodeVectorMath')
    away.operation = 'DISTANCE'
    nt.links.new(geo.outputs['Position'], away.inputs[0])
    away.inputs[1].default_value = (0.9, -0.8, 0.2)
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.interpolation_type = 'SMOOTHSTEP'
    mr.inputs['From Min'].default_value = 1.4
    mr.inputs['From Max'].default_value = 4.6
    mr.inputs['To Min'].default_value = 1.0
    mr.inputs['To Max'].default_value = 0.16
    nt.links.new(away.outputs['Value'], mr.inputs['Value'])
    dim = nt.nodes.new('ShaderNodeVectorMath')
    dim.operation = 'SCALE'
    nt.links.new(source, dim.inputs[0])
    nt.links.new(mr.outputs['Result'], dim.inputs['Scale'])
    nt.links.new(dim.outputs[0], bsdf.inputs['Base Color'])


def seat(mat, x0, top, floor=0.14):
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    source = bsdf.inputs['Base Color'].links[0].from_socket
    tc = next(n for n in nt.nodes if n.type == 'TEX_COORD')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.vector_type = 'TEXTURE'
    mp.inputs['Location'].default_value = (x0, 0, top - 0.02)
    mp.inputs['Scale'].default_value = (1.9, 100, 0.52)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    length = nt.nodes.new('ShaderNodeVectorMath')
    length.operation = 'LENGTH'
    nt.links.new(mp.outputs['Vector'], length.inputs[0])
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.interpolation_type = 'SMOOTHSTEP'
    mr.inputs['From Min'].default_value = 0.35
    mr.inputs['From Max'].default_value = 1.15
    mr.inputs['To Min'].default_value = floor
    nt.links.new(length.outputs['Value'], mr.inputs['Value'])
    dim = nt.nodes.new('ShaderNodeVectorMath')
    dim.operation = 'SCALE'
    nt.links.new(source, dim.inputs[0])
    nt.links.new(mr.outputs['Result'], dim.inputs['Scale'])
    nt.links.new(dim.outputs[0], bsdf.inputs['Base Color'])

    def follow(t):
        root = bpy.data.objects['wave_root3']
        mp.inputs['Location'].default_value[0] = boat_x(t) - 0.05 - root.location.x
    animators.append(follow)


def build_sea():
    ys = [-3.5, -2.5, -1.6, -0.5, 0.55, 1.45, 2.4, 3.5, 4.7, 5.9, 7.1]
    ss = [-0.84, -0.66, -0.50, -0.336, -0.27, -0.215, -0.165, -0.12, -0.075, -0.035, 0.0]
    cols = ['2d4d80', '3f86a6', '4a4a92', '4d7cb8', '2f5f86', '6a68a8', '33548c', '5a5a96', '2c4a74', '4c4880', '2a3054']
    near = paper('sea_edge', srgb('e4e6ee'), fibre=1.1, emit=0.006)
    mid = paper('sea_edge_mid', srgb('a9bce0'), fibre=1.0)
    far = paper('sea_edge_far', srgb('6f7fb4'), fibre=1.0)
    band = paper('sea_band', srgb('86a8da'), fibre=0.9)
    curl_m = paper('sea_curl', srgb('a9c2e8'), fibre=1.1, trans=0.2)
    for m in (near, mid, far, band, curl_m):
        fade_from_lantern(m)
    for i, (y, s) in enumerate(zip(ys, ss)):
        top = CAM_Z_AT(y) + s * HALF_AT(y)
        amp = 0.24 + 0.14 * rng.random() + (0.05 if y < 0 else 0)
        lam = [2.5, 1.7, 2.9, 2.2, 1.6, 2.4, 1.5, 2.1, 1.4, 1.9, 1.3][i]
        phase = i * 0.417 + rng.random() * 0.2
        if i == 3:
            lam, phase, amp = 2.3, 0.52, 0.22
        edge = near if i < 5 else mid if i < 8 else far
        face = paper(f'sea{i}', srgb(cols[i]), fibre=1.0, trans=0.08,
                     gradient=(srgb('263a78'), top - amp - 0.62, top + 0.02))
        if i == 3:
            edge = near.copy()
            seat(face, -0.9, top, 0.07)
            seat(edge, -0.9, top, 0.12)
        nx = 700
        xs = [-11 + 22 * k / nx for k in range(nx + 1)]
        tops = []
        for x in xs:
            jitter = 0.006 * noise.noise(Vector((x * 9.0, i * 3.1, 0)))
            tops.append(top - amp + amp * crest(x / lam + phase, i) + jitter
                        + 0.035 * noise.noise(Vector((x * 0.6, i * 7.3, 1))))
        drops = [0, 0.024, 0.055, 0.11, 0.19, 0.30, 0.6, 1.3, 6.0]
        verts, faces, midx = [], [], []
        curl = -(0.05 + 0.05 * rng.random())
        for x, t in zip(xs, tops):
            cv = curl * (0.6 + 0.9 * noise.noise(Vector((x * 0.9, i * 5.0, 2))))
            lip = 1 + 0.75 * noise.noise(Vector((x * 2.3, i * 9.0, 5)))
            for d in drops:
                if d in (0.024, 0.055):
                    d = d * lip
                q = max(0.0, 1 - d / 0.30)
                verts.append((x, cv * q * q + 0.09 * min(d, 1.3) * -1, t - d))
        r = len(drops)
        for k in range(nx):
            for j in range(r - 1):
                a = k * r + j
                faces.append((a, a + 1, a + r + 1, a + r))
                midx.append(1 if j == 0 else 0)
        root = empty(f'wave_root{i}', (0, y, 0))
        o = mesh_obj(f'wave{i}', verts, faces, [face, edge], midx, parent=root)
        sol = o.modifiers.new('thick', 'SOLIDIFY')
        sol.thickness = 0.085
        sol.offset = 1 if o.data.polygons[0].normal.y > 0 else -1
        bev = o.modifiers.new('soft', 'BEVEL')
        bev.width = 0.011
        bev.segments = 2
        bev.limit_method = 'ANGLE'
        for p in o.data.polygons:
            p.use_smooth = True
        if i in (1, 2, 4, 5, 7):
            peaks = [k for k in range(8, nx - 8) if abs(xs[k]) < 6 and tops[k] == max(tops[k - 8:k + 9])
                     and tops[k] > top - amp * 0.45]
            for n_, k in enumerate(peaks):
                if (n_ + i) % 2:
                    continue
                size = rng.uniform(0.10, 0.155)
                outer, inner_ = [], []
                for m in range(29):
                    u = m / 28
                    a = math.pi - u * math.pi * 1.55
                    r = size * (1 - 0.45 * u)
                    w = 0.055 * (1 - u) ** 0.8 + 0.006
                    cx, cz = xs[k] + size - 0.02, tops[k] - 0.035
                    outer.append((cx + r * math.cos(a), cz + r * math.sin(a)))
                    inner_.append((cx + (r - w) * math.cos(a), cz + (r - w) * math.sin(a)))
                cut(f'curl{i}_{k}', [outer + inner_[::-1]], 0.016, curl_m, edge, (0, curl * 0.9 - 0.006, 0), root)
        if i in (1, 3, 5, 6, 8):
            off = 0.085 + 0.03 * rng.random()
            vb, fb = [], []
            for x, t in zip(xs, tops):
                cv = curl * (0.6 + 0.9 * noise.noise(Vector((x * 0.9, i * 5.0, 2))))
                wid = 0.022 + 0.014 * noise.noise(Vector((x * 1.8, i, 4)))
                for d in (off, off + wid):
                    q = max(0.0, 1 - d / 0.30)
                    vb.append((x, cv * q * q - 0.09 * d - 0.022, t - d))
            for k in range(nx):
                a = k * 2
                fb.append((a, a + 1, a + 3, a + 2))
            mesh_obj(f'band{i}', vb, fb, [band], parent=root)

        wx = 0.05 + 0.09 * rng.random()
        period = [1, 2, 1, 2][i % 4]
        ph = i * 1.9
        direction = 1 if i % 2 else -1

        def anim(t_, root=root, y=y, wx=wx, ph=ph, period=period, direction=direction, i=i):
            a = TAU * t_ / 10 * period * 0.5 * 2 + ph
            # the sheet against the hull rides with the boat instead, see ride_with_hull
            root.location = (direction * wx * math.sin(a * 0.5 * (2 / period)), y,
                             0.0 if i == 3 else 0.028 * math.sin(a + 1.3))
        animators.append(anim)


# ---------------------------------------------------------------- boat

def build_boat():
    root = empty('boat_root', (-0.15, 0, 0))
    root.scale = (1.07, 1.07, 1.07)
    # darker towards the waterline: the shade the water throws back where the hull goes in
    white = paper('boat', srgb('fbeedb'), fibre=0.9, trans=0.10, emit=0.008, emit_col=srgb('ffc890'),
                  gradient=(srgb('3a2c4c'), 0.14, 0.56))
    hem = paper('boat_hem', srgb('fff4e2'), fibre=0.75, emit=0.04, emit_col=srgb('ffd0a0'))
    inner = paper('boat_inner', srgb('c4b4a0'), fibre=0.75)
    edge = paper('boat_edge', srgb('fff6e4'), fibre=0.4, emit=0.55, emit_col=srgb('ffd39a'))
    crease = paper('crease', srgb('fff2dc'), fibre=0.3, emit=0.14, emit_col=srgb('ffd39a'))
    sail_m = paper('sail', srgb('f6ead6'), fibre=1.5, trans=0.6, trans_col=srgb('ffc87c'), emit=0.012,
                   emit_col=srgb('ffb865'))
    top = 0.14

    def hull_side(sign):
        # the middle of the keel stands proud, so the two halves of the hull catch the light differently
        B = [(-0.98, 0.06, -0.12), (0.06, 0.46, -0.17), (0.98, 0.06, -0.12)]
        R = [(-1.74, 0.012, 0.86), (-0.86, 0.27, 0.66), (0.06, 0.52, 0.60), (0.86, 0.27, 0.66), (1.74, 0.012, 0.86)]
        verts = [Vector((x, sign * y, z + top)) for x, y, z in B + R]
        b0, b1, b2, r0, r1, r2, r3, r4 = range(8)
        tris = [(r0, b0, r1), (r1, b0, r2), (r2, b0, b1), (r2, b1, b2), (r2, b2, r3), (r3, b2, r4)]
        if sign > 0:
            tris = [tuple(reversed(t)) for t in tris]
        o = mesh_obj('hull', verts, tris, [white if sign < 0 else inner], parent=root)
        sol = o.modifiers.new('thick', 'SOLIDIFY')
        sol.thickness = 0.014
        sol.offset = 0
        rim = [verts[i] for i in (r0, r1, r2, r3, r4)]
        keel = [verts[r0], verts[b0], verts[b1], verts[b2], verts[r4]]
        out = Vector((0, sign * 0.012, 0))
        strip('rim', [v + out for v in rim], 0.011, edge, root)
        if sign < 0:
            strip('keel', [v + out for v in keel], 0.007, edge, root)
            for a, b in ((r1, b0), (r2, b0), (r2, b1), (r2, b2), (r3, b2)):
                strip('fold', [verts[a] + out * 0.6, verts[b] + out * 0.6], 0.0045, crease, root)
        # the folded brim of a paper boat: a second ply that ends below the rim
        out = Vector((0, sign * 0.024, 0))
        down = [0.0, 0.17, 0.20, 0.17, 0.0]
        lower = []
        for v, d in zip(rim, down):
            inward = Vector((0, 0, -d))
            lower.append(v + inward)
        hv = [v + out for v in rim] + [v + out for v in lower]
        hf = [(i, i + 5, i + 6, i + 1) for i in range(4)]
        if sign > 0:
            hf = [tuple(reversed(f)) for f in hf]
        h = mesh_obj('brim', hv, hf, [hem if sign < 0 else inner], parent=root)
        sol = h.modifiers.new('thick', 'SOLIDIFY')
        sol.thickness = 0.012
        sol.offset = 0
        strip('brim_edge', [v + out * 1.25 for v in lower], 0.0055, edge, root)

    hull_side(-1)
    hull_side(1)

    # sail: the middle peak of the folded boat, one sheet with a centre fold
    bl, br = Vector((-0.92, 0.02, 0.55 + top)), Vector((0.86, 0.02, 0.55 + top))
    bm = Vector((0.04, -0.17, 0.55 + top))
    apex = Vector((0.06, 0.0, 2.18 + top))
    s = mesh_obj('sail', [bl, bm, br, apex], [(0, 1, 3), (1, 2, 3)], [sail_m], parent=root)
    s['sheet'] = True
    for a, b in ((bl, apex), (br, apex)):
        strip('sail_edge', [a, b], 0.008, edge, root)
    strip('sail_fold', [bm + Vector((0, -0.004, 0)), apex + Vector((0, -0.006, 0))], 0.0055, crease, root)
    flap = [Vector((-0.66, 0.05, 0.56 + top)), Vector((0.04, -0.10, 0.56 + top)),
            Vector((0.62, 0.05, 0.56 + top)), Vector((0.05, 0.035, 1.46 + top))]
    mesh_obj('flap', flap, [(0, 1, 3), (1, 2, 3)], [sail_m], parent=root)

    # pennant
    stick = paper('stick', srgb('8a5a33'), fibre=1.2)
    strip('mast', [apex + Vector((0, 0, -0.1)), apex + Vector((0, 0, 0.36))], 0.013, stick, root)
    red = paper('red', srgb('d62c2c'), fibre=1.1, trans=0.3, emit=0.03)
    red_edge = paper('red_edge', srgb('ff7a68'), fibre=0.5)
    nu = 16
    p0 = apex + Vector((0, 0, 0.35))
    verts = []
    faces = []
    for i in range(nu + 1):
        verts += [(0, 0, 0), (0, 0, 0)]
        if i < nu:
            faces.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    pen = mesh_obj('pennant', verts, faces, [red], parent=root)
    pe_top = strip('pen_top', [(0, 0, 0)] * (nu + 1), 0.005, red_edge, root)
    pe_bot = strip('pen_bot', [(0, 0, 0)] * (nu + 1), 0.005, red_edge, root)

    def flutter(t):
        for i in range(nu + 1):
            u = i / nu
            w = math.sin(u * 7.0 - t * 8.0 * TAU / 10 * 2)
            yy = 0.07 * u * w
            zz = 0.03 * u * math.sin(u * 4.0 - t * 5.0)
            hi = p0 + Vector((-0.58 * u, yy, -0.12 * u + zz))
            lo = p0 + Vector((-0.58 * u, yy, -0.27 + 0.13 * u + zz))
            pen.data.vertices[2 * i].co = hi
            pen.data.vertices[2 * i + 1].co = lo
            pe_top.data.splines[0].points[i].co = (*hi, 1)
            pe_bot.data.splines[0].points[i].co = (*lo, 1)
        pen.data.update()
    animators.append(flutter)

    inside = light('sail_glow', 'POINT', (0.34, 0.60, 1.10 + top), 62, srgb('ffac50'), parent=root)
    inside.data.shadow_soft_size = 0.12

    build_lantern(root, stick, top)

    def bob(t):
        a = TAU * t / 10
        root.location = (boat_x(t), 0, 0.05 + boat_lift(t))
        root.rotation_euler = (math.radians(1.6) * math.sin(a * 3 + 2.0), math.radians(3.2) * math.sin(a * 4 - 0.9),
                               math.radians(17 + 3 * math.sin(a * 2)))
    animators.append(bob)


def build_lantern(boat, stick, top):
    hook = Vector((1.80, -0.86, 1.62 + top))
    strip('pole', [Vector((1.08, -0.18, 0.45 + top)), Vector((1.32, -0.55, 1.62 + top)),
                   Vector((1.45, -0.66, 1.78 + top)), Vector((1.66, -0.78, 1.77 + top)), hook], 0.028, stick, boat)
    swing = empty('swing', hook, boat)
    strip('cord', [(0, 0, 0), (0, 0, -0.13)], 0.007, stick, swing)
    glow = paper('lantern_paper', srgb('ff9a2e'), fibre=1.6, emit=2.4, emit_col=srgb('ff8a1f'))
    hot = paper('lantern_hot', srgb('ffd27a'), fibre=1.6, emit=6.5, emit_col=srgb('ffc061'))
    dark = paper('lantern_cap', srgb('5a2c14'), fibre=1.0)
    prof = [(-0.13, 0.115), (-0.19, 0.175), (-0.285, 0.215), (-0.38, 0.215), (-0.47, 0.17), (-0.53, 0.11)]
    n = 8
    verts = [(r * math.cos(TAU * (k + 0.5) / n), r * math.sin(TAU * (k + 0.5) / n), z) for z, r in prof for k in range(n)]
    faces, midx = [], []
    for j in range(len(prof) - 1):
        for k in range(n):
            a, b = j * n + k, j * n + (k + 1) % n
            faces.append((a, a + n, b + n, b))
            midx.append(1 if j == 2 else 0)
    body = mesh_obj('lantern', verts, faces, [glow, hot], midx, parent=swing)
    body.visible_shadow = False
    for k in range(n):
        a = TAU * (k + 0.5) / n
        strip('rib', [(r * 1.03 * math.cos(a), r * 1.03 * math.sin(a), z) for z, r in prof], 0.0085, dark, swing)
    for z0, z1, r in ((-0.085, -0.135, 0.135), (-0.525, -0.585, 0.125)):
        v = [(r * math.cos(TAU * (k + 0.5) / n), r * math.sin(TAU * (k + 0.5) / n), z) for z in (z0, z1) for k in range(n)]
        f = [(k, k + n, (k + 1) % n + n, (k + 1) % n) for k in range(n)]
        f += [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
        c = mesh_obj('cap', v, f, [dark], parent=swing)
        c.visible_shadow = False
    strip('tassel', [(0, 0, -0.58), (0.005, 0, -0.71)], 0.016, paper('tassel', srgb('c8321f'), fibre=1.0), swing)
    lamp = light('lantern_light', 'POINT', (0, 0, -0.33), 85, srgb('ff9a36'), parent=swing)
    lamp.data.shadow_soft_size = 0.11

    def sway(t):
        a = TAU * t / 10
        swing.rotation_euler = (math.radians(3) * math.sin(a * 5 + 1), math.radians(7) * math.sin(a * 4 + 1.1), 0)
        lamp.data.energy = 85 * (1 + 0.05 * math.sin(a * 17) + 0.04 * math.sin(a * 29 + 2))
    animators.append(sway)

    hull = bpy.data.collections.new('hull')
    for o in bpy.context.scene.collection.objects:
        if o.name.startswith(('hull', 'brim', 'sail', 'flap', 'fold', 'rim', 'keel')):
            hull.objects.link(o)
    spill = light('lantern_spill', 'POINT', (2.15, -0.75, 0.95 + top), 190, srgb('ff9a38'), parent=boat)
    spill.data.shadow_soft_size = 0.14
    spill.light_linking.receiver_collection = hull
    bow = light('bow_key', 'AREA', (3.6, -1.3, 1.3), 62, srgb('ffb568'), parent=boat)
    bow.data.size = 0.6
    bow.visible_camera = False
    aim(bow, (-3.2, 1.2, -0.7))
    bow.light_linking.receiver_collection = hull

    water = bpy.data.collections.new('water')
    for o in bpy.context.scene.collection.objects:
        if o.name.startswith(('wave', 'band', 'curl')) and o.type == 'MESH':
            water.objects.link(o)
    for y, x, power in ((1.0, 0.8, 110), (2.95, 1.1, 150), (5.3, 1.6, 170)):
        m = light('moon_pool', 'POINT', (x, y, CAM_Z_AT(y) - 0.06 * HALF_AT(y) + 0.35), power, srgb('cfe0ff'))
        m.data.shadow_soft_size = 0.12
        m.light_linking.receiver_collection = water
    warm = []
    for y, x, z, power in ((-0.98, 1.75, 0.55, 190), (-2.05, 1.6, 0.2, 150), (-3.0, 1.5, -0.5, 70),
                           (0.05, 2.0, 0.85, 90), (1.0, 2.1, 0.9, 60)):
        w = light('water_warm', 'POINT', (x, y, z), power, srgb('ff9430'))
        w.data.shadow_soft_size = 0.25
        w.light_linking.receiver_collection = water
        warm.append((w, x, power))

    def pool(t):
        a = TAU * t / 10
        for w, x, power in warm:
            w.location.x = x + boat_x(t) + 0.15 + 0.07 * math.sin(a * 4 + 1.1)
            w.data.energy = power * (1 + 0.06 * math.sin(a * 17) + 0.04 * math.sin(a * 29 + 2))
    animators.append(pool)

    # the hull's own warm reflection, broken into slivers on the two sheets in front of it
    warm_paper = paper('mirror', srgb('ffdcb0'), fibre=1.0, emit=0.42, emit_col=srgb('ffb46c'))
    for i, (dx, y, z, half) in enumerate((
            (-0.55, -0.68, 0.05, 0.30), (0.30, -0.68, 0.08, 0.42), (1.00, -0.68, 0.01, 0.20),
            (-0.10, -0.69, -0.05, 0.50), (0.70, -0.69, -0.11, 0.26), (-0.60, -0.69, -0.13, 0.15),
            (0.20, -1.78, 0.02, 0.36), (-0.45, -1.78, -0.10, 0.18), (0.55, -1.78, -0.15, 0.24),
            (0.00, -1.78, -0.26, 0.28), (0.35, -1.78, -0.38, 0.12))):
        pts = [(-half, 0), (-half * 0.6, 0.016), (-half * 0.1, 0.006), (half * 0.45, 0.015), (half, 0.001),
               (half * 0.5, -0.012), (-half * 0.05, -0.004), (-half * 0.55, -0.014)]
        o = cut(f'mirror{i}', [pts], 0.006, warm_paper, warm_paper, (dx, y, z))

        def ripple(t, o=o, x=dx, y=y, z=z, i=i):
            a = TAU * t / 10
            o.location = (boat_x(t) + x + 0.08 * math.sin(a * 3 + i * 1.9), y,
                          z + 0.4 * boat_lift(t) + 0.008 * math.sin(a * 5 + i))
            o.scale = (1 + 0.3 * math.sin(a * 5 + i * 2.3), 1, 1)
        animators.append(ripple)

    gold = paper('gold', srgb('ffc468'), fibre=1.2, emit=0.65, emit_col=srgb('ffa436'))
    gold_e = paper('gold_edge', srgb('ffe6b0'), fibre=0.5, emit=0.8)
    spots = []
    for y, s_ in ((-2.66, -0.745), (-1.76, -0.585), (-0.66, -0.43)):
        for j in range(5):
            spots.append((y, s_ - j * 0.024 + rng.uniform(-0.012, 0.012), rng.uniform(0.025, 0.21) * (1 - 0.12 * j),
                          0.47 + rng.uniform(-0.13, 0.13)))
    for i, (y, s_, half, sx) in enumerate(spots):
        z = CAM_Z_AT(y) + s_ * HALF_AT(y)
        x = sx * HALF_AT(y) + 0.1
        h = rng.uniform(0.005, 0.011)
        top_, bot_ = [], []
        for m in range(9):
            u = m / 8
            w = h * math.sin(math.pi * u) ** 0.6
            px = -half + 2 * half * u
            bend = 0.012 * math.sin(u * 5 + i)
            top_.append((px, bend + w * rng.uniform(0.5, 1.4) + 0.0008))
            bot_.append((px, bend - w * rng.uniform(0.5, 1.4) - 0.0008))
        o = cut(f'glint{i}', [top_ + bot_[::-1]], 0.008, gold, gold_e, (x, y, z))

        def shimmer(t, o=o, x=x, y=y, z=z, i=i):
            a = TAU * t / 10
            o.location = (x + boat_x(t) + 0.15 + 0.05 * math.sin(a * 3 + i * 2.1), y, z + 0.007 * math.sin(a * 5 + i))
            o.scale = (1 + 0.3 * math.sin(a * 6 + i * 1.7), 1, 1)
        animators.append(shimmer)


# ---------------------------------------------------------------- sky

def build_sky():
    moon_x, moon_z = 1.95, 3.8 + SKY_DROP(7.7)
    edge = paper('sky_edge', srgb('6b72b8'), fibre=0.6)
    big = [(-15, -7), (15, -7), (15, 15), (-15, 15)]
    cut('sky_back', [big], 0.05, paper('sky0', srgb('4a5cae'), fibre=1.0,
        gradient=(srgb('575aa8'), -1.9, 2.1)), edge, (0, 9.6, 0))
    # layered rings round the moon, each sheet lit from the gap behind it
    for k, (y, r, col) in enumerate(((8.95, 1.45, '2c3a80'), (8.5, 2.1, '17214f'))):
        mat = paper(f'sky{k+1}', srgb(col), fibre=1.0, gradient=(srgb('3d357c'), -1.4, 3.2))
        cut(f'sky_ring{k}', [big, circle(moon_x, moon_z, r, 128, 0.035, k + 3)], 0.06, mat, edge, (0, y, 0))
    halo = [('halo0', 9.28, 1.62, 34), ('halo1', 8.74, 2.3, 22)]
    for name, y, rad, power in halo:
        for j in range(20):
            a = TAU * j / 20
            lp = light(f'{name}_{j}', 'POINT', (moon_x + rad * math.cos(a), y, moon_z + rad * math.sin(a)),
                       power / 20, srgb('a9bbff'))
            lp.data.shadow_soft_size = 0.2

    moon_m = paper('moon', srgb('f6efd6'), fibre=0.9, emit=0.78)
    moon_e = paper('moon_edge', srgb('fff8e2'), fibre=0.4, emit=1.0)
    crater = paper('crater', srgb('cfc8b2'), fibre=1.4, emit=0.55)
    crater_e = paper('crater_edge', srgb('a8a290'), fibre=0.5, emit=0.3)
    moon = empty('moon', (moon_x, 7.7, moon_z))
    cut('moon_disc', [circle(0, 0, 0.82, 128, 0.012, 9)], 0.09, moon_m, moon_e, parent=moon)
    for i, (x, z, r) in enumerate(((-0.33, 0.24, 0.20), (0.24, -0.17, 0.27), (-0.22, -0.38, 0.12), (0.34, 0.40, 0.09))):
        cut(f'crater{i}', [circle(x, z, r, 48, 0.05, i)], 0.035, crater, crater_e, (0, -0.04, 0), moon)
    halo_spill = light('moon_spill', 'POINT', (moon_x - 0.2, 6.0, moon_z - 0.5), 45, srgb('d8e2ff'))
    halo_spill.data.shadow_soft_size = 0.4
    ml = light('moon_area', 'AREA', (moon_x, 7.35, moon_z), 30, srgb('b9c8ff'))
    ml.data.size = 1.5
    ml.rotation_euler = (math.radians(-90), 0, 0)
    ml.visible_camera = False

    def rise(t):
        lift = -0.42 + 0.66 * t / 10
        moon.location.z = moon_z + lift
        ml.location.z = moon_z + lift
        halo_spill.location.z = moon_z - 0.5 + lift
    animators.append(rise)

    # glow hidden behind the last wave
    hz = light('horizon', 'AREA', (0, 8.0, -0.2 + SKY_DROP(8.0)), 190, srgb('b478e0'))
    hz.data.shape = 'RECTANGLE'
    hz.data.size, hz.data.size_y = 16, 0.5
    hz.rotation_euler = (math.radians(122), 0, 0)
    hz.visible_camera = False

    thread = paper('thread', srgb('5c5a80'), fibre=0.2)
    cloud_cols = [('4a5aa6', '8b9ae0'), ('3b4a92', '7d8cd4'), ('55579f', '9b9add')]

    def cloud_outline(puffs, base):
        # upper envelope of overlapping circles over a flat bottom
        x0 = min(x - r for x, z, r in puffs)
        x1 = max(x + r for x, z, r in puffs)
        pts = []
        n = 150
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n
            h = base + 0.03
            for cx, cz, r in puffs:
                if abs(x - cx) < r:
                    h = max(h, cz + math.sqrt(r * r - (x - cx) ** 2))
            pts.append((x, h))
        return [(x0, base)] + pts[1:-1] + [(x1, base)]

    specs = [((-2.95, 7.0, 3.05), 1.0, 0), ((-1.75, 6.3, 2.55), 0.72, 1), ((3.25, 6.5, 2.55), 0.85, 2),
             ((-0.35, 8.0, 5.05), 0.7, 1)]
    for i, (loc, sc, c) in enumerate(specs):
        puffs = [(-0.75, 0.02, 0.32), (-0.3, 0.15, 0.48), (0.3, 0.1, 0.40), (0.75, 0.0, 0.27)]
        puffs = [(x * sc, z * sc, r * sc * (0.9 + 0.2 * rng.random())) for x, z, r in puffs]
        col, ecol = cloud_cols[c]
        loc = (loc[0], loc[1], loc[2] + SKY_DROP(loc[1]))
        root = empty(f'cloud{i}', loc)
        cut(f'cloud_a{i}', [cloud_outline(puffs, -0.08 * sc)], 0.045,
            paper(f'cloudm{i}', srgb(col), trans=0.15), paper(f'cloude{i}', srgb(ecol), fibre=0.5), parent=root)
        small = [(x * 0.62 + 0.28 * sc, z * 0.62, r * 0.62) for x, z, r in puffs]
        cut(f'cloud_b{i}', [cloud_outline(small, -0.08 * sc)], 0.035,
            paper(f'cloudm2{i}', srgb(ecol), fibre=1.0), paper(f'cloude2{i}', srgb('aab4ee'), fibre=0.5),
            (0, -0.14, -0.04 * sc), root)
        for dx in (-0.45 * sc, 0.45 * sc):
            strip('thread', [(dx, 0.02, 0.2 * sc), (dx, 0.02, 12)], 0.0022, thread, root)

        def drift(t, root=root, loc=loc, i=i):
            a = TAU * t / 10
            root.location = (loc[0] + (0.022 if i % 2 else -0.028) * t + 0.02 * math.sin(a * 2 + i),
                             loc[1], loc[2] + 0.025 * math.sin(a * 2 + i * 2))
            root.rotation_euler = (0, math.radians(1.2) * math.sin(a * 3 + i), 0)
        animators.append(drift)

    star_m = paper('star', srgb('fff0c4'), fibre=0.6, emit=1.7)
    star_e = paper('star_edge', srgb('fff6da'), fibre=0.3, emit=2.2)
    placed = []
    tries = 0
    while len(placed) < 40 and tries < 4000:
        tries += 1
        sx, sz = rng.uniform(-1.3, 1.3), rng.uniform(0.12, 1.02)
        y = rng.uniform(6.6, 8.3)
        x = -0.05 + sx * HALF_AT(y)
        z = CAM_Z_AT(y) + sz * HALF_AT(y)
        if (x - moon_x) ** 2 + (z - moon_z) ** 2 < 2.4 ** 2 and tries % 9:
            continue
        if (x - moon_x) ** 2 + (z - moon_z) ** 2 < 1.2 ** 2:
            continue
        if any((x - a) ** 2 + (z - b) ** 2 < 0.55 ** 2 for a, b in placed):
            continue
        i = len(placed)
        placed.append((x, z))
        r = 0.18 if i % 7 == 0 else rng.uniform(0.07, 0.125)
        pts = []
        for k in range(8):
            a = TAU * k / 8 + math.pi / 2
            rr = r * (1.0 if k % 4 == 0 else 0.78) if k % 2 == 0 else r * 0.17
            pts.append((rr * math.cos(a), rr * math.sin(a)))
        o = cut(f'star{i}', [pts], 0.014, star_m, star_e, (x, y, z))

        def twinkle(t, o=o, i=i):
            a = TAU * t / 10
            k = 1 + 0.16 * math.sin(a * (3 + i % 4) + i * 2.3)
            o.scale = (k, 1, k)
            o.rotation_euler = (0, 0.12 * math.sin(a * 2 + i), 0)
        animators.append(twinkle)


def build_lighthouse():
    y, x = 4.05, -3.05
    z = CAM_Z_AT(y) - 0.11 * HALF_AT(y)
    root = empty('lighthouse', (x, y, z))
    rock = paper('rock', srgb('6a5e90'), fibre=1.6)
    rock_e = paper('rock_edge', srgb('7f78b0'), fibre=0.8)
    cut('rock_a', [[(-0.8, -0.6), (-0.62, -0.05), (-0.34, 0.02), (-0.18, 0.2), (0.22, 0.17), (0.4, -0.02),
                    (0.7, -0.1), (0.85, -0.6)]], 0.12, rock, rock_e, parent=root)
    white = paper('tower_white', srgb('e8dfd2'), fibre=1.1)
    red = paper('tower_red', srgb('b8343a'), fibre=1.1)
    lamp = paper('tower_lamp', srgb('ffd58a'), fibre=1.0, emit=5.0, emit_col=srgb('ffb24a'))

    def drum(name, z0, z1, r0, r1, mat, n=12):
        v = [(r * math.cos(TAU * k / n), r * math.sin(TAU * k / n), zz) for zz, r in ((z0, r0), (z1, r1)) for k in range(n)]
        f = [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)]
        f += [tuple(range(n, 2 * n)), tuple(reversed(range(n)))]
        return mesh_obj(name, v, f, [mat], parent=root)

    h = 0.17
    for k in range(5):
        drum('tower', 0.14 + k * h, 0.14 + (k + 1) * h, 0.19 - 0.018 * k, 0.19 - 0.018 * (k + 1), red if k % 2 else white)
    top = 0.14 + 5 * h
    drum('gallery', top, top + 0.045, 0.155, 0.155, rock)
    drum('room', top + 0.045, top + 0.2, 0.085, 0.085, lamp).visible_shadow = False
    drum('roof', top + 0.2, top + 0.36, 0.14, 0.005, red)
    lp = light('tower_light', 'POINT', (0, -0.35, top + 0.0), 45, srgb('ffac48'), parent=root)
    lp.data.shadow_soft_size = 0.1

    def beat(t):
        lp.data.energy = 45 * (1 + 0.35 * math.sin(TAU * t / 10 * 4))
    animators.append(beat)


def build_frame():
    """A thin torn paper window that the camera goes through in the first seconds."""
    y = -5.6
    cz = CAM_Z_AT(y) + 0.2
    half = (13 + y) * 0.3
    big = [(-9, -8), (9, -8), (9, 9), (-9, 9)]
    for k, (dy, grow, col) in enumerate(((0.0, 1.19, '07061a'), (0.4, 1.165, '141138'))):
        hole = []
        n = 200
        for i in range(n):
            a = TAU * i / n
            c, s = math.cos(a), math.sin(a)
            rx = math.copysign(abs(c) ** 0.45, c)
            rz = math.copysign(abs(s) ** 0.45, s)
            w = 1 + 0.035 * noise.noise(Vector((c * 3.1 + k * 5, s * 3.1, k))) + 0.008 * noise.noise(Vector((c * 19, s * 19, k)))
            hole.append((-0.04 + rx * half * grow * w, cz - 0.08 + rz * half * grow * w))
        # the hole lies just inside the edge of the first frame, so only a narrow border shows
        o = cut(f'frame{k}', [big, hole], 0.04, paper(f'frame{k}', srgb(col), fibre=1.4),
                paper(f'frame_edge{k}', srgb('3c3672'), fibre=0.8), (0, y + dy, 0))
        o.visible_shadow = False

        def follow(t, o=o, y0=y + dy):
            cam = bpy.context.scene.camera.location
            gone = min(t / 2.8, 1.0)
            o.location.x = 0.7 * cam.x * (13 - 5.6) / -cam.y
            o.location.y = y0 - 6.2 * gone ** 2
            o.hide_render = gone >= 1.0
        animators.append(follow)


def ride_with_hull():
    """The sheet against the hull, and its band, dip and lift with the boat."""
    for name in ('wave3', 'band3'):
        o = bpy.data.objects[name]
        rest = np.empty(len(o.data.vertices) * 3, dtype=np.float32)
        o.data.vertices.foreach_get('co', rest)

        def ride(t, o=o, rest=rest):
            x = rest[0::3] + bpy.data.objects['wave_root3'].location.x - boat_x(t)
            co = rest.copy()
            co[2::3] += (boat_lift(t) * 1.3 * np.exp(-(x / 1.9) ** 2)
                         - 0.05 * np.exp(-(x / 0.8) ** 2)
                         + (0.085 + 0.6 * boat_lift(t)) * np.exp(-((x + 1.75) / 0.34) ** 2)
                         + (0.085 - 0.6 * boat_lift(t)) * np.exp(-((x - 1.75) / 0.34) ** 2))
            o.data.vertices.foreach_set('co', co)
            o.data.update()
        animators.append(ride)


# ---------------------------------------------------------------- light, camera, render

def light(name, kind, loc, energy, col, parent=None):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = col
    o = link(bpy.data.objects.new(name, data), parent)
    o.location = loc
    return o


def aim(o, direction):
    o.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()


def build_lights():
    world = bpy.data.worlds.new('w')
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*srgb('2c2450'), 1)
    bg.inputs['Strength'].default_value = 0.5

    key = light('moon_key', 'SUN', (0, 0, 10), 1.3, srgb('b4c6ff'))
    key.data.angle = math.radians(7)
    aim(key, (-0.55, 0.45, -0.70))
    fill = light('violet_fill', 'SUN', (0, 0, 10), 0.4, srgb('d060c8'))
    fill.data.angle = math.radians(40)
    aim(fill, (0.75, 0.6, -0.15))
    # everything but the boat: its shadow side has to stay dark for the folds to read
    unlit = bpy.data.collections.new('unlit')
    for o in bpy.data.collections['hull'].objects:
        unlit.objects.link(o)
    for entry in unlit.collection_objects:
        entry.light_linking.link_state = 'EXCLUDE'
    fill.light_linking.receiver_collection = unlit
    foot = light('footlight', 'SUN', (0, 0, -10), 0.75, srgb('7fa6e8'))
    foot.data.angle = math.radians(9)
    aim(foot, (-0.55, 0.62, 0.22))
    front = light('front_wash', 'AREA', (-2.6, -6.0, -0.2), 26, srgb('5fa8c8'))
    front.data.size = 2.5
    aim(front, (1.0, 3.0, -0.5))
    front.visible_camera = False
    # on the water only: on the hull it would light the shadow side of the folds
    front.light_linking.receiver_collection = bpy.data.collections['water']
    boat_fill = light('boat_fill', 'AREA', (-3.2, -3.0, 2.6), 9, srgb('a4b8ff'))
    boat_fill.data.size = 1.6
    aim(boat_fill, (3.0, 3.0, -1.7))
    boat_fill.visible_camera = False


def build_camera():
    sc = bpy.context.scene
    cam = bpy.data.cameras.new('cam')
    cam.lens = 60
    cam.sensor_width = 36
    cam.dof.use_dof = True
    cam.dof.aperture_fstop = 0.45
    o = link(bpy.data.objects.new('cam', cam))
    sc.camera = o
    def move(t):
        u = t / ((FRAMES - 1) / FPS)
        e = 0.2 * u + 0.8 * u * u * (3 - 2 * u)
        yaw = math.radians(-12.5 + 20 * e)
        pitch = math.radians(14.6 - 2.4 * e)
        dist = 15.0 - 2.7 * e
        tgt = Vector((-0.1, 0.0, 1.58)).lerp(Vector((0.2, 0.0, 1.40)), e)
        pos = tgt + dist * Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
        o.location = pos
        aim(o, tgt - pos)
        cam.dof.focus_distance = (Vector((0.1, -0.2, 0.9)) - pos).length
    animators.append(move)


def set_frame(f):
    t = f / FPS
    for a in animators:
        a(t)
    bpy.context.view_layer.update()


def setup_render(res, samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    cy = sc.cycles
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == 'METAL'
        cy.device = 'GPU'
    except Exception as e:
        print('GPU unavailable, using CPU:', e)
    cy.samples = samples
    cy.denoising_use_gpu = True
    sc.render.compositor_device = 'GPU'
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.03
    cy.seed = 11
    cy.use_animated_seed = False
    cy.use_denoising = True
    cy.denoiser = 'OPENIMAGEDENOISE'
    cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    cy.denoising_prefilter = 'ACCURATE'
    cy.max_bounces = 4
    cy.diffuse_bounces = 2
    cy.glossy_bounces = 2
    cy.transparent_max_bounces = 6
    cy.sample_clamp_indirect = 4.0
    cy.use_light_tree = True
    sc.render.use_persistent_data = True
    sc.render.resolution_x = sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - High Contrast'
    sc.view_settings.exposure = 0.3

    # soft bloom round the moon, lantern and stars
    tree = bpy.data.node_groups.new('comp', 'CompositorNodeTree')
    sc.compositing_node_group = tree
    tree.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    rl = tree.nodes.new('CompositorNodeRLayers')
    glare = tree.nodes.new('CompositorNodeGlare')
    glare.inputs['Type'].default_value = 'Bloom'
    glare.inputs['Threshold'].default_value = 0.9
    glare.inputs['Strength'].default_value = 0.55
    glare.inputs['Size'].default_value = 0.55
    out = tree.nodes.new('NodeGroupOutput')
    tree.links.new(rl.outputs['Image'], glare.inputs['Image'])
    tree.links.new(glare.outputs['Image'], out.inputs[0])


def bake_modifiers():
    # re-evaluating solidify and bevel on every frame costs more than the render itself
    dg = bpy.context.evaluated_depsgraph_get()
    baked = [(o, bpy.data.meshes.new_from_object(o.evaluated_get(dg)))
             for o in bpy.context.scene.collection.objects if o.type == 'MESH' and o.modifiers]
    for o, me in baked:
        o.modifiers.clear()
        o.data = me


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build_sky()
    build_sea()
    build_boat()
    build_lighthouse()
    build_lights()
    build_camera()
    build_frame()
    bake_modifiers()
    ride_with_hull()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--frames', type=int, nargs='+', required=True, help='frame numbers')
    ap.add_argument('--res', type=int, default=1080)
    ap.add_argument('--samples', type=int, default=64)
    a = ap.parse_known_args(sys.argv[sys.argv.index('--') + 1:])[0]
    out = os.path.abspath(a.out)
    os.makedirs(out, exist_ok=True)
    todo = [f for f in a.frames if not os.path.exists(os.path.join(out, f'f{f:04d}.png'))]
    if not todo:
        return
    build()
    setup_render(a.res, a.samples)
    sc = bpy.context.scene
    for f in todo:
        set_frame(f)
        tmp = os.path.join(out, f'part{f:04d}.png')
        sc.render.filepath = tmp
        began = time.time()
        bpy.ops.render.render(write_still=True)
        print('TOOK', f, round(time.time() - began, 1), flush=True)
        os.replace(tmp, os.path.join(out, f'f{f:04d}.png'))
        print('DONE', f, flush=True)


main()
