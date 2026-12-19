"""Thand Watch hero render. Run:
   "C:\\Program Files\\Blender Foundation\\Blender 4.5\\blender.exe" -b --python design/render_scene.py
Screens are the real app screenshots in design/shots/. Output: design/render/thand-watch-hero.png
"""
import bpy, math, os, random
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"C:\Desktop\AWS_WINTER\thand-watch\design"
SHOTS = os.path.join(HERE, "shots")
OUT = os.path.join(HERE, "render")
os.makedirs(OUT, exist_ok=True)
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = 96
sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
sc.render.film_transparent = False
sc.view_settings.view_transform = "Standard"   # keep UI colours exact
sc.render.image_settings.file_format = "PNG"
sc.render.filepath = os.path.join(OUT, "thand-watch-hero.png")

# ---------- world ----------
world = bpy.data.worlds.new("World"); sc.world = world; world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.012, 0.024, 0.05, 1); bg.inputs["Strength"].default_value = 1.0

# ---------- materials ----------
def principled(name, rgb, rough=0.4, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    return m

def emissive(name, rgb, strength):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = m.node_tree.nodes; n.clear()
    e = n.new("ShaderNodeEmission"); e.inputs["Color"].default_value = (*rgb, 1); e.inputs["Strength"].default_value = strength
    o = n.new("ShaderNodeOutputMaterial"); m.node_tree.links.new(e.outputs[0], o.inputs[0])
    return m

def screen_mat(name, filename, strength=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = m.node_tree.nodes; l = m.node_tree.links; n.clear()
    t = n.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(os.path.join(SHOTS, filename)); t.image.colorspace_settings.name = "sRGB"
    t.interpolation = "Cubic"
    e = n.new("ShaderNodeEmission"); e.inputs["Strength"].default_value = strength
    o = n.new("ShaderNodeOutputMaterial")
    l.new(t.outputs["Color"], e.inputs["Color"]); l.new(e.outputs[0], o.inputs[0])
    return m

alu = principled("Aluminium", (0.55, 0.58, 0.64), rough=0.28, metal=1.0)
bezel = principled("Bezel", (0.012, 0.014, 0.02), rough=0.35)
deck_dark = principled("Deck", (0.035, 0.04, 0.055), rough=0.5, metal=0.4)
phone_frame = principled("PhoneFrame", (0.09, 0.1, 0.13), rough=0.22, metal=1.0)
floor_mat = principled("Floor", (0.018, 0.03, 0.055), rough=0.12)
snow_mat = emissive("Snow", (0.8, 0.9, 1.0), 6.0)

# ---------- helpers ----------
def add_box(name, size, loc, mat, bevel=0.0, segs=4):
    bpy.ops.mesh.primitive_cube_add(location=loc); o = bpy.context.object; o.name = name
    o.scale = (size[0] / 2, size[1] / 2, size[2] / 2); bpy.ops.object.transform_apply(scale=True)
    if bevel:
        b = o.modifiers.new("Bevel", "BEVEL"); b.width = bevel; b.segments = segs; b.limit_method = "ANGLE"
    o.data.materials.append(mat); bpy.ops.object.shade_smooth()
    return o

def add_plane(name, w, h, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.name = name
    o.scale = (w, h, 1); bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat)
    if parent: o.parent = parent
    return o

# ---------- floor ----------
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0)); fl = bpy.context.object; fl.data.materials.append(floor_mat)

# ---------- laptop ----------
LX = -1.2
base = add_box("LaptopBase", (3.5, 2.3, 0.09), (LX, 0, 0.045), alu, bevel=0.035)
deck = add_box("Keyboard", (3.0, 1.0, 0.012), (LX, 0.1, 0.092), deck_dark, bevel=0.004, segs=2)
trackpad = add_box("Trackpad", (1.0, 0.62, 0.008), (LX, -0.78, 0.09), deck_dark, bevel=0.004, segs=2)
# key grid (simple raised caps)
keycap = principled("Key", (0.06, 0.07, 0.09), rough=0.45)
for r in range(5):
    for c in range(14):
        add_box("k", (0.17, 0.15, 0.02), (LX - 1.42 + c * 0.218, 0.47 - r * 0.2, 0.1), keycap, bevel=0.01, segs=1)

pivot = bpy.data.objects.new("Hinge", None); bpy.context.collection.objects.link(pivot)
pivot.location = (LX, 1.1, 0.09)
LID_W, LID_H, LID_T = 3.5, 2.2, 0.065
lid = add_box("Lid", (LID_W, LID_T, LID_H), (0, 0, LID_H / 2), alu, bevel=0.03); lid.parent = pivot
bez = add_box("Bezel", (LID_W - 0.1, 0.02, LID_H - 0.1), (0, -LID_T / 2 - 0.002, LID_H / 2), bezel, bevel=0.012); bez.parent = pivot
SW = 3.2; SH = SW / 1.6  # screenshot is 16:10
screen = add_plane("LaptopScreen", SW, SH, screen_mat("ScreenDashboard", "desktop-dashboard.png", 1.0),
                   parent=pivot, loc=(0, -LID_T / 2 - 0.016, LID_H / 2), rot=(math.radians(90), 0, 0))
pivot.rotation_euler = (math.radians(-16), 0, 0)

# ---------- phones ----------
def phone(name, shot, loc, rot_z, tilt):
    root = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(root)
    root.location = loc; root.rotation_euler = (math.radians(tilt), 0, math.radians(rot_z))
    H = 1.75; W = H * 1170 / 2532; PAD = 0.045
    body = add_box(name + "Body", (W + PAD * 2, 0.075, H + PAD * 2), (0, 0, 0), phone_frame, bevel=0.07, segs=8); body.parent = root
    blk = add_box(name + "Glass", (W + 0.02, 0.01, H + 0.02), (0, -0.036, 0), bezel, bevel=0.05, segs=6); blk.parent = root
    add_plane(name + "Screen", W, H, screen_mat(name + "Mat", shot, 1.0), parent=root, loc=(0, -0.0425, 0), rot=(math.radians(90), 0, 0))
    root.location.z += (H + PAD * 2) / 2 * math.cos(math.radians(tilt))
    return root

phone("PhoneA", "mobile-dashboard.png", (2.15, -1.6, 0.0), -14, -7)
phone("PhoneB", "mobile-checkin.png", (3.35, -0.7, 0.0), -24, -7)

# ---------- snow ----------
ico = bpy.data.meshes.new("flake")
bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=1); tmp = bpy.context.object; ico = tmp.data; bpy.ops.object.shade_smooth(); bpy.data.objects.remove(tmp)
snow_mat.node_tree.nodes["Emission"].inputs["Strength"].default_value = 3.0
placed = 0
while placed < 170:
    r = random.choice([0.008, 0.011, 0.015, 0.02, 0.028])
    pos = (random.uniform(-6.5, 7.5), random.uniform(-7.0, 5.0), random.uniform(0.15, 5.0))
    in_front_of_devices = -3.4 < pos[0] < 4.8 and -6.2 < pos[1] < 1.6 and pos[2] < 3.6
    if in_front_of_devices:
        continue  # keep the devices clear of foreground flakes
    i = placed; placed += 1
    o = bpy.data.objects.new(f"s{i}", ico); bpy.context.collection.objects.link(o)
    o.location = pos
    o.scale = (r, r, r)
    if not o.data.materials: o.data.materials.append(snow_mat)  # all flakes share one mesh

# ---------- lights ----------
def area(name, loc, energy, size, rgb, target=(1, 0, 1)):
    d = bpy.data.lights.new(name, "AREA"); d.energy = energy; d.size = size; d.color = rgb
    o = bpy.data.objects.new(name, d); bpy.context.collection.objects.link(o); o.location = loc
    c = o.constraints.new("TRACK_TO"); t = bpy.data.objects.new(name + "T", None); bpy.context.collection.objects.link(t); t.location = target
    c.target = t; c.track_axis = "TRACK_NEGATIVE_Z"; c.up_axis = "UP_Y"
area("Key", (-4, -5, 6), 520, 5, (0.75, 0.85, 1.0))
area("RimWarm", (6, 4, 3.5), 170, 3, (1.0, 0.72, 0.42), (1.5, 0, 1))
area("Fill", (5, -6, 2), 140, 6, (0.5, 0.6, 1.0))

# ---------- camera ----------
cam = bpy.data.cameras.new("Cam"); cam.lens = 30
cam.dof.use_dof = True; cam.dof.aperture_fstop = 9.0
co = bpy.data.objects.new("Cam", cam); bpy.context.collection.objects.link(co); sc.camera = co
co.location = (0.55, -7.8, 1.9)
tgt = bpy.data.objects.new("CamT", None); bpy.context.collection.objects.link(tgt); tgt.location = (0.55, 0, 1.25)
cam.dof.focus_object = tgt
c = co.constraints.new("TRACK_TO"); c.target = tgt; c.track_axis = "TRACK_NEGATIVE_Z"; c.up_axis = "UP_Y"

bpy.ops.render.render(write_still=True)
print("RENDER DONE ->", sc.render.filepath)
