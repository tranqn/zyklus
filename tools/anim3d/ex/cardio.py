"""3D exercises: Cardio activities (one looping clip per CARDIO id of src/domain/activities.ts, named cardio_<id>).

Most clips are periodic motions sampled on the spot: `cyc` turns a function phase -> pose into phases of two
frames each, so every frame of the loop is an exact sample (no easing between the keys).
"""
import math
import os

from .common import ANKLE, feet, hands  # noqa: F401

FR = 2  # frames per sampled phase (blend() is exactly linear for two frames)
FAST = bool(os.environ.get("CARDIO_FAST"))  # authoring aid: half the samples (coarser loop) for quick stills


def N(n):
    return max(6, n // 2) if FAST else n


def cyc(fn, n, fr=FR):
    """Loop of n samples fn(i / n), each fr frames long (the clip lasts n * fr / 30 s)."""
    n = N(n)
    return [{"pose": fn(i / n), "hold": 0, "move": fr / 30} for i in range(n)]


def R(v, k=4):
    return tuple(round(c, k) for c in v)


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


# ---- small forward kinematics of the torso (mirrors rig.py / build.py) ----
def _mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(3)) for j in range(3)] for i in range(3)]


def _vec(m, v):
    return [sum(m[i][k] * v[k] for k in range(3)) for i in range(3)]


def _add(*vs):
    return [sum(c) for c in zip(*vs)]


def _eul(rx, ry, rz):
    x, y, z = (math.radians(a) for a in (rx, ry, rz))
    ex = [[1, 0, 0], [0, math.cos(x), -math.sin(x)], [0, math.sin(x), math.cos(x)]]
    ey = [[math.cos(y), 0, math.sin(y)], [0, 1, 0], [-math.sin(y), 0, math.cos(y)]]
    ez = [[math.cos(z), -math.sin(z), 0], [math.sin(z), math.cos(z), 0], [0, 0, 1]]
    return _mul(ez, _mul(ey, ex))


_B = [[1, 0, 0], [0, 0, -1], [0, 1, 0]]
_BT = [[1, 0, 0], [0, 0, 1], [0, -1, 0]]


def _loc(a):
    return _mul(_B, _mul(_eul(*a), _BT))


class Torso:
    """Joint positions for one pose (pelvis bone head `at`, world euler `rot`, local bends of spine/chest/neck/head)."""

    def __init__(self, at=(0, 0, 0.95), rot=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), neck=(0, 0, 0), head=(0, 0, 0)):
        self.at = list(at)
        self.Rp = _eul(*rot)
        self.Rs = _mul(self.Rp, _loc(spine))
        self.Rc = _mul(self.Rs, _loc(chest))
        self.Rn = _mul(self.Rc, _loc(neck))
        self.Rh = _mul(self.Rn, _loc(head))
        self.spine_h = _add(self.at, _vec(self.Rp, (0, 0, 0.11)))
        self.chest_h = _add(self.spine_h, _vec(self.Rs, (0, 0, 0.18)))
        self.neck_h = _add(self.chest_h, _vec(self.Rc, (0, 0, 0.19)))
        self.head_h = _add(self.neck_h, _vec(self.Rn, (0, 0, 0.10)))

    def shoulder(self, side):  # +1 = left
        return _add(self.chest_h, _vec(self.Rc, (0.19 * side, 0.01, 0.17)))

    def hip(self, side):
        return _add(self.at, _vec(self.Rp, (0.095 * side, 0, -0.03)))


def sh_of(at, rot=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), side=1):
    return Torso(at, rot, spine, chest).shoulder(side)


def reach_pt(sh, dx, fwd, dz):
    """Wrist relative to a shoulder: dx outward-ish (world +x), fwd metres to the front (-y), dz up."""
    return (round(sh[0] + dx, 4), round(sh[1] - fwd, 4), round(sh[2] + dz, 4))


def straight_drop(dx, fwd, arm=0.52):
    """dz (negative) of a wrist that is `arm` from the shoulder with lateral dx and forward fwd offsets."""
    return -math.sqrt(max(arm * arm - dx * dx - fwd * fwd, 0.0))


def hipz(ankles, L=0.815, x_hip=0.095):
    """Hip height that leaves the leg of the most loaded foot at length L (ankles = list of (x, y, z) on the ground)."""
    best = 9.0
    for ax, ay, az in ankles:
        dx = abs(ax) - x_hip
        best = min(best, az + math.sqrt(max(L * L - dx * dx - ay * ay, 0.01)))
    return best


def foot_toe(x, yf, pitch, yaw=0, z0=0.0):
    """Foot on the floor: heel lifted by pitch >= 0 turns about the toe tip, pitch < 0 about the heel.
    yf = ankle y of the flat foot, z0 = height of the surface."""
    if pitch >= 0:
        a = math.radians(18 + pitch)
        return {"at": (x, round(yf - 0.171 + 0.18 * math.cos(a), 4), round(z0 + 0.03 + 0.18 * math.sin(a), 4)), "pitch": pitch, "yaw": yaw}
    return {"at": (x, round(yf, 4), round(z0 + 0.085, 4)), "pitch": pitch, "yaw": yaw}


def foot_air(x, y, z, pitch=0, yaw=0):
    return {"at": (round(x, 4), round(y, 4), round(z, 4)), "pitch": pitch, "yaw": yaw}


# ======================================================================== gait (walking, hiking, running)
def _stance_state(sig, S, toe, heel, flat_end):
    """Along the stance (sig 0..1): flat ankle y (from -S to +S) and the foot pitch (heel strike, flat, heel off)."""
    y = lerp(-S, S, sig)
    if sig < 0.12:
        p = heel * (1 - sig / 0.12)
    elif sig < flat_end:
        p = 0.0
    else:
        p = toe * ((sig - flat_end) / (1 - flat_end)) ** 1.4
    return y, p


def _gait_foot(phi, x, g):
    """One foot at gait phase phi (0 = heel strike). Returns (foot dict, on_ground, sigma)."""
    S, duty = g["S"], g["duty"]
    if phi < duty:
        sig = phi / duty
        y, p = _stance_state(sig, S, g["toe"], g["heel"], g["flat_end"])
        return foot_toe(x, y, p), True, sig
    u = (phi - duty) / (1 - duty)
    f0 = foot_toe(x, *_stance_state(1.0, S, g["toe"], g["heel"], g["flat_end"]))
    y0, z0, p0 = f0["at"][1], f0["at"][2], g["toe"]
    y1, z1, p1 = -S, 0.085, g["heel"]
    s = smooth(u ** g.get("skew", 1.0))
    y = lerp(y0, y1, s)
    z = lerp(z0, z1, smooth(u)) + g["lift"] * math.sin(math.pi * u ** g.get("lift_skew", 1.0)) ** 1.2
    p = lerp(p0, p1, smooth(u)) + g.get("swing_pitch", 0) * math.sin(math.pi * u)
    return foot_air(x, y, z, p), False, None


def gait_poses(n, g):
    """n pose samples of one gait cycle on the spot (left foot at phase i/n, right foot half a cycle later)."""
    xw = g.get("xw", 0.10)
    L, comp = g["L"], g.get("comp", 0.0)
    rows = []
    for i in range(n):
        ph = i / n
        fl, gl, sl = _gait_foot(ph, xw, g)
        fr, gr, sr = _gait_foot((ph + 0.5) % 1, -xw, g)
        zs = []
        for f, on, sg in ((fl, gl, sl), (fr, gr, sr)):
            if on:
                Le = L - comp * math.sin(math.pi * sg)
                zs.append(hipz([f["at"]], Le, 0.095))
        rows.append((ph, fl, fr, min(zs) if zs else None))
    # flight (no foot on the ground): interpolate hip height between the supported samples, plus a ballistic bump
    zv = [r[3] for r in rows]
    idx = [i for i, z in enumerate(zv) if z is None]
    if idx:
        sup = [i for i, z in enumerate(zv) if z is not None]
        for i in idx:
            prev = max((j for j in sup if j < i), default=max(sup) - n)
            nxt = min((j for j in sup if j > i), default=min(sup) + n)
            t = (i - prev) / (nxt - prev)
            zv[i] = lerp(zv[prev % n], zv[nxt % n], t) + g.get("flight_bump", 0.05) * math.sin(math.pi * t)
    # light circular smoothing of the hip height
    zs = [(zv[i - 1] + 2 * zv[i] + zv[(i + 1) % n]) / 4 for i in range(n)]
    poses = []
    for (ph, fl, fr, _), z in zip(rows, zs):
        yl, yr = fl["at"][1], fr["at"][1]
        yaw = g.get("yaw", 6) * (yl - yr) / (2 * g["S"])
        counter = -g.get("chest_twist", 8) * (yl - yr) / (2 * g["S"])
        rot = (g["lean"], 0, yaw)
        spine = (g.get("spine", 0), counter * 0.5, 0)
        chest = (0, counter * 0.5, 0)
        sway = g.get("sway", 0.0) * math.sin(2 * math.pi * ph)  # weight shift to the side
        at = (round(sway, 4), 0.0, round(z + 0.03, 4))
        pose = {"pelvis": {"at": at, "rot": rot}, "spine": spine, "chest": chest, "head": (-g["lean"] * 0.6, 0, 0),
                "feet": {"L": fl, "R": fr}}
        # arms swing opposite to the legs
        hl, hr = {}, {}
        for side, key, f in ((1, "L", fl), (-1, "R", fr)):
            a = g["arm"]
            ph_arm = ph if side == 1 else (ph + 0.5) % 1
            c = -math.cos(2 * math.pi * ph_arm)        # +1 = arm forward (left foot back)
            s_ = math.sin(2 * math.pi * ph_arm)
            sh = sh_of(at, rot, spine, chest, side)
            if g.get("bent"):
                fwd = a["f0"] + a["fa"] * c
                dz = -(a["d0"] - a["da"] * c + a.get("dl", 0.0) * s_)
                dx = a.get("dx", 0.04)
            else:
                fwd = a["fa"] * c
                dx = a.get("dx", 0.05)
                dz = straight_drop(dx, fwd, a.get("len", 0.52))
            (hl if side == 1 else hr).update({"v": reach_pt(sh, side * dx, fwd, dz)})
        pose["hands"] = {"L": hl["v"], "R": hr["v"]}
        poses.append(pose)
    return poses


def _gait_clip(n, g):
    poses = gait_poses(N(n), g)
    return [{"pose": p, "hold": 0, "move": FR / 30} for p in poses]


WALK = dict(S=0.27, duty=0.62, toe=30, heel=-12, flat_end=0.55, lift=0.11, L=0.825, lean=2, yaw=6, chest_twist=8,
            arm=dict(fa=0.26, dx=0.05), sway=0.012, skew=1.0)
HIKE = dict(S=0.27, duty=0.64, toe=32, heel=-14, flat_end=0.5, lift=0.13, L=0.80, lean=9, yaw=5, chest_twist=5, spine=3,
            arm=dict(fa=0.24, dx=0.05), sway=0.015)
RUN = dict(S=0.30, duty=0.36, toe=38, heel=-6, flat_end=0.35, lift=0.26, L=0.80, comp=0.07, lean=8, yaw=8, chest_twist=12,
           bent=True, arm=dict(f0=0.05, fa=0.24, d0=0.25, da=0.13, dl=0.03, dx=0.04), skew=0.9, lift_skew=0.65, swing_pitch=18,
           flight_bump=0.05)



def ring(cx, cy, cz, r, n=16, radius=0.012):
    """A circle in the y-z plane at x = cx, built from n lever segments (wheels, flywheels)."""
    pts = [(cx, cy + r * math.sin(2 * math.pi * k / n), cz + r * math.cos(2 * math.pi * k / n)) for k in range(n)]
    return [{"type": "lever", "a": R(pts[k]), "b": R(pts[(k + 1) % n]), "radius": radius} for k in range(n)]


def tube(a, b, radius=0.016):
    return {"type": "lever", "a": a if isinstance(a, str) else R(a), "b": b if isinstance(b, str) else R(b), "radius": radius}


EXERCISES = {}

EXERCISES["cardio_gehen"] = {
    "label": "Gehen",
    "muscles": ["quads", "hamstrings", "calves", "glutes"],
    "camera": {"az": 80, "el": 8},
    "props": [],
    "hints": {"knee": (0.1, -1, 0), "elbow": (0.3, 1, -0.3)},
    "phases": _gait_clip(16, WALK),
}

EXERCISES["cardio_wandern"] = {
    "label": "Wandern",
    "muscles": ["quads", "glutes", "calves", "hamstrings"],
    "camera": {"az": 80, "el": 8},
    "props": [
        {"type": "pad", "bone": "chest", "at": (0, 0.2, 1.3), "dims": (0.3, 0.16, 0.46), "mat": "gear"},
        {"type": "pad", "bone": "chest", "at": (0, 0.21, 1.1), "dims": (0.24, 0.14, 0.2), "mat": "plate"},
    ],
    "hints": {"knee": (0.1, -1, 0), "elbow": (0.3, 1, -0.3)},
    "phases": _gait_clip(18, HIKE),
}

EXERCISES["cardio_laufen"] = {
    "label": "Laufen",
    "muscles": ["quads", "hamstrings", "calves", "glutes"],
    "camera": {"az": 80, "el": 8},
    "props": [],
    "hints": {"knee": (0.1, -1, 0), "elbow": (0.35, 1, -0.2)},
    "phases": _gait_clip(12, RUN),
}


# ======================================================================== pedalling (road bike, ergometer)
def _pedal_yz(a_deg, bb, r):
    a = math.radians(a_deg)
    return bb[0] - r * math.sin(a), bb[1] + r * math.cos(a)   # (y, z): 0 = top, 90 = front, 180 = bottom


def _bike_pose(ph, bb, r, hip_y, lean, bar, spine=0, chest=0, neck=-25):
    """Seated pedalling: left pedal at crank angle 360 * ph, right pedal opposite; hands on the bar."""
    a = 360 * ph
    fl, pl = {}, {}
    ank, ped = {}, {}
    for s, x, aa in (("L", 0.10, a), ("R", -0.10, a + 180)):
        py, pz = _pedal_yz(aa, bb, r)
        ped[s] = (x, round(py, 4), round(pz, 4))
        ank[s] = (x, round(py + 0.12, 4), round(pz + 0.095, 4))
    low = min(v[2] for v in ank.values())
    hip_z = (bb[1] - r + 0.095) + math.sqrt(0.81 ** 2 - (hip_y - (bb[0] + 0.12)) ** 2)
    at = (0, hip_y, round(hip_z + 0.03, 4))
    pose = {"pelvis": {"at": at, "rot": (lean, 0, 0)}, "spine": (spine, 0, 0), "chest": (chest, 0, 0), "neck": (neck, 0, 0),
            "feet": {s: {"at": ank[s], "pitch": 8 - 10 * math.cos(math.radians(a + (0 if s == "L" else 180)))} for s in "LR"},
            "hands": {"L": (0.2, bar[0], bar[1]), "R": (-0.2, bar[0], bar[1])},
            "move": {"pedL": ped["L"], "pedR": ped["R"]}}
    return pose


def _wheel_moves(ph, turns, hubs):
    mv = {}
    for name, (hy, hz, r) in hubs.items():
        th = math.radians(360 * turns * ph)
        mv[name] = (0, round(hy - r * math.sin(th), 4), round(hz + r * math.cos(th), 4))
    return mv


BB = (0.0, 0.29)   # (y, z) of the bottom bracket
CRANK = 0.17


def _bike_props(extra):
    props = [
        {"type": "box", "name": "pedL", "center": (0.10, 0, 0.46), "dims": (0.1, 0.1, 0.02), "mat": "gear"},
        {"type": "box", "name": "pedR", "center": (-0.10, 0, 0.12), "dims": (0.1, 0.1, 0.02), "mat": "gear"},
        tube((0.10, BB[0], BB[1]), "prop:pedL", 0.014),
        tube((-0.10, BB[0], BB[1]), "prop:pedR", 0.014),
        tube((-0.10, BB[0], BB[1]), (0.10, BB[0], BB[1]), 0.02),
    ]
    return props + extra


def _road_bike():
    rear, front, wr = (0.43, 0.34), (-0.60, 0.34), 0.34
    parts = ring(0, rear[0], rear[1], wr, 20, 0.014) + ring(0, front[0], front[1], wr, 20, 0.014)
    parts += [
        {"type": "ball", "name": "valveR", "radius": 0.016, "at": (0, rear[0], rear[1] + wr), "mat": "muscle"},
        {"type": "ball", "name": "valveF", "radius": 0.016, "at": (0, front[0], front[1] + wr), "mat": "muscle"},
        tube((0, rear[0], rear[1]), "prop:valveR", 0.006), tube((0, front[0], front[1]), "prop:valveF", 0.006),
        tube((0, 0.0, 0.29), (0, 0.43, 0.34)), tube((0, 0.07, 0.86), (0, 0.43, 0.34)), tube((0, 0.0, 0.29), (0, 0.07, 0.88), 0.018),
        tube((0, 0.07, 0.84), (0, -0.46, 0.86)), tube((0, 0.0, 0.29), (0, -0.46, 0.82), 0.02),
        tube((0, -0.47, 0.90), (0, -0.60, 0.34)), tube((0, -0.47, 0.9), (0, -0.53, 0.97)),
        tube((0, 0.07, 0.84), (0, 0.10, 0.92), 0.014),
        {"type": "box", "center": (0, 0.12, 0.935), "dims": (0.1, 0.26, 0.04), "mat": "gear"},
        {"type": "box", "center": (0, -0.54, 0.97), "dims": (0.42, 0.03, 0.03), "mat": "gear"},
    ]
    return parts, {"valveR": (rear[0], rear[1], wr), "valveF": (front[0], front[1], wr)}


def _bike_clip(n, build, **kw):
    n = N(n)
    out = []
    for i in range(n):
        ph = i / n
        p = _bike_pose(ph, BB, CRANK, **kw)
        p["move"].update(_wheel_moves(ph, 1, build))
        out.append({"pose": p, "hold": 0, "move": FR / 30})
    return out


_road_parts, _road_hubs = _road_bike()
EXERCISES["cardio_radfahren"] = {
    "label": "Radfahren",
    "muscles": ["quads", "glutes", "hamstrings", "calves"],
    "camera": {"az": 90, "el": 6},
    "props": _bike_props(_road_parts),
    "hints": {"knee": (0.05, -1, 0), "elbow": (0.3, 0.8, 0.2)},
    "phases": _bike_clip(16, _road_hubs, hip_y=0.13, lean=48, bar=(-0.52, 0.95), spine=8, chest=6, neck=-30),
}

# spin bike: upright frame, flywheel in front
_erg_props = _bike_props([
    {"type": "box", "center": (0, 0.55, 0.03), "dims": (0.55, 0.07, 0.06), "mat": "gear"},
    {"type": "box", "center": (0, -0.55, 0.03), "dims": (0.55, 0.07, 0.06), "mat": "gear"},
    tube((0, 0.50, 0.05), (0, 0.17, 0.90), 0.025), tube((0, 0.0, 0.29), (0, 0.50, 0.05), 0.02),
    tube((0, -0.50, 0.05), (0, -0.42, 1.05), 0.03), tube((0, 0.0, 0.29), (0, -0.50, 0.05), 0.02),
    tube((0, 0.0, 0.29), (0, 0.17, 0.90), 0.02),
    {"type": "box", "center": (0, 0.17, 0.935), "dims": (0.1, 0.26, 0.04), "mat": "gear"},
    {"type": "box", "center": (0, -0.47, 1.03), "dims": (0.42, 0.03, 0.03), "mat": "gear"},
    {"type": "box", "center": (0, -0.38, 1.12), "dims": (0.2, 0.05, 0.12), "mat": "plate"},
] + ring(0, -0.30, 0.34, 0.20, 20, 0.02) + [tube((0, -0.30, 0.34), "prop:valveE", 0.01),
     {"type": "ball", "name": "valveE", "radius": 0.02, "at": (0, -0.30, 0.54), "mat": "muscle"}])
_erg_hubs = {"valveE": (-0.30, 0.34, 0.20)}
EXERCISES["cardio_ergometer"] = {
    "label": "Fahrradergometer",
    "muscles": ["quads", "glutes", "hamstrings", "calves"],
    "camera": {"az": 90, "el": 6},
    "props": _erg_props,
    "hints": {"knee": (0.05, -1, 0), "elbow": (0.3, 0.8, 0.2)},
    "phases": _bike_clip(16, _erg_hubs, hip_y=0.17, lean=30, bar=(-0.47, 1.03), spine=4, chest=3, neck=-20),
}


# ======================================================================== elliptical trainer
def _elliptical(ph):
    a = 360 * ph
    ank, ped = {}, {}
    for s, x, aa in (("L", 0.11, a), ("R", -0.11, a + 180)):
        r = math.radians(aa)
        ank[s] = (x, round(0.06 - 0.20 * math.sin(r), 4), round(0.31 + 0.06 * math.cos(r) + 0.02 * math.sin(r), 4))
    pz = 0.31 + 0.81
    at = (0, 0.06, round(pz, 4))
    th = {"L": 45 + 20 * math.sin(math.radians(a)), "R": 45 - 20 * math.sin(math.radians(a))}
    hnd = {}
    for s, x in (("L", 0.22), ("R", -0.22)):
        t = math.radians(th[s])
        hnd[s] = (x, round(-0.50 + 0.32 * math.sin(t), 4), round(1.62 - 0.32 * math.cos(t), 4))
    return {"pelvis": {"at": at, "rot": (3, 0, 0)}, "head": (-3, 0, 0),
            "feet": {s: {"at": ank[s], "pitch": 5 + 12 * math.cos(math.radians(a + (0 if s == "L" else 180)))} for s in "LR"},
            "hands": hnd}


EXERCISES["cardio_crosstrainer"] = {
    "label": "Crosstrainer",
    "muscles": ["quads", "glutes", "hamstrings", "delts"],
    "camera": {"az": 85, "el": 6},
    "props": [
        {"type": "pad", "bone": "foot.L", "at": (0.11, -0.05, -0.005), "dims": (0.12, 0.30, 0.03), "mat": "gear"},
        {"type": "pad", "bone": "foot.R", "at": (-0.11, -0.05, -0.005), "dims": (0.12, 0.30, 0.03), "mat": "gear"},
        {"type": "box", "center": (0, 0.05, 0.04), "dims": (0.5, 1.45, 0.08), "mat": "bench"},
        {"type": "box", "center": (0, 0.55, 0.2), "dims": (0.4, 0.4, 0.22), "mat": "gear"},
        {"type": "box", "center": (0, -0.55, 0.9), "dims": (0.14, 0.1, 1.8), "mat": "gear"},
        {"type": "box", "center": (0, -0.5, 1.78), "dims": (0.3, 0.1, 0.14), "mat": "plate"},
        tube((0.22, -0.50, 1.62), "wrist.L", 0.03),
        tube((-0.22, -0.50, 1.62), "wrist.R", 0.03),
        tube((0.11, -0.66, 0.35), (0.11, 0.55, 0.24), 0.02),
        tube((-0.11, -0.66, 0.35), (-0.11, 0.55, 0.24), 0.02),
    ],
    "hints": {"knee": (0.05, -1, 0), "elbow": (0.3, 0.8, -0.3)},
    "phases": cyc(_elliptical, 16),
}


# ======================================================================== rowing machine
def _row(ph):
    def ramp(a, b):
        return smooth((ph - a) / (b - a))
    # drive 0..0.36: legs, then back, then arms; recovery: arms, back, legs
    if ph < 0.36:
        leg = ramp(0.0, 0.26)
        back = ramp(0.12, 0.36)
        arm = ramp(0.26, 0.36)
    else:
        arm = 1 - ramp(0.38, 0.48)
        back = 1 - ramp(0.46, 0.66)
        leg = 1 - ramp(0.62, 0.98)
    ys = lerp(-0.20, 0.16, leg)
    lean = lerp(30, -20, back)
    pel = (0, round(ys, 4), 0.56)
    t = Torso(pel, (lean, 0, 0), (lerp(8, 4, back), 0, 0), (0, 0, 0))
    shl, shr = t.shoulder(1), t.shoulder(-1)
    mid = [(shl[i] + shr[i]) / 2 for i in range(3)]
    ext = (mid[0], mid[1] - 0.50, mid[2] - 0.08)
    fin = (mid[0], mid[1] - 0.13, mid[2] - 0.26)
    grip = tuple(round(lerp(ext[i], fin[i], arm), 4) for i in range(3))
    ankle = (0.12, -0.62, 0.36)
    return {"pelvis": {"at": pel, "rot": (lean, 0, 0)}, "spine": (lerp(8, 4, back), 0, 0), "neck": (-lerp(25, 5, back), 0, 0),
            "feet": {"L": {"at": ankle, "pitch": -45, "yaw": 4}, "R": {"at": (-ankle[0], ankle[1], ankle[2]), "pitch": -45, "yaw": 4}},
            "move": {"seat": (0, round(ys, 4), 0.40), "grip": grip},
            "hints": {"knee": (0.25, -1, 0.2), "elbow": (0.4, 1, -0.1 + 0.4 * arm)}}


EXERCISES["cardio_rudern"] = {
    "label": "Rudergerät",
    "muscles": ["lats", "quads", "glutes", "hamstrings"],
    "camera": {"az": 75, "el": 8},
    "props": [
        {"type": "box", "center": (0, 0.05, 0.32), "dims": (0.09, 1.7, 0.06), "mat": "gear"},
        {"type": "box", "center": (0, 0.8, 0.15), "dims": (0.5, 0.1, 0.3), "mat": "gear"},
        {"type": "box", "center": (0, -0.55, 0.15), "dims": (0.5, 0.1, 0.3), "mat": "gear"},
        {"type": "box", "center": (0, -0.98, 0.3), "dims": (0.36, 0.34, 0.36), "mat": "plate"},
        {"type": "box", "name": "seat", "center": (0, -0.2, 0.40), "dims": (0.3, 0.3, 0.06), "mat": "bench"},
        {"type": "box", "center": (0.12, -0.67, 0.36), "dims": (0.12, 0.03, 0.28), "mat": "bench", "rot": (-40, 0, 0)},
        {"type": "box", "center": (-0.12, -0.67, 0.36), "dims": (0.12, 0.03, 0.28), "mat": "bench", "rot": (-40, 0, 0)},
        {"type": "box", "name": "grip", "center": (0, -0.6, 0.7), "dims": (0.48, 0.03, 0.03), "mat": "gear"},
        {"type": "cable", "a": (0, -0.98, 0.34), "b": "prop:grip"},
    ],
    "grip": {"prop": "grip", "dx": 0.2},
    "phases": cyc(_row, 30),
}


# ======================================================================== stair climber
def _stepper(ph):
    a = math.radians(360 * ph)
    zs = {"L": 0.25 + 0.10 * math.cos(a), "R": 0.25 - 0.10 * math.cos(a)}
    ank = {s: ((0.13 if s == "L" else -0.13), -0.04, round(zs[s] + 0.025 + 0.085, 4)) for s in "LR"}
    low = min(zs.values())
    sway = 0.03 * math.cos(a)
    at = (round(sway, 4), 0.0, round(low + 0.11 + 0.80 + 0.01, 4))
    return {"pelvis": {"at": at, "rot": (8, 0, 0)}, "spine": (0, 0, 0), "head": (-6, 0, 0),
            "feet": {s: {"at": ank[s], "pitch": 4} for s in "LR"},
            "hands": {"L": (0.27, -0.30, 1.2), "R": (-0.27, -0.30, 1.2)},
            "move": {"stepL": (0.13, -0.04, round(zs["L"], 4)), "stepR": (-0.13, -0.04, round(zs["R"], 4))}}


EXERCISES["cardio_stepper"] = {
    "label": "Stepper",
    "muscles": ["quads", "glutes", "calves", "hamstrings"],
    "camera": {"az": 70, "el": 8},
    "props": [
        {"type": "box", "name": "stepL", "center": (0.13, -0.04, 0.35), "dims": (0.17, 0.3, 0.05), "mat": "bench"},
        {"type": "box", "name": "stepR", "center": (-0.13, -0.04, 0.15), "dims": (0.17, 0.3, 0.05), "mat": "bench"},
        {"type": "box", "center": (0, 0.2, 0.06), "dims": (0.55, 0.9, 0.12), "mat": "gear"},
        {"type": "box", "center": (0, -0.5, 0.6), "dims": (0.3, 0.1, 1.2), "mat": "gear"},
        {"type": "box", "center": (0, -0.5, 1.28), "dims": (0.4, 0.1, 0.2), "mat": "plate"},
        tube((0.27, -0.45, 1.2), (0.27, -0.2, 1.2), 0.02), tube((-0.27, -0.45, 1.2), (-0.27, -0.2, 1.2), 0.02),
        tube((0.27, -0.45, 1.2), (0.0, -0.5, 1.2), 0.02), tube((-0.27, -0.45, 1.2), (0.0, -0.5, 1.2), 0.02),
    ],
    "hints": {"knee": (0.1, -1, 0), "elbow": (0.35, 0.9, -0.3)},
    "phases": cyc(_stepper, 16),
}


def crom(pts, u):
    """Periodic Catmull-Rom curve through pts (tuples of equal length), u in [0, 1)."""
    n = len(pts)
    x = (u % 1.0) * n
    i = int(x)
    t = x - i
    p0, p1, p2, p3 = pts[(i - 1) % n], pts[i % n], pts[(i + 1) % n], pts[(i + 2) % n]
    out = []
    for a, b, c, d in zip(p0, p1, p2, p3):
        out.append(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    return out


def keyed(pts, x):
    """Piecewise Catmull-Rom (non periodic) through [(x_i, value_i...)] key rows; returns the value list at x."""
    if x <= pts[0][0]:
        return list(pts[0][1:])
    if x >= pts[-1][0]:
        return list(pts[-1][1:])
    for i in range(len(pts) - 1):
        if pts[i][0] <= x <= pts[i + 1][0]:
            t = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0])
            p0 = pts[max(i - 1, 0)][1:]
            p1, p2 = pts[i][1:], pts[i + 1][1:]
            p3 = pts[min(i + 2, len(pts) - 1)][1:]
            return [0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3)
                    for a, b, c, d in zip(p0, p1, p2, p3)]


# ======================================================================== swimming (front crawl)
_ARM_PATH = [(0.50, 0.00, 0.06), (0.46, -0.20, 0.10), (0.25, -0.30, 0.12), (0.0, -0.22, 0.10), (-0.30, -0.10, 0.08),
             (-0.30, 0.10, 0.10), (-0.05, 0.30, 0.26), (0.30, 0.28, 0.20)]
_ARM_T = [0.0, 0.10, 0.25, 0.40, 0.52, 0.60, 0.72, 0.86]


def _arm_point(u):
    u %= 1.0
    pts = list(zip(_ARM_T, *zip(*_ARM_PATH)))
    # wrap: append the first key one cycle later
    pts = [(t, a, b, c) for t, (a, b, c) in zip(_ARM_T, _ARM_PATH)] + [(1.0, *_ARM_PATH[0])]
    return keyed(pts, u)


def _crawl(ph):
    zw = 0.80
    roll = -22 * math.sin(2 * math.pi * (ph - 0.5))
    rot = (90, roll, 0)
    at = (0, 0.1, zw)
    t = Torso(at, rot, (0, 0, 0), (0, 0, 0), (-20, 0, 0), (-8, 0, 0))
    hnd = {}
    for side, key, off in ((1, "L", 0.0), (-1, "R", 0.5)):
        fwd, dz, dxo = _arm_point(ph + off)
        sh = t.shoulder(side)
        hnd[key] = (round(sh[0] + side * dxo, 4), round(sh[1] - fwd, 4), round(sh[2] + dz, 4))
    fe = {}
    for side, key, sgn in ((1, "L", 1), (-1, "R", -1)):
        hp = t.hip(side)
        dz = -0.03 + 0.09 * sgn * math.sin(2 * math.pi * 3 * ph)
        dxk = side * 0.01
        L = 0.80
        dy = math.sqrt(L * L - dz * dz)
        fe[key] = {"at": (round(hp[0] + dxk, 4), round(hp[1] + dy, 4), round(hp[2] + dz, 4)), "pitch": 40, "follow_body": False}
    return {"pelvis": {"at": at, "rot": rot}, "neck": (-20, 0, 0), "head": (-8, 0, 0), "hands": hnd, "feet": fe}


EXERCISES["cardio_schwimmen"] = {
    "label": "Schwimmen",
    "muscles": ["lats", "delts", "abs", "glutes"],
    "camera": {"az": 55, "el": 20},
    "props": [
        {"type": "box", "name": "post_water", "center": (0, 0.0, 0.775), "dims": (1.4, 2.8, 0.03), "mat": "water"},
        {"type": "box", "name": "post_water2", "center": (0, 0.0, 0.58), "dims": (1.4, 2.8, 0.36), "mat": "water", "rot": (0, 0, 0)},
    ],
    "hints": {"knee": (0.1, -1, 0), "elbow": (0.3, 1, 0.1)},
    "phases": cyc(_crawl, 30),
}


# ======================================================================== jump rope
ROPE_N = 8  # band segments of the rope (ROPE_N - 1 invisible helper balls)


def _rope(ph):
    j = (2 * ph) % 1.0
    if j < 0.6:
        hh = 0.10 * math.sin(math.pi * j / 0.6)
        dip = 0.0
    else:
        hh = 0.0
        dip = 0.03 * math.sin(math.pi * (j - 0.6) / 0.4)
    pz = 0.93 - dip + hh
    th = math.radians(360 * 2 * ph)
    wy, wz = -0.17 + 0.05 * math.cos(th), pz + 0.06 + 0.05 * math.sin(th)
    # the rope is a chain of helper balls on an arc from hand to hand; it passes under the feet while they are in the air
    beta = math.radians(360 * (2 * ph - 0.3))
    hy, hz = -0.17, pz + 0.06
    Rr = hz - 0.03
    move = {}
    for k in range(1, ROPE_N):
        t = k / ROPE_N
        r = Rr * math.sin(math.pi * t) ** 0.25
        move[f"rope{k}"] = (round(0.30 * (1 - 2 * t), 4), round(hy - r * math.sin(beta), 4), round(hz - r * math.cos(beta), 4))
    zf = 0.085 + 0.9 * hh
    return {"pelvis": {"at": (0, 0, round(pz, 4)), "rot": (3, 0, 0)}, "head": (-3, 0, 0),
            "feet": {"L": {"at": (0.09, 0.0, round(zf, 4)), "pitch": 18 * math.sin(math.pi * min(j / 0.6, 1))},
                     "R": {"at": (-0.09, 0.0, round(zf, 4)), "pitch": 18 * math.sin(math.pi * min(j / 0.6, 1))}},
            "hands": {"L": (0.30, round(wy, 4), round(wz, 4)), "R": (-0.30, round(wy, 4), round(wz, 4))},
            "move": move}


def _rope_props():
    out = [{"type": "ball", "name": f"rope{k}", "radius": 0.001, "at": (0, 0.5, 0.5), "mat": "muscle"} for k in range(1, ROPE_N)]
    names = ["wrist.L"] + [f"prop:rope{k}" for k in range(1, ROPE_N)] + ["wrist.R"]
    out += [{"type": "band", "a": names[k], "b": names[k + 1], "radius": 0.011} for k in range(ROPE_N)]
    return out


EXERCISES["cardio_seilspringen"] = {
    "label": "Seilspringen",
    "muscles": ["calves", "quads", "delts", "forearms"],
    "camera": {"az": 70, "el": 6},
    "props": _rope_props(),
    "hints": {"knee": (0.1, -1, 0), "elbow": (0.5, 0.6, -0.4)},
    "phases": cyc(_rope, 24),
}


# ======================================================================== HIIT: jumping jacks
def _jack(ph):
    k = 0.5 - 0.5 * math.cos(2 * math.pi * ph)
    hh = 0.05 * abs(math.sin(2 * math.pi * ph)) ** 0.8
    fx = lerp(0.11, 0.34, k)
    ank = [(fx, 0.0, 0.085 + hh), (-fx, 0.0, 0.085 + hh)]
    pz = hipz(ank, 0.80, 0.095) + 0.03 - 0.02 * (1 - abs(math.sin(2 * math.pi * ph)))
    at = (0, 0.0, round(pz, 4))
    psi = math.radians(lerp(14, 166, smooth(k)))
    hnd = {}
    for side, key in ((1, "L"), (-1, "R")):
        sh = sh_of(at, (0, 0, 0), side=side)
        hnd[key] = (round(sh[0] + side * 0.53 * math.sin(psi), 4), round(sh[1] - 0.02, 4), round(sh[2] - 0.53 * math.cos(psi), 4))
    yaw = lerp(2, 14, k)
    return {"pelvis": {"at": at}, "feet": {"L": {"at": R(ank[0]), "yaw": yaw}, "R": {"at": R(ank[1]), "yaw": yaw}}, "hands": hnd}


EXERCISES["cardio_hiit"] = {
    "label": "HIIT (Hampelmann)",
    "muscles": ["delts", "abductors", "quads", "calves"],
    "camera": {"az": 12, "el": 6},
    "props": [],
    "hints": {"knee": (0.35, -1, 0), "elbow": (0.2, 1, 0)},
    "phases": cyc(_jack, 16),
}


# ======================================================================== ball sports against a rebound wall
def _arc(p0, p1, s, h):
    """Point on a lobbed arc from p0 to p1 (s in 0..1), peak h above the straight line."""
    return tuple(lerp(p0[i], p1[i], s) for i in range(3)[:2]) + (lerp(p0[2], p1[2], s) + h * 4 * s * (1 - s),)


# football: instep pass against a wall, the ball rolls back
_FK = [(0.00, -0.12, 0.12, 0.085, -5), (0.08, -0.12, 0.40, 0.42, 30), (0.22, -0.12, -0.05, 0.22, 10), (0.30, -0.12, -0.30, 0.17, 5),
       (0.40, -0.12, -0.62, 0.40, 20), (0.55, -0.12, -0.46, 0.30, 15), (0.70, -0.12, -0.05, 0.14, 8), (0.85, -0.12, 0.10, 0.085, -5),
       (1.00, -0.12, 0.12, 0.085, -5)]


def _kick(ph):
    x, y, z, pitch = (lambda v: (v[0], v[1], v[2], v[3]))(keyed(_FK, ph))
    f = max(0.0, min(1.0, (0.3 - y) / 0.9))
    at = (0.04, -0.10, 0.885)
    lean = 8 + 6 * f
    # ball: struck at 0.30, hits the wall at 0.52, rolls back and arrives at 1.30
    if ph < 0.30:
        s = (ph + 1 - 0.52) / 0.78
        by = lerp(-1.24, -0.46, 1 - (1 - s) ** 2) if False else lerp(-1.24, -0.46, 1 - (1 - min(s, 1)) ** 1.6)
    elif ph < 0.52:
        by = lerp(-0.46, -1.24, (ph - 0.30) / 0.22)
    else:
        s = (ph - 0.52) / 0.78
        by = lerp(-1.24, -0.46, 1 - (1 - s) ** 1.6)
    hl = (round(0.38 + 0.08 * f, 4), round(-0.10 - 0.30 * f, 4), round(1.05 + 0.2 * f, 4))
    hr = (round(-0.40 - 0.1 * f, 4), round(0.10 - 0.1 * f, 4), round(1.15 + 0.05 * f, 4))
    return {"pelvis": {"at": at, "rot": (lean, 0, 6 * (1 - f))}, "head": (-lean * 0.7, 0, 0),
            "feet": {"L": {"at": (0.13, -0.25, 0.085), "yaw": 6}, "R": {"at": R((x, y, z)), "pitch": pitch}},
            "hands": {"L": hl, "R": hr}, "move": {"ball": (-0.12, round(by, 4), 0.11)}}


EXERCISES["cardio_fussball"] = {
    "label": "Fußball",
    "muscles": ["quads", "hamstrings", "glutes", "adductors"],
    "camera": {"az": -75, "el": 8},
    "props": [
        {"type": "ball", "name": "ball", "radius": 0.11, "at": (-0.12, -0.46, 0.11), "mat": "ball"},
        {"type": "box", "name": "post_wall", "center": (0, -1.45, 0.6), "dims": (2.4, 0.1, 1.2), "mat": "bench"},
    ],
    "hints": {"knee": (0.1, -1, 0), "elbow": (0.4, 1, -0.2)},
    "phases": cyc(_kick, 24),
}


# basketball: dribble with the right hand
def _dribble(ph):
    j = (2 * ph) % 1.0
    bz = 0.12 + 0.63 * 4 * j * (1 - j)
    if 0.35 <= j <= 0.70:
        hz = bz + 0.22
    elif j < 0.35:
        hz = 0.97 - 0.0
    else:
        hz = lerp(0.87, 0.97, smooth((j - 0.70) / 0.30))
    if j < 0.35:
        hz = lerp(0.97, bz + 0.22 if False else 0.97, 0)
    at = (0, -0.08, 0.82)
    sway = 0.02 * math.sin(2 * math.pi * 2 * ph)
    return {"pelvis": {"at": (0, -0.08, round(0.82 + 0.015 * math.cos(2 * math.pi * 2 * ph), 4)), "rot": (14, 0, -8)}, "head": (-12, 0, 0),
            "feet": {"L": {"at": (0.20, -0.27, 0.085), "yaw": 8}, "R": {"at": (-0.20, 0.10, 0.085), "yaw": 8}},
            "hands": {"L": (0.46, round(-0.38 + sway, 4), 1.18), "R": (-0.37, -0.34, round(hz, 4))},
            "move": {"ball": (-0.37, -0.34, round(bz, 4))}}


EXERCISES["cardio_basketball"] = {
    "label": "Basketball",
    "muscles": ["quads", "glutes", "forearms", "delts"],
    "camera": {"az": -55, "el": 8},
    "props": [{"type": "ball", "name": "ball", "radius": 0.12, "at": (-0.37, -0.34, 0.12), "mat": "wood"}],
    "hints": {"knee": (0.3, -1, 0), "elbow": (0.4, 1, -0.3)},
    "phases": cyc(_dribble, 16),
}


# ======================================================================== racket / paddle / throwing sports
def K(keys, ph):
    """Periodic keyed curve: keys = [(ph, v...)], the first row is repeated at ph = 1."""
    return keyed(list(keys) + [(1.0, *keys[0][1:])], ph % 1.0 if ph % 1.0 or ph == 0 else 1.0)


def arm_to(sh, w, maxr=0.53):
    d = [w[i] - sh[i] for i in range(3)]
    L = math.sqrt(sum(c * c for c in d))
    if L > maxr:
        d = [c * maxr / L for c in d]
    return R([sh[i] + d[i] for i in range(3)])


def racket_props(hand, shaft, head, theta, name, mat_head="wood", start=-0.04):
    """Racket/paddle as two held blocks along an axis tilted theta degrees from the hand's Y axis (about X).
    shaft = length, head = (width, length, thickness)."""
    c, s_ = math.cos(math.radians(theta)), math.sin(math.radians(theta))

    def at(d):
        return (0.0, round(d * c, 4), round(d * s_, 4))
    return [
        {"type": "held", "name": name + "_shaft", "hand": hand, "dims": (0.03, shaft, 0.03), "offset": at(start + shaft / 2), "rot": (theta, 0, 0), "mat": "gear"},
        {"type": "held", "name": name + "_head", "hand": hand, "dims": head, "offset": at(start + shaft + head[1] / 2 - 0.02), "rot": (theta, 0, 0), "mat": mat_head},
    ]


def rally_ball(ph, C, W, tc, tw, tb, h1, h2, ground=0.04, back=0.6):
    """Ball hit at tc from C to the wall point W (tw), falls to the floor (tb), then lobs back up to C (tc + 1)."""
    x = ph if ph >= tc else ph + 1
    B = (W[0], W[1] + back, ground)
    if tb is None:  # no floor bounce: the ball comes back on a high lob
        if x < tw:
            s = (x - tc) / (tw - tc)
            return (lerp(C[0], W[0], s), lerp(C[1], W[1], s), lerp(C[2], W[2], s) + h1 * 4 * s * (1 - s))
        s = (x - tw) / (tc + 1 - tw)
        return (lerp(W[0], C[0], s), lerp(W[1], C[1], s), lerp(W[2], C[2], s) + h2 * 4 * s * (1 - s))
    if x < tw:
        s = (x - tc) / (tw - tc)
        return (lerp(C[0], W[0], s), lerp(C[1], W[1], s), lerp(C[2], W[2], s) + h1 * 4 * s * (1 - s))
    if x < tb:
        s = (x - tw) / (tb - tw)
        return (lerp(W[0], B[0], s), lerp(W[1], B[1], s), W[2] - (W[2] - ground) * s * s)
    s = (x - tb) / (tc + 1 - tb)
    return (lerp(B[0], C[0], s), lerp(B[1], C[1], s), lerp(B[2], C[2], s) + h2 * 4 * s * (1 - s))


def _stance_pose(ph, cfg):
    """Pose of a one-handed swing: right wrist / left wrist keys, pelvis yaw / shift / lean keys, fixed feet."""
    rz, py, lean = K(cfg["rz"], ph)[0], K(cfg["py"], ph)[0], K(cfg["lean"], ph)[0]
    at = (round(K(cfg["px"], ph)[0], 4), round(py, 4), cfg["pz"])
    rot = (lean, 0, rz)
    sp = (0, cfg.get("twist", 0.0) * rz, 0)
    pose = {"pelvis": {"at": at, "rot": rot}, "spine": sp, "head": (-lean * 0.5, 0, 0), "feet": cfg["feet"]}
    shR = sh_of(at, rot, sp, side=-1)
    shL = sh_of(at, rot, sp, side=1)
    wr = arm_to(shR, K(cfg["wr"], ph), cfg.get("reach", 0.53))
    wl = arm_to(shL, K(cfg["wl"], ph), cfg.get("reach", 0.53))
    pose["hands"] = {"L": wl, "R": wr}
    pose["hints"] = {"elbow.R": K(cfg["eh"], ph), "elbow.L": (0.3, 0.8, -0.3)}
    return pose, wr


def _swing_clip(cfg, n):
    n = N(n)
    tc, tw, tb = cfg["t"]
    _, w_c = _stance_pose(tc, cfg)
    C = tuple(w_c[i] + cfg["cof"][i] for i in range(3))
    W = cfg["wall"]
    out = []
    for i in range(n):
        ph = i / n
        pose, _ = _stance_pose(ph, cfg)
        b = rally_ball(ph, C, W, tc, tw, tb, cfg["h1"], cfg["h2"], cfg["ball_r"] + 0.005, cfg.get("back", 0.6))
        pose["move"] = {"ball": R(b)}
        if cfg.get("cone"):
            pose["move"]["cone"] = R((b[0], b[1], b[2] + 0.05))
        out.append({"pose": pose, "hold": 0, "move": FR / 30})
    return out


def _wall(y=-1.5, w=2.0, h=1.7):
    return {"type": "box", "name": "post_wall", "center": (0, y, h / 2), "dims": (w, 0.1, h), "mat": "bench"}


# ---- tennis: forehand against a rebound wall
_TEN = {
    "t": (0.35, 0.50, 0.80), "cof": (0.0, -0.10, 0.38), "wall": (-0.30, -1.35, 1.0), "h1": 0.10, "h2": 0.30, "ball_r": 0.055,
    "pz": 0.80, "twist": 0.0,
    "feet": {"L": {"at": (0.30, -0.18, 0.085), "yaw": 70}, "R": {"at": (-0.30, 0.18, 0.085), "yaw": 20}},
    "rz": [(0.0, -25), (0.12, -78), (0.25, -68), (0.35, -22), (0.45, 25), (0.58, 45), (0.75, 5), (0.88, -15)],
    "py": [(0.0, 0.0), (0.12, 0.08), (0.25, 0.06), (0.35, -0.08), (0.45, -0.10), (0.58, -0.08), (0.75, -0.02), (0.88, 0.0)],
    "px": [(0.0, 0.0), (0.12, -0.08), (0.25, -0.10), (0.35, 0.05), (0.45, 0.10), (0.58, 0.08), (0.75, 0.0), (0.88, 0.0)],
    "lean": [(0.0, 8), (0.12, 10), (0.25, 12), (0.35, 12), (0.45, 6), (0.58, 4), (0.75, 6), (0.88, 8)],
    "wr": [(0.0, -0.20, -0.45, 1.05), (0.12, -0.45, 0.20, 1.10), (0.25, -0.42, 0.20, 0.82), (0.35, -0.34, -0.50, 0.98),
           (0.45, 0.0, -0.62, 1.22), (0.58, 0.28, -0.30, 1.52), (0.75, 0.20, -0.30, 1.30), (0.88, -0.10, -0.42, 1.10)],
    "wl": [(0.0, 0.20, -0.40, 1.10), (0.12, 0.38, -0.55, 1.30), (0.25, 0.36, -0.60, 1.25), (0.35, 0.30, -0.45, 1.10),
           (0.45, 0.22, -0.30, 1.10), (0.58, 0.15, -0.20, 1.15), (0.75, 0.20, -0.30, 1.15), (0.88, 0.20, -0.38, 1.10)],
    "eh": [(0.0, -0.1, 0.3, -1), (0.12, -0.1, 0.3, -1), (0.25, -0.1, 0.5, -1), (0.35, -0.1, 0.4, -1), (0.45, -0.2, 0.2, -1),
           (0.58, -0.3, 0.2, -1), (0.75, -0.2, 0.3, -1), (0.88, -0.1, 0.3, -1)],
}
EXERCISES["cardio_tennis"] = {
    "label": "Tennis",
    "muscles": ["delts", "abs", "quads", "glutes"],
    "camera": {"az": -65, "el": 8},
    "props": [{"type": "ball", "name": "ball", "radius": 0.055, "at": (-0.3, -0.5, 1.2), "mat": "ball"}, _wall(),
              *racket_props("R", 0.30, (0.26, 0.34, 0.015), 60, "racket")],
    "hints": {"knee": (0.3, -1, 0), "elbow": (0.3, 1, -0.3)},
    "phases": _swing_clip(_TEN, 27),
}

# ---- pickleball: compact forehand against a wall
_PIC = {
    "t": (0.35, 0.48, 0.78), "cof": (0.0, -0.05, 0.17), "wall": (-0.25, -1.35, 0.9), "h1": 0.08, "h2": 0.25, "ball_r": 0.045,
    "pz": 0.81, "twist": 0.0,
    "feet": {"L": {"at": (0.22, -0.14, 0.085), "yaw": 25}, "R": {"at": (-0.22, 0.12, 0.085), "yaw": 15}},
    "rz": [(0.0, -20), (0.12, -55), (0.25, -50), (0.35, -20), (0.45, 10), (0.58, 25), (0.75, 0), (0.88, -15)],
    "py": [(0.0, 0.0), (0.12, 0.05), (0.25, 0.04), (0.35, -0.05), (0.45, -0.07), (0.58, -0.05), (0.75, -0.01), (0.88, 0.0)],
    "px": [(0.0, 0.0), (0.12, -0.05), (0.25, -0.06), (0.35, 0.03), (0.45, 0.06), (0.58, 0.05), (0.75, 0.0), (0.88, 0.0)],
    "lean": [(0.0, 10), (0.12, 12), (0.25, 12), (0.35, 12), (0.45, 8), (0.58, 6), (0.75, 8), (0.88, 10)],
    "wr": [(0.0, -0.20, -0.45, 1.00), (0.12, -0.40, 0.05, 1.00), (0.25, -0.38, 0.05, 0.80), (0.35, -0.30, -0.45, 0.88),
           (0.45, -0.10, -0.58, 1.00), (0.58, 0.10, -0.45, 1.20), (0.75, 0.0, -0.45, 1.10), (0.88, -0.20, -0.45, 1.00)],
    "wl": [(0.0, 0.18, -0.40, 1.10), (0.12, 0.30, -0.45, 1.20), (0.25, 0.30, -0.45, 1.15), (0.35, 0.28, -0.35, 1.05),
           (0.45, 0.22, -0.25, 1.05), (0.58, 0.18, -0.2, 1.1), (0.75, 0.2, -0.3, 1.1), (0.88, 0.18, -0.38, 1.1)],
    "eh": [(0.0, -0.1, 0.3, -1), (0.12, -0.1, 0.3, -1), (0.25, -0.1, 0.5, -1), (0.35, -0.1, 0.4, -1), (0.45, -0.2, 0.2, -1),
           (0.58, -0.3, 0.2, -1), (0.75, -0.2, 0.3, -1), (0.88, -0.1, 0.3, -1)],
}
EXERCISES["cardio_pickleball"] = {
    "label": "Pickleball",
    "muscles": ["delts", "quads", "abs", "forearms"],
    "camera": {"az": -65, "el": 8},
    "props": [{"type": "ball", "name": "ball", "radius": 0.045, "at": (-0.3, -0.5, 1.0), "mat": "ball"}, _wall(),
              *racket_props("R", 0.14, (0.19, 0.24, 0.02), 60, "paddle", mat_head="muscle")],
    "hints": {"knee": (0.3, -1, 0), "elbow": (0.3, 1, -0.3)},
    "phases": _swing_clip(_PIC, 27),
}

# ---- badminton: overhead clear, the shuttle returns on a high lob
_BAD = {
    "t": (0.38, 0.52, None), "cof": (0.0, -0.12, 0.46), "wall": (-0.2, -1.35, 2.1), "h1": 0.10, "h2": 0.55, "ball_r": 0.035, "cone": True,
    "pz": 0.84, "twist": 0.0,
    "feet": {"L": {"at": (0.20, -0.25, 0.085), "yaw": 40}, "R": {"at": (-0.20, 0.20, 0.085), "yaw": 30}},
    "rz": [(0.0, -20), (0.15, -70), (0.25, -65), (0.38, -10), (0.50, 40), (0.65, 30), (0.85, 0)],
    "py": [(0.0, 0.0), (0.15, 0.10), (0.25, 0.10), (0.38, -0.08), (0.50, -0.12), (0.65, -0.05), (0.85, 0.0)],
    "px": [(0.0, 0.0), (0.15, -0.05), (0.25, -0.06), (0.38, 0.03), (0.50, 0.06), (0.65, 0.03), (0.85, 0.0)],
    "lean": [(0.0, 5), (0.15, -5), (0.25, -8), (0.38, -10), (0.50, 12), (0.65, 10), (0.85, 5)],
    "wr": [(0.0, -0.20, -0.35, 1.20), (0.15, -0.30, 0.15, 1.65), (0.25, -0.25, 0.20, 1.35), (0.38, -0.18, -0.10, 1.95),
           (0.50, 0.05, -0.40, 1.45), (0.65, 0.10, -0.40, 1.10), (0.85, -0.10, -0.40, 1.15)],
    "wl": [(0.0, 0.20, -0.35, 1.2), (0.15, 0.30, -0.40, 1.80), (0.25, 0.30, -0.35, 1.75), (0.38, 0.25, -0.2, 1.5),
           (0.50, 0.2, -0.2, 1.2), (0.65, 0.2, -0.3, 1.15), (0.85, 0.2, -0.35, 1.2)],
    "eh": [(0.0, -0.1, 0.3, -1), (0.15, -0.8, 0.2, -0.2), (0.25, -0.8, 0.4, -0.1), (0.38, -0.5, -0.2, -0.1), (0.50, -0.3, 0.3, -0.8),
           (0.65, -0.2, 0.3, -1), (0.85, -0.1, 0.3, -1)],
}


def _bad_clip(n):
    n = N(n)
    tc, tw, _ = _BAD["t"]
    _, w_c = _stance_pose(tc, _BAD)
    C = tuple(w_c[i] + _BAD["cof"][i] for i in range(3))
    out = []
    for i in range(n):
        ph = i / n
        pose, _ = _stance_pose(ph, _BAD)
        b = rally_ball(ph, C, _BAD["wall"], tc, tw, None, _BAD["h1"], _BAD["h2"])
        pose["move"] = {"ball": R(b), "cone": R((b[0], b[1], b[2] + 0.05))}
        out.append({"pose": pose, "hold": 0, "move": FR / 30})
    return out


EXERCISES["cardio_badminton"] = {
    "label": "Badminton",
    "muscles": ["delts", "triceps", "abs", "quads"],
    "camera": {"az": -65, "el": 8},
    "props": [{"type": "ball", "name": "ball", "radius": 0.035, "at": (-0.3, -0.5, 1.0), "mat": "ball"},
              {"type": "box", "name": "cone", "center": (-0.3, -0.5, 1.05), "dims": (0.07, 0.07, 0.07), "mat": "ball"},
              _wall(-1.5, 2.0, 2.6), *racket_props("R", 0.38, (0.2, 0.3, 0.012), 15, "racket")],
    "hints": {"knee": (0.3, -1, 0), "elbow": (0.3, 1, -0.3)},
    "phases": _bad_clip(27),
}


# ---- handball: overhand throw against a wall, caught with the throwing hand
_HB = {
    "pz": 0.84, "twist": 0.0,
    "feet": {"L": {"at": (0.14, -0.32, 0.085), "yaw": 15}, "R": {"at": (-0.20, 0.22, 0.085), "yaw": 25}},
    "rz": [(0.0, -45), (0.08, -70), (0.15, -40), (0.22, -10), (0.30, 20), (0.40, 25), (0.60, 0), (0.85, -35)],
    "py": [(0.0, 0.05), (0.08, 0.10), (0.15, 0.0), (0.22, -0.10), (0.30, -0.14), (0.40, -0.12), (0.60, -0.03), (0.85, 0.02)],
    "px": [(0.0, -0.02), (0.08, -0.05), (0.15, 0.0), (0.22, 0.04), (0.30, 0.06), (0.40, 0.05), (0.60, 0.0), (0.85, -0.02)],
    "lean": [(0.0, 3), (0.08, -4), (0.15, 0), (0.22, 8), (0.30, 18), (0.40, 15), (0.60, 8), (0.85, 4)],
    "wr": [(0.0, -0.28, 0.12, 1.62), (0.08, -0.30, 0.22, 1.50), (0.15, -0.25, -0.10, 1.75), (0.22, -0.22, -0.34, 1.78),
           (0.30, -0.05, -0.45, 1.45), (0.40, 0.15, -0.35, 1.20), (0.60, -0.10, -0.40, 1.30), (0.85, -0.22, -0.55, 1.60)],
    "wl": [(0.0, 0.30, -0.45, 1.55), (0.08, 0.35, -0.50, 1.55), (0.22, 0.30, -0.50, 1.40), (0.40, 0.25, -0.30, 1.20),
           (0.60, 0.30, -0.55, 1.50), (0.85, 0.20, -0.50, 1.55)],
    "eh": [(0.0, -0.8, 0.3, -0.3), (0.08, -0.8, 0.5, -0.2), (0.15, -0.6, 0.2, -0.3), (0.22, -0.3, 0.2, -0.5), (0.30, -0.3, 0.3, -1),
           (0.40, -0.2, 0.3, -1), (0.60, -0.3, 0.3, -1), (0.85, -0.5, 0.3, -0.6)],
}


def _throw_clip(n):
    n = N(n)
    tr, tw, tcatch = 0.22, 0.40, 0.85
    off = (0.0, -0.02, 0.11)
    _, wr_r = _stance_pose(tr, _HB)
    _, wr_c = _stance_pose(tcatch, _HB)
    Cr = tuple(wr_r[i] + off[i] for i in range(3))
    Cc = tuple(wr_c[i] + off[i] for i in range(3))
    W = (-0.2, -1.38, 1.55)
    out = []
    for i in range(n):
        ph = i / n
        pose, wr = _stance_pose(ph, _HB)
        if ph <= tr or ph >= tcatch:
            b = tuple(wr[k] + off[k] for k in range(3))
        elif ph < tw:
            s = (ph - tr) / (tw - tr)
            b = (lerp(Cr[0], W[0], s), lerp(Cr[1], W[1], s), lerp(Cr[2], W[2], s) + 0.1 * 4 * s * (1 - s))
        else:
            s = (ph - tw) / (tcatch - tw)
            b = (lerp(W[0], Cc[0], s), lerp(W[1], Cc[1], s), lerp(W[2], Cc[2], s) + 0.35 * 4 * s * (1 - s))
        pose["move"] = {"ball": R(b)}
        out.append({"pose": pose, "hold": 0, "move": FR / 30})
    return out


EXERCISES["cardio_handball"] = {
    "label": "Handball",
    "muscles": ["delts", "pecs", "abs", "triceps"],
    "camera": {"az": -65, "el": 8},
    "props": [{"type": "ball", "name": "ball", "radius": 0.095, "at": (-0.3, 0.1, 1.7), "mat": "wood"}, _wall(-1.5, 2.2, 2.2)],
    "hints": {"knee": (0.3, -1, 0), "elbow": (0.3, 1, -0.3)},
    "phases": _throw_clip(27),
}


# ---- đá cầu: the shuttlecock is kept up with the inside of the foot
_CAU_FOOT = [(0.0, -0.32, -0.12, 0.60), (0.15, -0.24, -0.10, 0.45), (0.45, -0.16, -0.06, 0.28), (0.75, -0.24, -0.10, 0.42)]


def _cau(ph):
    x, y, z = K(_CAU_FOOT, ph)
    s = ph
    by = 1.0 * 4 * s * (1 - s)
    zc = 0.60 + 0.12
    ball = (-0.32, -0.12, zc + 1.05 * 4 * s * (1 - s))
    at = (0.04, -0.06, 0.935 + 0.01 * math.sin(2 * math.pi * ph))
    arm_l = (0.50, -0.10, 1.12 + 0.05 * math.sin(2 * math.pi * ph))
    arm_r = (-0.50, -0.10, 1.12 - 0.05 * math.sin(2 * math.pi * ph))
    return {"pelvis": {"at": at, "rot": (0, 0, 0)}, "head": (-4, 0, 0),
            "feet": {"L": {"at": (0.12, -0.06, 0.085), "yaw": 4}, "R": {"at": R((x, y, z)), "yaw": 50, "pitch": -10}},
            "hands": {"L": arm_l, "R": arm_r},
            "hints": {"knee.R": (-1, -0.5, 0.2), "knee.L": (0.1, -1, 0)},
            "move": {"ball": R(ball), "cone": R((ball[0], ball[1], ball[2] + 0.05))}}


EXERCISES["cardio_cau"] = {
    "label": "Đá cầu",
    "muscles": ["adductors", "quads", "glutes", "abductors"],
    "camera": {"az": 20, "el": 8},
    "props": [{"type": "ball", "name": "ball", "radius": 0.03, "at": (-0.32, -0.12, 0.7), "mat": "ball"},
              {"type": "box", "name": "cone", "center": (-0.32, -0.12, 0.75), "dims": (0.07, 0.07, 0.07), "mat": "wood"}],
    "hints": {"elbow": (0.3, 1, -0.3)},
    "phases": cyc(_cau, 20),
}


# ======================================================================== martial arts: jab - cross from an orthodox guard
_KS_RZ = [(0.0, -45), (0.18, -55), (0.35, -45), (0.55, -8), (0.68, -25), (0.82, -45)]
_KS_WL = [(0.0, 0.18, -0.42, 1.42), (0.10, 0.15, -0.62, 1.42), (0.18, 0.10, -0.90, 1.42), (0.26, 0.14, -0.50, 1.42),
          (0.35, 0.18, -0.42, 1.42), (0.55, 0.20, -0.40, 1.44), (0.82, 0.18, -0.42, 1.42)]
_KS_WR = [(0.0, -0.10, -0.30, 1.45), (0.35, -0.12, -0.30, 1.45), (0.48, -0.10, -0.60, 1.42), (0.55, -0.05, -0.95, 1.40),
          (0.66, -0.10, -0.45, 1.42), (0.82, -0.12, -0.30, 1.45)]
_KS_FOOT_YAW = [(0.0, 45), (0.35, 45), (0.55, 20), (0.82, 45)]
_KS_PY = [(0.0, 0.0), (0.18, -0.04), (0.35, 0.0), (0.55, -0.07), (0.82, 0.0)]


def _boxing(ph):
    rz = K(_KS_RZ, ph)[0]
    py = K(_KS_PY, ph)[0]
    at = (0.0, round(py, 4), 0.88 + 0.01 * math.sin(2 * math.pi * 2 * ph))
    rot = (6, 0, rz)
    sp = (4, 0, 0)
    shL, shR = sh_of(at, rot, sp, side=1), sh_of(at, rot, sp, side=-1)
    wl = arm_to(shL, K(_KS_WL, ph), 0.53)
    wr = arm_to(shR, K(_KS_WR, ph), 0.53)
    yawr = K(_KS_FOOT_YAW, ph)[0]
    fr = foot_toe(-0.17, 0.26, 18 + 8 * smooth((ph - 0.4) / 0.15), yaw=yawr)
    return {"pelvis": {"at": at, "rot": rot}, "spine": sp, "head": (-10, 0, 0),
            "feet": {"L": {"at": (0.15, -0.28, 0.085), "yaw": -5}, "R": fr},
            "hands": {"L": wl, "R": wr},
            "hints": {"elbow.L": (0.2, 0.6, -1), "elbow.R": (-0.2, 0.6, -1), "knee.L": (0.1, -1, 0), "knee.R": (-0.1, -1, 0)}}


EXERCISES["cardio_kampfsport"] = {
    "label": "Boxen (Jab-Cross)",
    "muscles": ["delts", "triceps", "pecs", "core"],
    "camera": {"az": 65, "el": 6},
    "props": [],
    "phases": cyc(_boxing, 24),
}


# ======================================================================== climbing: one reach move on a wall
_WALL_Y = -0.46


def _hold(x, z, name=None, big=False):
    d = {"type": "box", "center": (x, -0.42, z), "dims": (0.13 if big else 0.10, 0.08, 0.07), "mat": "wood"}
    if name:
        d["name"] = name
    return d


def _climb(pel, fl, fr, hl, hr, lean=6, hints=None):
    pose = {"pelvis": {"at": pel, "rot": (lean, 0, 0)}, "neck": (-22, 0, 0), "head": (-6, 0, 0),
            "feet": {"L": foot_toe(fl[0], fl[1] + 0.171, 0, yaw=12, z0=fl[2]), "R": foot_toe(fr[0], fr[1] + 0.171, 0, yaw=12, z0=fr[2])}}
    shL, shR = sh_of(pel, (lean, 0, 0), side=1), sh_of(pel, (lean, 0, 0), side=-1)
    pose["hands"] = {"L": arm_to(shL, hl, 0.53), "R": arm_to(shR, hr, 0.53)}
    pose["hints"] = {"elbow.L": (0.8, 0.3, -0.6), "elbow.R": (-0.8, 0.3, -0.6), "knee.L": (0.8, -0.6, 0), "knee.R": (-0.8, -0.6, 0)}
    return pose


_FL, _FR = (0.22, -0.40, 0.655), (-0.20, -0.40, 0.455)
_HL, _HR, _HT = (0.28, -0.33, 1.72), (-0.25, -0.33, 1.56), (-0.12, -0.33, 2.08)
EXERCISES["cardio_klettern"] = {
    "label": "Klettern",
    "muscles": ["lats", "biceps", "forearms", "quads"],
    "camera": {"az": 150, "el": 8},
    "props": [
        {"type": "box", "name": "post_wall", "center": (0, -0.51, 1.5), "dims": (2.0, 0.1, 3.0), "mat": "bench"},
        _hold(0.22, 0.62), _hold(-0.20, 0.42), _hold(0.28, 1.68, big=True), _hold(-0.25, 1.52, big=True), _hold(-0.12, 2.04, big=True),
        _hold(0.5, 1.2), _hold(-0.5, 0.9), _hold(0.45, 2.2), _hold(-0.45, 1.85),
    ],
    "phases": [
        {"pose": _climb((0.0, -0.15, 1.13), _FL, _FR, _HL, _HR), "hold": 0.3, "move": 0.6},
        {"pose": _climb((0.10, -0.15, 1.04), _FL, _FR, _HL, _HR, lean=8), "hold": 0.0, "move": 0.5},
        {"pose": _climb((0.05, -0.15, 1.28), _FL, _FR, _HL, _HT, lean=4), "hold": 0.5, "move": 0.5},
        {"pose": _climb((0.10, -0.15, 1.04), _FL, _FR, _HL, _HR, lean=8), "hold": 0.0, "move": 0.5},
    ],
}


# ======================================================================== yoga: warrior II flowing into triangle
def _yoga_pose(tri):
    ffoot = {"at": (0.52, 0.0, 0.085), "yaw": 90}
    bfoot = {"at": (-0.78, 0.0, 0.085), "yaw": 15}
    if not tri:
        pel, rot = (-0.13, 0.0, 0.585), (0, 0, 0)
        sp, ch = (0, 0, 0), (0, 0, 0)
        head = (-3, 65, 0)
    else:
        pel, rot = (-0.15, 0.0, 0.65), (0, 62, 0)
        sp, ch = (0, 0, -12), (0, 0, -8)
        head = (0, 0, 0)
    t = Torso(pel, rot, sp, ch)
    shL, shR = t.shoulder(1), t.shoulder(-1)
    if not tri:
        wl = arm_to(shL, (0.85, 0.0, shL[2]), 0.53)
        wr = arm_to(shR, (-1.0, 0.0, shR[2]), 0.53)
    else:
        wl = arm_to(shL, (0.55, -0.03, 0.30), 0.53)
        wr = arm_to(shR, (shR[0], shR[1], shR[2] + 0.6), 0.53)
    return {"pelvis": {"at": pel, "rot": rot}, "spine": sp, "chest": ch, "neck": (0, head[1] * 0.6, 0), "head": (head[0], head[1] * 0.4, 0),
            "feet": {"L": ffoot, "R": bfoot}, "hands": {"L": wl, "R": wr},
            "hints": {"knee.L": (1.0, -0.4, 0), "knee.R": (-0.3, -1, 0), "elbow.L": (0.2, 1, 0.0), "elbow.R": (-0.2, 1, 0.0)}}


EXERCISES["cardio_yoga"] = {
    "label": "Yoga (Krieger II - Dreieck)",
    "muscles": ["quads", "adductors", "delts", "core"],
    "camera": {"az": 8, "el": 6},
    "props": [{"type": "box", "center": (-0.13, 0.0, 0.01), "dims": (1.9, 0.75, 0.02), "mat": "muscle"}],
    "phases": [{"pose": _yoga_pose(False), "hold": 0.4, "move": 1.6}, {"pose": _yoga_pose(True), "hold": 0.4, "move": 1.6}],
}


# ======================================================================== dancing: step-touch with arm swings
def _dance(ph):
    c = -0.2 * math.cos(2 * math.pi * ph)
    k = int(ph * 4) % 4
    u = smooth(ph * 4 - int(ph * 4))
    lift = 0.07 * math.sin(math.pi * u)
    xl = {0: lerp(-0.09, 0.31, u), 1: 0.31, 2: 0.31, 3: lerp(0.31, -0.09, u)}[k]
    xr = {0: -0.31, 1: lerp(-0.31, 0.09, u), 2: lerp(0.09, -0.31, u), 3: -0.31}[k]
    zl = 0.085 + (lift if k in (0, 3) else 0)
    zr = 0.085 + (lift if k in (1, 2) else 0)
    # k=2: R moves from 0.09 to -0.31 happens after L reached 0.31 (see keys): keep both consistent
    if k == 1:
        xl = 0.31
    if k == 2:
        xl = 0.31
    bob = 0.03 * math.cos(2 * math.pi * 4 * ph + math.pi)
    at = (round(c, 4), 0.0, round(0.885 + bob, 4))
    rz = 9 * math.sin(2 * math.pi * 2 * ph)
    th = 2 * math.pi * 4 * ph
    hl = (round(c + 0.33, 4), -0.30, round(1.12 + 0.14 * math.sin(th), 4))
    hr = (round(c - 0.33, 4), -0.30, round(1.12 - 0.14 * math.sin(th), 4))
    return {"pelvis": {"at": at, "rot": (2, 4 * math.sin(2 * math.pi * 4 * ph), rz)}, "head": (-2, 0, 0),
            "feet": {"L": {"at": (round(xl, 4), 0.0, round(zl, 4)), "yaw": 8, "pitch": -8 * (lift > 0.01)},
                     "R": {"at": (round(xr, 4), 0.0, round(zr, 4)), "yaw": 8, "pitch": -8 * (lift > 0.01)}},
            "hands": {"L": hl, "R": hr}}


EXERCISES["cardio_tanzen"] = {
    "label": "Tanzen",
    "muscles": ["quads", "glutes", "calves", "abductors"],
    "camera": {"az": 20, "el": 6},
    "props": [],
    "hints": {"knee": (0.3, -1, 0), "elbow": (0.5, 0.7, -0.5)},
    "phases": cyc(_dance, 32),
}


# ======================================================================== inline skating: push stride
def _skate_foot(side, phi):
    """Left foot at stride phase phi (right foot half a cycle later). Returns (x, y, z, yaw)."""
    s = 1 if side == "L" else -1
    zg = 0.195
    if phi < 0.45:
        u = phi / 0.45
        return s * 0.12, lerp(-0.20, 0.02, u), zg, 4
    if phi < 0.72:
        u = smooth((phi - 0.45) / 0.27)
        return s * lerp(0.12, 0.40, u), lerp(0.02, 0.34, u), zg, lerp(4, 30, u)
    u = (phi - 0.72) / 0.28
    e = smooth(u)
    return s * lerp(0.40, 0.12, e), lerp(0.34, -0.20, e), zg + 0.10 * math.sin(math.pi * u), lerp(30, 4, e)


def _skate(ph):
    fl = _skate_foot("L", ph)
    fr = _skate_foot("R", (ph + 0.5) % 1)
    c = math.cos(2 * math.pi * (ph - 0.575))
    at = (round(-0.08 * c, 4), -0.02, 0.79)
    lean = 26
    rot = (lean, 0, 4 * c)
    hl = arm_to(sh_of(at, rot, side=1), (0.30, 0.0 - 0.30 * c, 1.0), 0.53)
    hr = arm_to(sh_of(at, rot, side=-1), (-0.30, 0.0 + 0.30 * c, 1.0), 0.53)
    return {"pelvis": {"at": at, "rot": rot}, "head": (-24, 0, 0),
            "feet": {"L": {"at": R(fl[:3]), "yaw": fl[3]}, "R": {"at": R(fr[:3]), "yaw": fr[3]}},
            "hands": {"L": hl, "R": hr}}


def _skate_pads():
    out = []
    for s, bone in ((1, "foot.L"), (-1, "foot.R")):
        x = 0.10 * s
        out.append({"type": "pad", "bone": bone, "at": (x, -0.05, 0.075), "dims": (0.11, 0.26, 0.10), "mat": "gear"})
        out.append({"type": "pad", "bone": bone, "at": (x, -0.04, -0.015), "dims": (0.03, 0.30, 0.03), "mat": "plate"})
        for y in (0.08, 0.0, -0.08, -0.16):
            out.append({"type": "pad", "bone": bone, "at": (x, y, -0.075), "dims": (0.03, 0.07, 0.07), "mat": "muscle"})
    return out


EXERCISES["cardio_inliner"] = {
    "label": "Inlineskaten",
    "muscles": ["glutes", "abductors", "quads", "adductors"],
    "camera": {"az": 35, "el": 8},
    "props": _skate_pads(),
    "hints": {"knee": (0.3, -1, 0), "elbow": (0.4, 0.8, -0.4)},
    "phases": cyc(_skate, 24),
}


# ======================================================================== skiing: parallel turns with poles
def _ski(ph):
    s = math.sin(2 * math.pi * ph)
    c = math.cos(2 * math.pi * ph)
    th = 22 * s
    zg = 0.145
    bob = 0.035 * math.cos(2 * math.pi * 2 * ph)
    at = (round(0.10 * s, 4), -0.02, round(0.76 + bob, 4))
    rot = (18, -12 * s, -0.35 * th)
    shL, shR = sh_of(at, rot, side=1), sh_of(at, rot, side=-1)
    # poles swing forward alternately, planted at the turn changes
    wl = arm_to(shL, (0.42 + 0.06 * s, -0.42 + 0.12 * c, 1.0 - 0.08 * c), 0.53)
    wr = arm_to(shR, (-0.42 + 0.06 * s, -0.42 - 0.12 * c, 1.0 + 0.08 * c), 0.53)
    return {"pelvis": {"at": at, "rot": rot}, "head": (-16, 0, 0),
            "feet": {"L": {"at": (0.12 + 0.04 * s, -0.03 * s, zg), "yaw": th}, "R": {"at": (-0.12 + 0.04 * s, 0.03 * s, zg), "yaw": -th}},
            "hands": {"L": wl, "R": wr}}


def _ski_props():
    out = []
    for s, bone in ((1, "foot.L"), (-1, "foot.R")):
        x = 0.10 * s
        out.append({"type": "pad", "bone": bone, "at": (x, -0.22, -0.045), "dims": (0.09, 1.35, 0.025), "mat": "muscle"})
        out.append({"type": "pad", "bone": bone, "at": (x, -0.04, 0.075), "dims": (0.11, 0.27, 0.12), "mat": "gear"})
    for side in "LR":
        out += [
            {"type": "held", "name": f"pole{side}", "hand": side, "dims": (0.018, 1.1, 0.018), "offset": (0, round(0.5 * math.cos(math.radians(-110)), 4), round(0.5 * math.sin(math.radians(-110)), 4)),
             "rot": (-110, 0, 0), "mat": "gear"},
        ]
    return out


EXERCISES["cardio_ski"] = {
    "label": "Skifahren",
    "muscles": ["quads", "glutes", "abductors", "core"],
    "camera": {"az": 25, "el": 8},
    "props": _ski_props(),
    "hints": {"knee": (0.1, -1, 0), "elbow": (0.3, 0.7, -0.7)},
    "phases": cyc(_ski, 30),
}
