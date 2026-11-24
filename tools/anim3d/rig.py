"""Procedural mannequin for the 3D exercise clips (Blender 5.x, run headless).

The figure is built from code on every run, so nothing binary lives in the repo:
an armature with a three-part spine, IK chains for arms and legs, rigid capsule meshes
parented to the bones, optional muscle highlight patches, a studio cyclorama, lights and a
camera that frames the whole loop.

Conventions: metres, Z up, the figure faces -Y at rest, its left side is +X ("L").
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

# ---- proportions (about 1.75 m) ----
ANKLE_Z = 0.085
P = {
    "pelvis": ((0, 0, 0.95), (0, 0, 1.06)),
    "spine": ((0, 0, 1.06), (0, 0, 1.24)),
    "chest": ((0, 0, 1.24), (0, 0, 1.43)),
    "neck": ((0, 0, 1.43), (0, 0, 1.53)),
    "head": ((0, 0, 1.53), (0, 0, 1.75)),
}
for s, x in (("L", 1), ("R", -1)):
    P[f"clav.{s}"] = ((0.02 * x, 0, 1.40), (0.18 * x, 0.01, 1.41))
    P[f"upperarm.{s}"] = ((0.19 * x, 0.01, 1.41), (0.20 * x, 0.02, 1.12))
    P[f"forearm.{s}"] = ((0.20 * x, 0.02, 1.12), (0.20 * x, 0.0, 0.86))
    P[f"hand.{s}"] = ((0.20 * x, 0.0, 0.86), (0.20 * x, -0.01, 0.76))
    P[f"thigh.{s}"] = ((0.095 * x, 0, 0.92), (0.10 * x, -0.01, 0.50))
    P[f"shin.{s}"] = ((0.10 * x, -0.01, 0.50), (0.10 * x, 0.01, ANKLE_Z))
    P[f"foot.{s}"] = ((0.10 * x, 0.01, ANKLE_Z), (0.105 * x, -0.17, 0.025))

PARENT = {
    "spine": "pelvis", "chest": "spine", "neck": "chest", "head": "neck",
}
for s in "LR":
    PARENT.update({
        f"clav.{s}": "chest", f"upperarm.{s}": f"clav.{s}", f"forearm.{s}": f"upperarm.{s}",
        f"hand.{s}": f"forearm.{s}", f"thigh.{s}": "pelvis", f"shin.{s}": f"thigh.{s}", f"foot.{s}": f"shin.{s}",
    })

# capsule radii (start, end) per bone; None = no mesh
RADIUS = {
    "spine": (0.105, 0.115), "neck": (0.048, 0.05),
    "clav": None,
    "upperarm": (0.055, 0.045), "forearm": (0.044, 0.034), "hand": (0.034, 0.03),
    "thigh": (0.085, 0.056), "shin": (0.054, 0.04), "foot": (0.04, 0.03),
}

# muscle highlight patches: bone, which half (direction in the body frame at rest), scale
MUSCLES = {
    "quads": [("thigh", "front")],
    "hamstrings": [("thigh", "back")],
    "glutes": [("pelvis_shape", "back")],
    "pecs": [("chest_shape", "front")],
    "lats": [("chest_shape", "back")],
    "abs": [("spine", "front")],
    "triceps": [("upperarm", "back")],
    "biceps": [("upperarm", "front")],
    "delts": [("shoulder", "all")],
    "calves": [("shin", "back")],
    "forearms": [("forearm", "all")],
    "abductors": [("thigh", "outer")],
    "adductors": [("thigh", "inner")],
    "upper_back": [("chest_shape", "back")],
    "core": [("spine", "all")],
}
BODY_DIR = {"front": Vector((0, -1, 0)), "back": Vector((0, 1, 0))}


def body_dir(side, bone):
    """Direction of a muscle half in the rest body frame; outer/inner mirror with the body side."""
    if side in ("outer", "inner"):
        x = 1 if bone.endswith(".L") else -1
        return Vector((x if side == "outer" else -x, 0, 0))
    return BODY_DIR[side]


def hexcol(h, a=1.0):
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, a)


THEMES = {
    # backdrop matches the animation card (--surface-2 of the Aurora theme), figure in soft clay
    "light": {"bg": "#e9eff3", "body": "#c9d1da", "body2": "#b4bec9", "muscle": "#2fbf9b", "gear": "#3d4652", "plate": "#262d36", "bench": "#5b6673", "water": "#8ccbe6", "ball": "#f2f4f6", "wood": "#b98a5a"},
    "dark": {"bg": "#162235", "body": "#aab6c4", "body2": "#8d9aaa", "muscle": "#43e0b5", "gear": "#5a6676", "plate": "#2a3444", "bench": "#3b4757", "water": "#2b6f8f", "ball": "#e4e8ec", "wood": "#8f6a46"},
}


def material(name, color, rough=0.55, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = hexcol(color)
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = hexcol(color)
        b.inputs["Emission Strength"].default_value = emit
    return m


def capsule_mesh(name, length, r1, r2, seg=28, rings=8, half=None):
    """Capsule along +Y from 0 to length (bone frame). half: local direction vector to keep one side."""
    bm = bmesh.new()
    prof = []
    for i in range(rings + 1):  # bottom hemisphere
        a = -math.pi / 2 + (math.pi / 2) * i / rings
        prof.append((r1 * math.cos(a), r1 * math.sin(a)))
    for i in range(rings + 1):  # top hemisphere
        a = (math.pi / 2) * i / rings
        prof.append((r2 * math.cos(a), length + r2 * math.sin(a)))
    verts = []
    for rr, y in prof:
        ring = []
        for k in range(seg):
            t = 2 * math.pi * k / seg
            ring.append(bm.verts.new((rr * math.cos(t), y, rr * math.sin(t))))
        verts.append(ring)
    for a, b in zip(verts, verts[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    if half is not None:
        drop = [f for f in bm.faces if f.calc_center_median().xz.normalized().dot(half.xz.normalized() if half.xz.length else half.xz) < 0.15]
        bmesh.ops.delete(bm, geom=drop, context="FACES")
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    return me


def ellipsoid_mesh(name, rx, ry, rz, half=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=1.0)
    bmesh.ops.scale(bm, vec=(rx, ry, rz), verts=bm.verts)
    if half is not None:
        drop = [f for f in bm.faces if f.calc_center_median().normalized().dot(half) < 0.2]
        bmesh.ops.delete(bm, geom=drop, context="FACES")
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    return me


def obj(name, me, mat, coll):
    o = bpy.data.objects.new(name, me)
    o.data.materials.append(mat)
    coll.objects.link(o)
    return o


def attach(o, arm, bone, rest_world):
    """Parent o to a bone keeping the given world matrix at rest."""
    o.parent = arm
    o.parent_type = "BONE"
    o.parent_bone = bone
    bpy.context.view_layer.update()
    o.matrix_world = rest_world


class Figure:
    def __init__(self, theme, muscles):
        self.t = THEMES[theme]
        self.coll = bpy.context.scene.collection
        self.mat = {k: material(k, self.t[k]) for k in ("body", "body2", "gear", "plate", "bench", "water", "ball", "wood")}
        self.mat["muscle"] = material("muscle", self.t["muscle"], rough=0.45, emit=0.15)
        self.build_armature()
        self.build_body(set(muscles))

    # ---- armature ----
    def build_armature(self):
        ad = bpy.data.armatures.new("rig")
        arm = bpy.data.objects.new("rig", ad)
        self.coll.objects.link(arm)
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode="EDIT")
        for name, (h, t) in P.items():
            b = ad.edit_bones.new(name)
            b.head, b.tail = Vector(h), Vector(t)
            # roll so that every bone's local Z points to the body's front where possible
            b.align_roll(Vector((0, -1, 0)) if abs(Vector(t)[1] - Vector(h)[1]) < 0.1 else Vector((0, 0, 1)))
        for c, p in PARENT.items():
            ad.edit_bones[c].parent = ad.edit_bones[p]
            ad.edit_bones[c].use_connect = False
        bpy.ops.object.mode_set(mode="POSE")
        for pb in arm.pose.bones:
            pb.rotation_mode = "QUATERNION"
        bpy.ops.object.mode_set(mode="OBJECT")
        self.arm = arm

    def rest(self, bone):
        return self.arm.matrix_world @ self.arm.data.bones[bone].matrix_local

    def to_local(self, bone, v):
        return self.rest(bone).to_3x3().inverted() @ v

    # ---- body meshes ----
    def build_body(self, muscles):
        arm = self.arm
        patch = {}
        for m in muscles:
            for part, side in MUSCLES.get(m, []):
                patch.setdefault(part, set()).add(side)

        def seg(bone, kind, near):
            r = RADIUS[kind]
            if r is None:
                return
            L = (Vector(P[bone][1]) - Vector(P[bone][0])).length
            mat = self.mat["body" if near else "body2"]
            o = obj(bone, capsule_mesh(bone, L, *r), mat, self.coll)
            attach(o, arm, bone, self.rest(bone))
            for side in patch.get(kind, ()):
                half = None if side == "all" else self.to_local(bone, body_dir(side, bone))
                po = obj(f"{bone}-{side}", capsule_mesh(f"{bone}-{side}", L, r[0] * 1.04, r[1] * 1.04, half=half), self.mat["muscle"], self.coll)
                attach(po, arm, bone, self.rest(bone))

        seg("spine", "spine", True)
        seg("neck", "neck", True)
        for s in "LR":
            near = s == "L"
            for k in ("upperarm", "forearm", "hand", "thigh", "shin", "foot"):
                seg(f"{k}.{s}", k, near)

        def shape(name, bone, center, radii, kinds):
            rw = self.rest(bone)
            world = Matrix.Translation(Vector(center)) @ rw.to_3x3().to_4x4()
            o = obj(name, ellipsoid_mesh(name, *self._local_radii(bone, radii)), self.mat["body"], self.coll)
            attach(o, arm, bone, world)
            for side in patch.get(kinds, ()):
                half = None if side == "all" else self.to_local(bone, body_dir(side, bone))
                lr = self._local_radii(bone, [x * 1.03 for x in radii])
                po = obj(f"{name}-{side}", ellipsoid_mesh(f"{name}-{side}", *lr, half=half), self.mat["muscle"], self.coll)
                attach(po, arm, bone, world)

        shape("pelvis_shape", "pelvis", (0, 0.0, 0.97), (0.165, 0.115, 0.12), "pelvis_shape")
        shape("chest_shape", "chest", (0, 0.0, 1.33), (0.185, 0.12, 0.15), "chest_shape")
        head = obj("head_shape", ellipsoid_mesh("head_shape", 0.092, 0.105, 0.115), self.mat["body"], self.coll)
        attach(head, arm, "head", Matrix.Translation(Vector((0, -0.01, 1.64))) @ self.rest("head").to_3x3().to_4x4())
        # a small nose shows which way the head faces
        nose = obj("nose", ellipsoid_mesh("nose", 0.02, 0.02, 0.025), self.mat["body"], self.coll)
        attach(nose, arm, "head", Matrix.Translation(Vector((0, -0.105, 1.63))))
        for s, x in (("L", 1), ("R", -1)):
            sh = obj(f"shoulder.{s}", ellipsoid_mesh(f"shoulder.{s}", 0.065, 0.065, 0.065), self.mat["body" if s == "L" else "body2"], self.coll)
            attach(sh, arm, f"upperarm.{s}", Matrix.Translation(Vector(P[f"upperarm.{s}"][0])))
            if "shoulder" in patch:
                po = obj(f"shoulder.{s}-all", ellipsoid_mesh(f"shoulder.{s}-all", 0.068, 0.068, 0.068), self.mat["muscle"], self.coll)
                attach(po, arm, f"upperarm.{s}", Matrix.Translation(Vector(P[f"upperarm.{s}"][0])))

    def _local_radii(self, bone, radii):
        # radii are given along world X, Y, Z at rest; express them along the bone's local axes
        m = self.rest(bone).to_3x3()
        out = []
        for ax in (m.col[0], m.col[1], m.col[2]):
            a = Vector(ax).normalized()
            out.append(abs(a.x) * radii[0] + abs(a.y) * radii[1] + abs(a.z) * radii[2])
        return out

    # ---- pose solving ----
    def length(self, bone):
        return (Vector(P[bone][1]) - Vector(P[bone][0])).length


def euler_matrix(deg):
    """4x4 rotation from XYZ euler degrees."""
    from mathutils import Euler
    return Euler([math.radians(v) for v in deg], "XYZ").to_matrix().to_4x4()


def two_bone(a, t, l1, l2, hint):
    """Analytic two-bone IK: joint positions from root a to target t, the middle joint bending
    towards `hint`. Returns (mid, end, gap) where gap > 0 means the target was out of reach."""
    v = t - a
    d_full = v.length
    d = min(d_full, l1 + l2 - 1e-4)
    d = max(d, abs(l1 - l2) + 1e-4)
    u = v.normalized()
    cos_a = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
    sin_a = math.sqrt(max(0.0, 1 - cos_a * cos_a))
    b = hint - u * hint.dot(u)
    if b.length < 1e-6:
        b = Vector((0, -1, 0)) - u * u.y * -1
    b.normalize()
    mid = a + u * (l1 * cos_a) + b * (l1 * sin_a)
    end = a + u * d
    return mid, end, max(0.0, d_full - (l1 + l2))


def basis(y_dir, z_hint):
    """Rotation whose Y axis is y_dir and whose Z axis points as close to z_hint as possible."""
    y = y_dir.normalized()
    z = z_hint - y * z_hint.dot(y)
    if z.length < 1e-6:
        z = Vector((0, 0, 1)) - y * y.z
    z.normalize()
    x = y.cross(z)
    return Matrix((x, y, z)).transposed()
