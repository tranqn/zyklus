"""Equipment for the 3D clips: static props, props carried by a bone, and lines (cables, bands,
machine levers) that are re-aimed every frame between two points.

A point is either a fixed [x, y, z] or a reference string:
  'wrist.L' / 'wrist.R'   end of the forearm      'hands'   midpoint of both wrists
  'elbow.L' / 'knee.R'    middle joints           'ankle.L' end of the shin
  'hip'                   pelvis head             'chest'   top of the chest bone
  'prop:<name>'           world position of another prop (e.g. 'prop:bar')
Prop specs (metres, world space, the figure faces -Y):
  barbell     {length?, bone?, at?, name?}            bar with plates; on a bone or moved by poses ('bar')
  dumbbells   {hands: 'both'|'L'|'R', size?}          one dumbbell per hand, handle across the palm
  kettlebell  {hands: 'L'|'R'|'both'|'goblet'}        bell hanging below the hand(s)
  plate       {hands: 'goblet'|'L'|'R'}               a single plate held in the hand(s)
  handle      {hands}                                 short cable handle (or rope with rope: True)
  bench       {center, dims, incline?, hinge_y?}      flat pad with legs; incline tilts a backrest (degrees)
  box         {center, dims, mat?, rot?}              any block: plyo box, step, seat, pad, wall, post, mat
  pad         {bone, at, dims}                        block carried by a bone (leg extension roller, ...)
  pullup_bar  {at, length?, posts?}                   horizontal bar along X with two posts
  dip_bars    {y, z, width?, length?}                 two parallel bars along Y at x = +-width/2
  pulley      {at, height?}                           cable column: post with a wheel at `at`
  cable/band/lever {a, b, radius?}                    line between two points, re-aimed every frame
  ball        {radius?, at?, mat?}                    sphere; poses move it with "move": {name: (x, y, z)}
  held        {hand, dims, offset?, rot?, mat?}       block carried by a hand (racket, paddle, pole)
Materials (mat): body, gear, plate, bench, muscle, water, ball, wood.
Any prop with a name can be moved by poses: "move": {"<name>": (x, y, z)}.
"""
import math

import bpy
from mathutils import Matrix, Vector

import rig

LINE_RADIUS = {"cable": 0.006, "band": 0.012, "lever": 0.025}
LINE_MAT = {"cable": "gear", "band": "muscle", "lever": "gear"}


class Props:
    def __init__(self, fig, specs):
        self.fig = fig
        self.arm = fig.arm
        self.objs = {}
        self.lines = []
        self.world_keyed = []
        self.moving = set()  # props a pose moves with "move": {name: (x, y, z)}
        for i, spec in enumerate(specs):
            getattr(self, "_" + spec["type"])(spec, spec.get("name", f"{spec['type']}{i}"))

    # ---- primitives ----
    def cylinder(self, name, radius, depth, mat, axis="X", verts=32):
        bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, vertices=verts)
        o = bpy.context.active_object
        o.name = name
        if axis == "X":
            o.rotation_euler = (0, math.radians(90), 0)
        elif axis == "Y":
            o.rotation_euler = (math.radians(90), 0, 0)
        bpy.ops.object.transform_apply(rotation=True)
        o.data.materials.append(self.fig.mat[mat])
        bpy.ops.object.shade_smooth()
        return o

    def block(self, name, center, dims, mat="bench", rot=(0, 0, 0)):
        bpy.ops.mesh.primitive_cube_add(size=1)
        o = bpy.context.active_object
        o.name = name
        o.scale = dims
        bpy.ops.object.transform_apply(scale=True)
        o.rotation_euler = [math.radians(a) for a in rot]
        o.location = center
        bev = o.modifiers.new("bevel", "BEVEL")
        bev.width = min(0.025, min(dims) / 3)
        bev.segments = 4
        o.data.materials.append(self.fig.mat[mat])
        return o

    def sphere(self, name, radius, mat):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, segments=32, ring_count=16)
        o = bpy.context.active_object
        o.name = name
        o.data.materials.append(self.fig.mat[mat])
        bpy.ops.object.shade_smooth()
        return o

    def on_hand(self, o, side, offset=(0, 0, 0)):
        """Carry o in a hand: offset is given in the hand bone's frame (Y along the hand)."""
        bone = f"hand.{side}"
        rest = self.fig.rest(bone)
        rig.attach(o, self.arm, bone, rest @ Matrix.Translation(Vector(offset)))

    def hands_of(self, spec):
        h = spec.get("hands", "both")
        return {"both": ("L", "R"), "L": ("L",), "R": ("R",)}.get(h, ())

    # ---- prop types ----
    def _barbell(self, spec, name):
        name = spec.get("name", "bar")
        bar = self.cylinder(name, 0.015, spec.get("length", 1.7), "gear")
        for x in (-1, 1):
            for i, (r, d) in enumerate(((0.225, 0.05), (0.18, 0.035))):
                p = self.cylinder(f"{name}-plate{x}{i}", r, d, "plate")
                p.location = (x * (0.62 + i * 0.045), 0, 0)
                p.parent = bar
            c = self.cylinder(f"{name}-collar{x}", 0.03, 0.03, "gear")
            c.location = (x * 0.57, 0, 0)
            c.parent = bar
        if "bone" in spec:
            rig.attach(bar, self.arm, spec["bone"], Matrix.Translation(Vector(spec["at"])))
        else:
            self.world_keyed.append(bar)
        self.objs[name] = bar

    def _dumbbells(self, spec, name):
        s = spec.get("size", 1.0)
        for side in self.hands_of(spec):
            # handle across the palm (bone X), heads at both ends
            h = self.cylinder(f"db-{side}", 0.016, 0.16 * s, "gear")
            for x in (-1, 1):
                head = self.cylinder(f"db-{side}-head{x}", 0.045 * s, 0.07 * s, "plate")
                head.location = (x * 0.1 * s, 0, 0)
                head.parent = h
            self.on_hand(h, side, (0, 0.06, 0))
            self.objs[f"db.{side}"] = h

    def _kettlebell(self, spec, name):
        hands = spec.get("hands", "R")
        sides = ("L",) if hands == "goblet" else self.hands_of(spec)
        for side in sides:
            bell = self.sphere(f"kb-{side}", 0.085, "plate")
            ring = self.cylinder(f"kb-{side}-handle", 0.05, 0.02, "plate", axis="X")
            ring.location = (0, 0, 0.09)
            ring.parent = bell
            # goblet: held by the horns at chest height, bell below the hands; otherwise it hangs
            off = (-0.1, 0.06, 0.0) if hands == "goblet" else (0, 0.17, 0)
            self.on_hand(bell, side, off)
            self.objs[f"kb.{side}"] = bell

    def _plate(self, spec, name):
        hands = spec.get("hands", "goblet")
        side = "L" if hands == "goblet" else hands
        p = self.cylinder(f"plate-{side}", 0.16, 0.035, "plate", axis="X")
        self.on_hand(p, side, (-0.1 if hands == "goblet" else 0, 0.06, 0))
        self.objs[name] = p

    def _handle(self, spec, name):
        for side in self.hands_of(spec):
            if spec.get("rope"):
                o = self.cylinder(f"rope-{side}", 0.018, 0.12, "plate", axis="Y")
            else:
                o = self.cylinder(f"handle-{side}", 0.014, 0.12, "gear")
            self.on_hand(o, side, (0, 0.05, 0))
            self.objs[f"handle.{side}"] = o

    def _bench(self, spec, name):
        c, d = Vector(spec["center"]), spec["dims"]
        inc = spec.get("incline", 0)
        if inc:
            # seat part plus a backrest hinged at hinge_y, tilted up towards +Y by `incline` degrees
            hy = spec.get("hinge_y", c.y - d[1] * 0.15)
            seat_len = hy - (c.y - d[1] / 2)
            self.block(f"{name}-seat", (c.x, c.y - d[1] / 2 + seat_len / 2, c.z), (d[0], seat_len, d[2]))
            back_len = d[1] - seat_len
            a = math.radians(inc)
            mid = Vector((c.x, hy + math.cos(a) * back_len / 2, c.z + math.sin(a) * back_len / 2))
            self.block(f"{name}-back", mid, (d[0], back_len, d[2]), rot=(inc, 0, 0))
            self.block(f"{name}-strut", (c.x, hy + math.cos(a) * back_len * 0.6, (c.z + math.sin(a) * back_len * 0.6) / 2), (0.06, 0.06, c.z + math.sin(a) * back_len * 0.6), "gear")
        else:
            self.objs[name] = self.block(name, c, d)
        leg = c.z - d[2] / 2
        if leg > 0.05:  # two legs under a raised pad (a pad down to the floor is a solid block)
            for dy in (-1, 1):
                self.block(f"{name}-leg{dy}", (c.x, c.y + dy * (d[1] / 2 - 0.12), leg / 2), (0.08, 0.08, leg), "gear")

    def _box(self, spec, name):
        self.objs[name] = self.block(name, spec["center"], spec["dims"], spec.get("mat", "bench"), spec.get("rot", (0, 0, 0)))

    def _pad(self, spec, name):
        o = self.block(name, (0, 0, 0), spec["dims"], spec.get("mat", "bench"))
        rig.attach(o, self.arm, spec["bone"], Matrix.Translation(Vector(spec["at"])))
        self.objs[name] = o

    def _pullup_bar(self, spec, name):
        L = spec.get("length", 1.5)
        b = self.cylinder(spec.get("name", "bar"), 0.017, L, "gear")
        b.location = spec["at"]
        if spec.get("posts", True):
            for dx in (-1, 1):
                post = self.cylinder(f"{name}-post{dx}", 0.03, spec["at"][2], "gear", axis="Z")
                post.location = (dx * L / 2, spec["at"][1], spec["at"][2] / 2)
        self.objs[spec.get("name", "bar")] = b

    def _dip_bars(self, spec, name):
        w, L, y, z = spec.get("width", 0.55), spec.get("length", 0.9), spec["y"], spec["z"]
        for x in (-1, 1):
            bar = self.cylinder(f"{name}-bar{x}", 0.02, L, "gear", axis="Y")
            bar.location = (x * w / 2, y, z)
            for dy in (-1, 1):
                post = self.cylinder(f"{name}-post{x}{dy}", 0.025, z, "gear", axis="Z")
                post.location = (x * w / 2, y + dy * (L / 2 - 0.05), z / 2)

    def _pulley(self, spec, name):
        at = Vector(spec["at"])
        top = max(at.z + 0.15, spec.get("height", 2.2))
        post = self.cylinder(f"{name}-post", 0.04, top, "gear", axis="Z")
        post.location = (at.x, at.y + 0.08, top / 2)
        wheel = self.cylinder(f"{name}-wheel", 0.05, 0.03, "plate", axis="X")
        wheel.location = at
        self.objs[name] = wheel

    def _line(self, spec, name, kind):
        r = spec.get("radius", LINE_RADIUS[kind])
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=1, vertices=16)
        o = bpy.context.active_object
        o.name = name
        o.data.transform(Matrix.Translation((0, 0, 0.5)))  # spans local z 0..1
        o.data.materials.append(self.fig.mat[LINE_MAT[kind]])
        o.rotation_mode = "QUATERNION"
        self.lines.append((o, spec["a"], spec["b"]))

    def _ball(self, spec, name):
        """A ball (football, basketball, tennis ball, shuttlecock body); move it with pose "move"."""
        o = self.sphere(name, spec.get("radius", 0.11), spec.get("mat", "ball"))
        o.location = spec.get("at", (0, -0.5, 0.11))
        self.objs[name] = o

    def _held(self, spec, name):
        """A block carried by a hand: racket, paddle, ski pole, rope handle, dumbbell for one hand.
        offset/rot in the hand bone's frame (Y runs along the hand, out of the fingers)."""
        o = self.block(name, (0, 0, 0), spec["dims"], spec.get("mat", "gear"))
        side = spec.get("hand", "R")
        rest = self.fig.rest(f"hand.{side}")
        r = spec.get("rot", (0, 0, 0))
        local = Matrix.Translation(Vector(spec.get("offset", (0, 0.05, 0)))) @ rig.euler_matrix(r)
        rig.attach(o, self.arm, f"hand.{side}", rest @ local)
        self.objs[name] = o

    def _cable(self, spec, name):
        self._line(spec, name, "cable")

    def _band(self, spec, name):
        self._line(spec, name, "band")

    def _lever(self, spec, name):
        self._line(spec, name, "lever")

    # ---- per frame ----
    def point(self, ref):
        if not isinstance(ref, str):
            return Vector(ref)
        pb = self.arm.pose.bones
        w = self.arm.matrix_world
        if ref == "hands":
            return (self.point("wrist.L") + self.point("wrist.R")) / 2
        if ref.startswith("prop:"):
            return self.objs[ref[5:]].matrix_world.translation.copy()
        joint, _, side = ref.partition(".")
        bone, end = {"wrist": ("forearm", "tail"), "elbow": ("upperarm", "tail"), "knee": ("thigh", "tail"),
                     "ankle": ("shin", "tail"), "shoulder": ("upperarm", "head"), "hip": ("pelvis", "head"),
                     "chest": ("chest", "tail"), "toe": ("foot", "tail")}[joint]
        b = pb[f"{bone}.{side}" if side else bone]
        return w @ (b.tail if end == "tail" else b.head)

    def update(self, frame):
        """Re-aim every line at its two points and key it (call after the pose of the frame is set)."""
        for o, a, b in self.lines:
            pa, pb_ = self.point(a), self.point(b)
            d = pb_ - pa
            o.location = pa
            o.rotation_quaternion = d.to_track_quat("Z", "Y") if d.length > 1e-6 else o.rotation_quaternion
            o.scale = (1, 1, max(d.length, 1e-3))
            o.keyframe_insert("location", frame=frame)
            o.keyframe_insert("rotation_quaternion", frame=frame)
            o.keyframe_insert("scale", frame=frame)
        for o in self.world_keyed:
            o.keyframe_insert("location", frame=frame)
        for name in self.moving:
            self.objs[name].keyframe_insert("location", frame=frame)
