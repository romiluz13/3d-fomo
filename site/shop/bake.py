# Runs inside build.py: one shared light picture for everything, then the model file.
import numpy as np

QUICK = "--quick" in args
SIZE, KEEP = (512 if QUICK else 2048), 6.0

for o in [o for o in col.objects if o.type == "MESH"]:
    bpy.context.view_layer.objects.active = o
    with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o], selected_editable_objects=[o]):
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)

live_of = {o: k for k, os in LIVE.items() for o in os}
groups = {}
for o in [o for o in col.objects if o.type == "MESH"]:
    o.data = o.data.copy() if o.data.users > 1 else o.data
    groups.setdefault(live_of.get(o, "shop"), []).append(o)

pivots = {"paw": (cx - 0.2, cy, C + 0.27), "donut": (DX, DY, DZ)}
for i, x in enumerate(DISH):
    pivots[f"dish_{i + 1}"] = (x, FRONT - 0.2, C)
for i, x in enumerate([-2.95, 2.95]):
    pivots[f"lantern_{i}"] = (x, FRONT - 1.12, 2.6)

meshes = []
for name, os in groups.items():
    bpy.ops.object.select_all(action="DESELECT")
    for o in os:
        o.select_set(True)
    bpy.context.view_layer.objects.active = os[0]
    if len(os) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.name = o.data.name = name
    if name in pivots:
        scene.cursor.location = pivots[name]
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    for uv in list(o.data.uv_layers):
        o.data.uv_layers.remove(uv)
    o.data.uv_layers.new(name="light")
    meshes.append(o)

bpy.ops.object.select_all(action="DESELECT")
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0006, area_weight=0.6)
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(margin=0.0008, rotate=True, shape_method="AABB")
bpy.ops.object.mode_set(mode="OBJECT")
print("faces", sum(len(o.data.polygons) for o in meshes))

img = bpy.data.images.new("light", SIZE, SIZE, alpha=False, float_buffer=True)
for m in M.values():
    nt = m.node_tree
    n = nt.nodes.new("ShaderNodeTexImage")
    n.image = img
    nt.nodes.active = n

# On the graphics chip this bake peaks near 8 GB of memory; on the processor it stays under 1 GB.
CPU = QUICK or "--cpu" in args
scene.cycles.samples = 12 if QUICK else 160 if CPU else 320
if CPU:
    scene.cycles.device = "CPU"
    scene.render.threads_mode, scene.render.threads = "FIXED", 4 if QUICK else 6
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 6
scene.cycles.sample_clamp_indirect = 4
b = scene.render.bake
b.use_pass_direct = b.use_pass_indirect = True
b.use_pass_color = False
b.margin = 6
bpy.ops.object.bake(type="DIFFUSE")

px = np.empty(SIZE * SIZE * 4, dtype=np.float32)
img.pixels.foreach_get(px)
rgb = px.reshape(SIZE, SIZE, 4)[:, :, :3]
print("light max", float(rgb.max()), "p99.5", float(np.percentile(rgb, 99.5)), "mean", float(rgb.mean()))
v = np.clip(rgb / KEEP, 0, 1)
srgb = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)
flat = np.ones((SIZE, SIZE, 4), dtype=np.float32)
flat[:, :, :3] = srgb
out = bpy.data.images.new("out", SIZE, SIZE, alpha=False)
out.colorspace_settings.name = "Non-Color"
out.pixels.foreach_set(flat.ravel())
out.filepath_raw, out.file_format = str(OUT / "light.png"), "PNG"
out.save()

# The raw bake is speckled. The denoiser reads the finished picture, so islands and edges stay where the model expects them.
clean = bpy.data.node_groups.new("clean", "CompositorNodeTree")
clean.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
source, denoise, result = (clean.nodes.new(k) for k in ("CompositorNodeImage", "CompositorNodeDenoise", "NodeGroupOutput"))
source.image = bpy.data.images.load(str(OUT / "light.png"))
source.image.colorspace_settings.name = "Non-Color"
clean.links.new(source.outputs[0], denoise.inputs["Image"])
clean.links.new(denoise.outputs[0], result.inputs[0])
wash = bpy.data.scenes.new("wash")
wash.compositing_node_group = clean
wash.camera = bpy.data.objects.new("wash", bpy.data.cameras.new("wash"))
wash.collection.objects.link(wash.camera)
wash.render.resolution_x = wash.render.resolution_y = SIZE
wash.view_settings.view_transform = "Raw"
wash.render.image_settings.file_format = "PNG"
wash.render.filepath = str(OUT / "light.png")
bpy.ops.render.render(write_still=True, scene="wash")
bpy.data.scenes.remove(wash)

for m in M.values():
    m.node_tree.nodes.remove(m.node_tree.nodes.active)
for o in list(col.objects):
    if o.type == "LIGHT":
        bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=str(OUT / "shop.glb"), export_format="GLB", export_apply=True, export_animations=False, export_yup=True, export_attributes=False)
print("wrote", OUT / "shop.glb")
