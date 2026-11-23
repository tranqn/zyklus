"""Render a 3D exercise clip with Blender (headless).

  blender -b --factory-startup -P tools/anim3d/build.py -- <exercise> [--theme light|dark] [--stills] [--size 540]

Builds the mannequin (rig.py), the props and the keyframed loop from exercises.py, checks the
motion numerically (floor, reach, joint ranges), frames the camera around the whole loop and
renders PNG frames into tools/anim3d/.work/<exercise>-<theme>/. tools/anim3d/encode.sh turns
them into MP4 clips. --stills renders only the key poses (fast preview).
"""
import math
import os
import sys

import bpy
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import rig  # noqa: E402
from exercises import EXERCISES  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
name = argv[0]
theme = argv[argv.index("--theme") + 1] if "--theme" in argv else "light"
stills = "--stills" in argv
size = int(argv[argv.index("--size") + 1]) if "--size" in argv else 540
FPS = 30
ex = EXERCISES[name]

# ---- clean scene ----
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS

fig = rig.Figure(theme, ex.get("muscles", []))
arm = fig.arm
T = fig.t


def rot(deg):
    return Euler([math.radians(a) for a in deg], "XYZ").to_matrix()


# ---- props ----
props = {}


def cylinder(pname, radius, depth, mat, axis="X"):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, vertices=32)
    o = bpy.context.active_object
    o.name = pname
    if axis == "X":
        o.rotation_euler = (0, math.radians(90), 0)
    bpy.ops.object.transform_apply(rotation=True)
    o.data.materials.append(fig.mat[mat])
    bpy.ops.object.shade_smooth()
    return o


def barbell(spec):
    bar = cylinder("bar", 0.015, spec.get("length", 1.7), "gear")
    for x in (-1, 1):
        for i, (r, d) in enumerate(((0.225, 0.05), (0.18, 0.035))):
            p = cylinder(f"plate{x}{i}", r, d, "plate")
            p.location = (x * (0.62 + i * 0.045), 0, 0)
            p.parent = bar
        c = cylinder(f"collar{x}", 0.03, 0.03, "gear")
        c.location = (x * 0.57, 0, 0)
        c.parent = bar
    return bar


def box(pname, center, dims, mat):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    o.name = pname
    o.scale = dims
    o.location = center
    bpy.ops.object.transform_apply(scale=True)
    bev = o.modifiers.new("bevel", "BEVEL")
    bev.width = 0.025
    bev.segments = 4
    o.data.materials.append(fig.mat[mat])
    return o


for p in ex.get("props", []):
    kind = p["type"]
    if kind == "barbell":
        b = barbell(p)
        if "bone" in p:
            rig.attach(b, arm, p["bone"], Matrix.Translation(Vector(p["at"])))
        props["bar"] = b
    elif kind == "bench":
        props["bench"] = box("bench", p["center"], p["dims"], "bench")
        for dx in (-1, 1):  # two legs under the pad
            box(f"bench_leg{dx}", (p["center"][0], p["center"][1] + dx * (p["dims"][1] / 2 - 0.12), p["center"][2] / 2), (0.08, 0.08, p["center"][2]), "gear")
    elif kind == "pullup_bar":
        b = cylinder("bar", 0.017, p.get("length", 1.5), "gear")
        b.location = p["at"]
        for dx in (-1, 1):
            post = cylinder(f"post{dx}", 0.03, p["at"][2], "gear", axis="Z")
            post.location = (dx * p.get("length", 1.5) / 2, p["at"][1], p["at"][2] / 2)
        props["bar"] = b

# ---- baked animation: the pose is solved for every frame (own two-bone IK, see rig.py) ----
pb = arm.pose.bones
REST = {b.name: fig.rest(b.name) for b in arm.data.bones}
HINT = ex.get("hints", {})
KNEE = Vector(HINT.get("knee", (0.15, -1.0, 0.0)))   # body frame at rest: x outward (mirrored for R), -y front
ELBOW = Vector(HINT.get("elbow", (0.35, 1.0, -0.4)))  # where the elbows point
SEGS = ("spine", "chest", "neck", "head")


def ease(t):
    return 0.5 - 0.5 * math.cos(math.pi * t)


def lerp(a, b, t):
    return [x + (y - x) * t for x, y in zip(a, b)]


def blend(p, q, t):
    """Pose between two key poses (q may be the same as p during holds)."""
    out = {"pelvis": {}, "feet": {}}
    qa = Euler([math.radians(v) for v in p["pelvis"].get("rot", (0, 0, 0))]).to_quaternion()
    qb = Euler([math.radians(v) for v in q["pelvis"].get("rot", (0, 0, 0))]).to_quaternion()
    out["pelvis"]["at"] = lerp(p["pelvis"]["at"], q["pelvis"]["at"], t)
    out["pelvis"]["q"] = qa.slerp(qb, t)
    for k in SEGS:
        out[k] = lerp(p.get(k, (0, 0, 0)), q.get(k, (0, 0, 0)), t)
    for s in "LR":
        fp, fq = p["feet"][s], q["feet"][s]
        out["feet"][s] = {"at": lerp(fp["at"], fq["at"], t), "yaw": fp.get("yaw", 0) + (fq.get("yaw", 0) - fp.get("yaw", 0)) * t,
                          "pitch": fp.get("pitch", 0) + (fq.get("pitch", 0) - fp.get("pitch", 0)) * t, "follow_body": fp.get("follow_body", False)}
    if "hands" in p:
        out["hands"] = {s: lerp(p["hands"][s], q["hands"][s], t) for s in "LR"}
    if "bar" in p:
        out["bar"] = lerp(p["bar"], q["bar"], t)
    out["hands_flat"] = p.get("hands_flat", False)
    return out


# timeline: (start frame, hold frames, move frames) per phase
timeline, frame = [], 0
for ph in ex["phases"]:
    hold = round(ph.get("hold", 0) * FPS)
    move = round(ph["move"] * FPS)
    timeline.append((frame, hold, move))
    frame += hold + move
END = frame
scene.frame_start, scene.frame_end = 0, END - 1  # frame END equals frame 0: seamless loop


def pose_at(f):
    phases = ex["phases"]
    for i, (start, hold, move) in enumerate(timeline):
        if f < start + hold + move:
            p = phases[i]["pose"]
            q = phases[(i + 1) % len(phases)]["pose"]
            t = 0.0 if f < start + hold else ease((f - start - hold) / move)
            return blend(p, q, t)
    return blend(phases[0]["pose"], phases[0]["pose"], 0)


grip = ex.get("grip")
problems = []


def set_bone(name, m3, at):
    pb[name].matrix = Matrix.Translation(at) @ m3.to_4x4()


def solve(f):
    pose = pose_at(f)
    R = pose["pelvis"]["q"].to_matrix()
    set_bone("pelvis", R @ REST["pelvis"].to_3x3(), Vector(pose["pelvis"]["at"]))
    for k in SEGS:
        pb[k].rotation_quaternion = Euler([math.radians(v) for v in pose[k]]).to_quaternion()
    bpy.context.view_layer.update()
    if "bar" in pose and "bar" in props and props["bar"].parent is None:
        props["bar"].location = pose["bar"]
        bpy.context.view_layer.update()
    chest_rot = pb["chest"].matrix.to_3x3() @ REST["chest"].to_3x3().inverted()
    limbs = {}
    for s, x in (("L", 1), ("R", -1)):
        mir = Vector((x, 1, 1))
        # arms
        sh = pb[f"upperarm.{s}"].head.copy()
        if grip and grip.get("hang"):
            # arms hang straight down from the shoulders; the bar is placed between the hands
            reach = fig.length(f"upperarm.{s}") + fig.length(f"forearm.{s}") - 0.01
            dx = x * grip["dx"] - sh.x
            wrist = Vector((x * grip["dx"], sh.y - 0.02, sh.z - math.sqrt(max(0.0, reach * reach - dx * dx - 0.0004))))
        elif grip:
            wrist = props[grip["prop"]].matrix_world @ Vector((x * grip["dx"], grip.get("dy", 0), grip.get("dz", 0)))
        else:
            wrist = Vector(pose["hands"][s])
        eh = chest_rot @ (ELBOW * mir)
        el, w, gap = rig.two_bone(sh, wrist, fig.length(f"upperarm.{s}"), fig.length(f"forearm.{s}"), eh)
        if gap > 0.015:
            problems.append(f"Frame {f}: Hand {s} erreicht das Ziel nicht ({gap * 100:.1f} cm)")
        limbs[f"arm.{s}"] = (sh, el, w, -eh)
        # legs
        hip = pb[f"thigh.{s}"].head.copy()
        ft = pose["feet"][s]
        kh = R @ (KNEE * mir)
        kn, an, gap = rig.two_bone(hip, Vector(ft["at"]), fig.length(f"thigh.{s}"), fig.length(f"shin.{s}"), kh)
        if gap > 0.015:
            problems.append(f"Frame {f}: Fuß {s} erreicht das Ziel nicht ({gap * 100:.1f} cm)")
        base = R if ft["follow_body"] else Matrix.Identity(3)
        frot = base @ rot((ft["pitch"], 0, ft["yaw"] * x)) @ REST[f"foot.{s}"].to_3x3()
        limbs[f"leg.{s}"] = (hip, kn, an, kh, frot)
        knee_angle = math.degrees((kn - hip).angle(an - kn))
        if knee_angle > 150:
            problems.append(f"Frame {f}: Knie {s} über 150° gebeugt")
        elbow_angle = math.degrees((el - sh).angle(w - el))
        if elbow_angle > 155:
            problems.append(f"Frame {f}: Ellbogen {s} über 155° gebeugt")
    if grip and grip.get("hang"):
        bar_at = (limbs["arm.L"][2] + limbs["arm.R"][2]) / 2
        props[grip["prop"]].location = bar_at
    # parents first; every level needs the evaluated parent before the child is set
    for s in "LR":
        sh, el, w, zh = limbs[f"arm.{s}"]
        set_bone(f"upperarm.{s}", rig.basis(el - sh, zh), sh)
        hip, kn, an, kh, _ = limbs[f"leg.{s}"]
        set_bone(f"thigh.{s}", rig.basis(kn - hip, kh), hip)
    bpy.context.view_layer.update()
    for s in "LR":
        sh, el, w, zh = limbs[f"arm.{s}"]
        set_bone(f"forearm.{s}", rig.basis(w - el, zh), el)
        hip, kn, an, kh, _ = limbs[f"leg.{s}"]
        set_bone(f"shin.{s}", rig.basis(an - kn, kh), kn)
    bpy.context.view_layer.update()
    for s in "LR":
        sh, el, w, zh = limbs[f"arm.{s}"]
        # hands on the floor lie flat, fingers forward; otherwise they continue the forearm
        hand = rig.basis(Vector((0, -1, 0.05)), Vector((0, 0, 1))) if pose["hands_flat"] else rig.basis(w - el, zh)
        set_bone(f"hand.{s}", hand, w)
        set_bone(f"foot.{s}", limbs[f"leg.{s}"][4], limbs[f"leg.{s}"][2])
    bpy.context.view_layer.update()


for f in range(0, END + 1):
    solve(f)
    for b in pb:
        b.keyframe_insert("location", frame=f)
        b.keyframe_insert("rotation_quaternion", frame=f)
    if "bar" in props and props["bar"].parent is None:
        props["bar"].keyframe_insert("location", frame=f)  # also when it follows hanging hands

# floor: exact vertex test every other frame
body = [o for o in bpy.data.objects if o.type == "MESH" and o.parent == arm]
for f in range(0, END, 2):
    scene.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    low, low_name = 1e9, ""
    for o in body:
        ev = o.evaluated_get(dg)
        z = min((ev.matrix_world @ v.co).z for v in ev.data.vertices)
        if z < low:
            low, low_name = z, o.name
    if low < -0.01:
        problems.append(f"Frame {f}: {low_name} {low:.3f} m unter dem Boden")
seen = set()
for p in problems:
    k = "".join(ch for ch in p.split(": ", 1)[1] if not ch.isdigit() and ch not in ".-")
    if k not in seen:
        seen.add(k)
        print("CHECK", p)
print(f"CHECKS {'OK' if not problems else str(len(problems)) + ' Befunde'}")
key_frames = [start for start, _, _ in timeline] + [start + hold + move // 2 for start, hold, move in timeline]
key_frames = sorted(set(key_frames))

# ---- studio: cyclorama, lights, camera ----
cam_cfg = dict(ex.get("camera", {}))
if "--az" in argv:  # debug views from another angle
    cam_cfg["az"] = float(argv[argv.index("--az") + 1])
if "--el" in argv:
    cam_cfg["el"] = float(argv[argv.index("--el") + 1])
az = math.radians(cam_cfg.get("az", 45))
el = math.radians(cam_cfg.get("el", 10))
view = Vector((math.sin(az), -math.cos(az), 0))  # horizontal direction from the figure to the camera

# bounding box of the whole loop (body + props)
lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
for f in range(0, END, 3):
    scene.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    for o in meshes:
        if o.name.startswith(("post", "bench_leg")):
            continue
        for c in o.bound_box:
            w = o.evaluated_get(dg).matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
lo.z = min(lo.z, 0)
center = (lo + hi) / 2
radius = (hi - lo).length / 2

# floor that curves up into a back wall behind the figure, seen from the camera
import bmesh  # noqa: E402

bm = bmesh.new()
prof = [(-6, 0), (1.2, 0)] + [(1.2 + 1.5 * math.sin(a / 10 * math.pi / 2), 1.5 - 1.5 * math.cos(a / 10 * math.pi / 2)) for a in range(1, 11)] + [(2.7, 6)]
back = -view
side = Vector((-view.y, view.x, 0))
rows = []
for d, z in prof:
    rows.append([bm.verts.new(center.xy.to_3d() + back * (d + radius * 0.6) + side * w + Vector((0, 0, z))) for w in (-8, 8)])
for a, b in zip(rows, rows[1:]):
    bm.faces.new((a[0], a[1], b[1], b[0]))
me = bpy.data.meshes.new("cyc")
bm.to_mesh(me)
bm.free()
for poly in me.polygons:
    poly.use_smooth = True
cyc = bpy.data.objects.new("cyc", me)
scene.collection.objects.link(cyc)
cm = rig.material("cyc", T["bg"], rough=0.9)
nodes = cm.node_tree.nodes
nodes["Principled BSDF"].inputs["Emission Color"].default_value = rig.hexcol(T["bg"])
nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.35
cyc.data.materials.append(cm)

world = bpy.data.worlds.new("w")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = rig.hexcol(T["bg"])
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.35
scene.world = world


def light(lname, kind, loc, energy, size_):
    ld = bpy.data.lights.new(lname, kind)
    ld.energy = energy
    if kind == "AREA":
        ld.size = size_
    lo_ = bpy.data.objects.new(lname, ld)
    scene.collection.objects.link(lo_)
    lo_.location = loc
    d = center - Vector(loc)
    lo_.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return lo_


key_dir = (view + side * 0.9).normalized()
light("key", "AREA", center + key_dir * 3.2 + Vector((0, 0, 2.6)), 140, 2.5)
light("fill", "AREA", center + (view - side * 1.2).normalized() * 3.5 + Vector((0, 0, 0.8)), 45, 3.0)
light("rim", "AREA", center - view * 2.5 + Vector((0, 0, 2.8)), 110, 1.5)

cd = bpy.data.cameras.new("cam")
cd.lens = 50
camo = bpy.data.objects.new("cam", cd)
scene.collection.objects.link(camo)
scene.camera = camo
fov = 2 * math.atan(cd.sensor_width / 2 / cd.lens)
dist = radius * 1.12 / math.sin(fov / 2)
direction = Vector((view.x * math.cos(el), view.y * math.cos(el), math.sin(el)))
camo.location = center + direction * dist
camo.rotation_euler = (center - camo.location).to_track_quat("-Z", "Y").to_euler()

# ---- render settings ----
r = scene.render
r.engine = "BLENDER_EEVEE"
r.resolution_x = r.resolution_y = size
r.film_transparent = False
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
scene.eevee.taa_render_samples = 32
out = os.path.join(HERE, ".work", f"{name}-{theme}" + (f"-az{int(cam_cfg['az'])}" if "--az" in argv else ""))
os.makedirs(out, exist_ok=True)
frames = key_frames if stills else range(0, END)
for f in frames:
    scene.frame_set(f)
    r.filepath = os.path.join(out, f"{f:04d}.png")
    bpy.ops.render.render(write_still=True)
print(f"RENDERED {len(list(frames))} frames, loop {END / FPS:.2f} s -> {out}")
