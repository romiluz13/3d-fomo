"""Animates the Blender model from the first combo and renders it with EEVEE.

blender -b --factory-startup --python render.py -- <first> <last> <frames dir> [size]
Frames that already exist are skipped, so a long render can run in short pieces.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "box-blender-three-gsap"))
sys.dont_write_bytecode = True
import build

FPS, SECONDS = 30, 7


def ease(t, a, b):
    x = max(0.0, min(1.0, (t - a) / (b - a)))
    return x * x * (3 - 2 * x)


def overshoot(t, a, b):
    x = max(0.0, min(1.0, (t - a) / (b - a)))
    return 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2


def soft_dot(name, colour, strength):
    """A camera-facing disc whose alpha fades to the rim: steam puffs and lamp halos."""
    m = bpy.data.materials.new(name)
    m.surface_render_method = "BLENDED"
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    mix = nodes.new("ShaderNodeMixShader")
    clear = nodes.new("ShaderNodeBsdfTransparent")
    glow = nodes.new("ShaderNodeEmission")
    glow.inputs["Color"].default_value = build.linear(colour)
    coords = nodes.new("ShaderNodeTexCoord")
    length = nodes.new("ShaderNodeVectorMath")
    length.operation = "LENGTH"
    fade = nodes.new("ShaderNodeMapRange")
    fade.interpolation_type = "SMOOTHSTEP"
    fade.inputs["From Min"].default_value = 1.0
    fade.inputs["From Max"].default_value = 0.1
    info = nodes.new("ShaderNodeObjectInfo")
    times = nodes.new("ShaderNodeMath")
    times.operation = "MULTIPLY"
    times2 = nodes.new("ShaderNodeMath")
    times2.operation = "MULTIPLY"
    times2.inputs[1].default_value = strength
    links.new(coords.outputs["Object"], length.inputs[0])
    links.new(length.outputs["Value"], fade.inputs["Value"])
    links.new(fade.outputs["Result"], times.inputs[0])
    links.new(info.outputs["Alpha"], times.inputs[1])
    links.new(times.outputs[0], times2.inputs[0])
    links.new(times2.outputs[0], mix.inputs["Fac"])
    links.new(clear.outputs[0], mix.inputs[1])
    links.new(glow.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], out.inputs["Surface"])
    return m


def disc(name, mat):
    ring = [(math.cos(math.tau * i / 32), math.sin(math.tau * i / 32), 0) for i in range(32)]
    return build.mesh_object(name, ring, [tuple(range(32))], [mat])


def set_world():
    world = bpy.context.scene.world
    nodes, links = world.node_tree.nodes, world.node_tree.links
    ambient = nodes["Background"]
    ambient.inputs["Strength"].default_value = 0.8
    backdrop = nodes.new("ShaderNodeBackground")
    backdrop.inputs["Color"].default_value = build.linear("3A1440")
    ray = nodes.new("ShaderNodeLightPath")
    mix = nodes.new("ShaderNodeMixShader")
    links.new(ray.outputs["Is Camera Ray"], mix.inputs["Fac"])
    links.new(ambient.outputs[0], mix.inputs[1])
    links.new(backdrop.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], nodes["World Output"].inputs["Surface"])


def setup(size):
    parts = build.build_scene()
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 48
    scene.eevee.use_shadows = True
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.use_persistent_data = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    build.lamps()
    set_world()

    camera = bpy.data.cameras.new("camera")
    camera.angle = math.radians(31)
    camera.dof.use_dof = True
    camera.dof.aperture_fstop = 0.45
    cam = build.link(bpy.data.objects.new("camera", camera))
    scene.camera = cam

    # Lanterns hang far behind the stall, placed in the camera's own frame.
    halo = soft_dot("halo", "FFB45A", 0.55)
    view = Vector((2.3, -6.3, 3.4)).to_track_quat("Z", "Y")
    home = Vector((0, 0, 1.22)) + view @ Vector((0, 0, 7.6))
    frame = Matrix.Translation(home) @ view.to_matrix().to_4x4()
    colours = ["FFD27A", "FF8A5C", "FFF1C9"]
    cord = []
    for i in range(9):
        t = i / 8
        at = frame @ Vector((-3.3 + 6.6 * t, 2.05 - 0.42 * math.sin(math.pi * t * 2) ** 2, -10))
        cord.append(at)
        mat = build.material("bulb" + colours[i % 3], colours[i % 3], 0.5)
        bsdf = mat.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Emission Color"].default_value = build.linear(colours[i % 3])
        bsdf.inputs["Emission Strength"].default_value = 1.6
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.11, location=at)
        bpy.context.object.data.materials.append(mat)
        glow = disc("halo", halo)
        glow.location = at
        glow.rotation_euler = view.to_euler()
        glow.scale = (0.45,) * 3
        glow.color = (1, 1, 1, 0.8)
    build.tube("cord", build.spline(cord, 12), 0.014, build.material("cord", "1C0920", 0.9))

    steam = soft_dot("steam", "FFF6E8", 0.055)
    puffs = [disc("puff", steam) for _ in range(90)]
    return parts, cam, view, puffs


def pose(parts, cam, view, puffs, frame):
    t = frame / FPS
    closing = ease(t, 5.2, 5.9)
    long_flaps = overshoot(t, 0.75, 1.45) * (1 - ease(t, 5.75, 6.45))
    side_flaps = overshoot(t, 0.98, 1.62) * (1 - ease(t, 5.6, 6.25))
    for name, flap in parts["flaps"].items():
        long = name in ("front", "back")
        shut = -(90 - 12) if long else -90
        amount = long_flaps if long else side_flaps
        flap.rotation_euler.x = math.radians(shut + ((125 if long else 122) - shut) * amount)
    swing = ease(t, 0.55, 1.0) * (1 - ease(t, 6.05, 6.55))
    parts["handle"].rotation_euler.x = math.radians(-105) * swing

    squash = math.sin(math.pi * max(0.0, min(1.0, (t - 0.4) / 0.35))) * 0.03
    squash += math.sin(math.pi * max(0.0, min(1.0, (t - 6.4) / 0.35))) * 0.025
    for part in (parts["body"], parts["drawing"]):
        part.scale = (1 + squash * 0.6, 1 + squash * 0.6, 1 - squash)

    rest = Vector((-0.15, -1.23, 0.175))
    keys = [(1.1, rest), (1.55, Vector((-0.45, -1.45, 2.1))), (1.95, Vector((0, -0.08, 2.45))), (2.3, Vector((0, -0.08, 1.36))), (2.45, Vector((0, -0.08, 1.36))), (3.3, Vector((0.05, -0.12, 2.3))), (4.55, Vector((0.05, -0.12, 2.3))), (5.0, Vector((0, -0.08, 1.36))), (5.25, Vector((0, -0.08, 2.4))), (5.6, Vector((-0.45, -1.45, 2.1))), (6.05, rest)]
    at = rest
    for (t0, p0), (t1, p1) in zip(keys, keys[1:]):
        if t0 <= t <= t1:
            at = p0.lerp(p1, ease(t, t0, t1))
    if 3.3 < t < 4.55:
        at = at + Vector((0, 0, 0.05 * math.sin((t - 3.3) / 1.25 * math.tau * 2)))
    resting = Quaternion((0, 1, 0), math.radians(93)) @ Quaternion((0, 0, 1), math.radians(90))
    raised = Vector((0, 0, 1)).rotation_difference(Vector((0.74, -0.27, 0.62)).normalized())
    turn = ease(t, 1.1, 1.9) * (1 - ease(t, 5.3, 6.05))
    sticks = parts["chopsticks"]
    sticks.rotation_mode = "QUATERNION"
    sticks.location = at
    sticks.rotation_quaternion = resting.slerp(raised, turn)
    lift = parts["lift"]
    holding = 2.4 <= t <= 5.0
    for child in lift.children:
        child.hide_render = not holding
    lift.location = at
    lift.scale.z = max(0.05, at.z - 1.16)
    lift.rotation_euler.z = 0.06 * math.sin((t - 2.4) * 4) if holding else 0

    amount = ease(t, 1.0, 1.9) * (1 - ease(t, 5.0, 5.9))
    for i, puff in enumerate(puffs):
        # Four whole lives per loop keeps the steam seamless.
        life = (i / len(puffs) + t * 4 / SECONDS) % 1
        strand = i % 3
        sway = math.sin(life * 6.5 + strand * 2.1 - t * math.tau / SECONDS)
        puff.location = ((strand - 1) * 0.34 * (1 - 0.4 * life) + 0.26 * life * sway, 0.12 * (strand - 1), 1.4 + life * 1.6)
        puff.rotation_euler = view.to_euler()
        puff.scale = (0.1 + life * 0.24,) * 3
        puff.color = (1, 1, 1, math.sin(life * math.pi) ** 1.5 * amount)
        puff.hide_render = amount <= 0

    swing_cam = Quaternion((0, 0, 1), math.radians(5) * math.sin(math.tau * t / SECONDS))
    target = Vector((0, 0, 1.22))
    offset = swing_cam @ (view @ Vector((0, 0, 7.6)))
    cam.location = target + offset
    cam.rotation_euler = offset.to_track_quat("Z", "Y").to_euler()
    cam.data.dof.focus_distance = 7.4


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    first, last, out = int(args[0]), int(args[1]), args[2]
    size = int(args[3]) if len(args) > 3 else 1080
    scene_parts = setup(size)
    os.makedirs(out, exist_ok=True)
    for frame in range(first, last + 1):
        path = os.path.join(out, f"{frame:04d}.png")
        if os.path.exists(path):
            continue
        pose(*scene_parts, frame)
        bpy.context.scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
    print("rendered", first, last)


main()
