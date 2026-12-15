"""3D exercises: Pulling, arms and core. One entry per pattern name of tools/anim (same keys)."""
from .common import ANKLE, feet, hands  # noqa: F401

# machine seat: pelvis on the seat (top 0.43), thighs forward, shins down, back pad behind
_SEATED = {"pelvis": {"at": (0, 0, 0.54)}, "feet": feet(0.17, y=-0.38, yaw=8)}
_MACHINE_SEAT = [
    {"type": "box", "center": (0, -0.03, 0.215), "dims": (0.4, 0.44, 0.43)},            # seat
    {"type": "box", "center": (0, 0.2, 1.0), "dims": (0.42, 0.1, 0.62)},                  # back pad
    {"type": "box", "center": (0, 0.32, 0.8), "dims": (0.2, 0.1, 1.6), "mat": "gear"},   # frame behind the pad
]
# one-arm row: right knee on the bench (shin along it), left foot on the floor, torso 80 degrees forward
_ROW1 = {
    "pelvis": {"at": (-0.01, 0.22, 0.85), "rot": (80, 0, 0)}, "head": (-40, 0, 0),
    "feet": {"L": {"at": (0.22, -0.1, 0.085)}, "R": {"at": (-0.12, 0.37, 0.505)}},
}
# chest-supported row: torso 45 degrees forward, chest on the pad, legs straight back to the floor
_ROW2 = {"pelvis": {"at": (0, 0.063, 0.671), "rot": (45, 0, 0)}, "head": (-15, 0, 0), "feet": feet(0.1, y=0.6, follow_body=False)}
# incline curl: backrest 60 degrees, trunk leaned back 30 degrees, pelvis on the seat
_INCL = {"pelvis": {"at": (0, -0.05, 0.58), "rot": (-30, 0, 0)}, "feet": feet(0.2, y=-0.38, yaw=8)}

# bent-over raise: hip hinge, torso 70 degrees forward, knees soft
_HINGE = {"pelvis": {"at": (0, 0.2, 0.85), "rot": (70, 0, 0)}, "head": (-35, 0, 0), "feet": feet(0.13)}

_STAND = {"pelvis": {"at": (0, 0, 0.95)}, "feet": feet(0.12)}
# kneeling at a bench: thighs vertical, shins on the floor behind, torso 60 degrees forward
_KNEEL = {"pelvis": {"at": (0, 0.02, 0.51), "rot": (60, 0, 0)}, "head": (-50, 0, 0), "feet": feet(0.1, y=0.43, z=0.085, yaw=180)}
# on the back (head towards +y), knees bent, feet flat on the floor
_LIE_FLAT = {"pelvis": {"at": (0, 0, 0.12), "rot": (-90, 0, 0)}}
_LIE = {"pelvis": {"at": (0, 0, 0.12), "rot": (-90, 0, 0)}, "feet": feet(0.15, y=-0.42, yaw=5)}


def _lie_hands(f1, f2):
    """Wrists at the temples while lying on the back with the spine flexed f1 (lumbar) and f2 (chest)
    degrees: a point at body height h (up the trunk) with front offset n, mirrored at x = +-0.17."""
    import math
    a1, a2 = math.radians(f1), math.radians(f1 + f2)
    # spine bone head at h = 0.11, chest bone head at h = 0.29 (pelvis head at 0)
    y0, z0 = 0.11, 0.0
    y1, z1 = y0 + 0.18 * math.cos(a1), z0 + 0.18 * math.sin(a1)
    h, n = 0.64, 0.02
    y = y1 + (h - 0.29) * math.cos(a2) - n * math.sin(a2)
    z = z1 + (h - 0.29) * math.sin(a2) + n * math.cos(a2)
    return hands(0.17, y, 0.12 + z)


def _hang_leg(alpha, rot, spine, hold, move):
    """Hanging leg raise phase: legs raised alpha degrees from vertical (straight, arc around the hip)."""
    import math
    a = math.radians(alpha)
    pz = 1.2 + 0.0004 * alpha
    y, z = 0.02 - 0.81 * math.sin(a), pz - 0.03 - 0.81 * math.cos(a)
    pose = {"pelvis": {"at": (0, 0.02, pz), "rot": (rot, 0, 0)}, "spine": (spine, 0, 0), "feet": feet(0.1, y=y, z=z, follow_body=True)}
    return {"pose": pose, "hold": hold, "move": move}


def _lie_leg(beta, hold, move):
    """Lying leg raise phase: straight legs beta degrees above the floor line (arc around the hip)."""
    import math
    b = math.radians(beta)
    y, z = -0.03 - 0.83 * math.cos(b), 0.12 + 0.83 * math.sin(b)
    pose = {**_LIE_FLAT, "feet": feet(0.12, y=y, z=z, follow_body=True), "hands": hands(0.2, -0.05, 0.04), "hands_flat": True}
    return {"pose": pose, "hold": hold, "move": move}


def _crunch_pose(f1, f2, f3):
    """Kneeling cable crunch: spine/chest/neck flexed f1/f2/f3 degrees, rope hands at the forehead."""
    import math
    r = math.radians
    # side plane (y, z): pelvis head, spine head (0.11 above), chest head (+0.18), neck base (+0.19)
    d1 = (-math.sin(r(f1)), math.cos(r(f1)))
    d2 = (-math.sin(r(f1 + f2)), math.cos(r(f1 + f2)))
    d3 = (-math.sin(r(f1 + f2 + f3)), math.cos(r(f1 + f2 + f3)))
    y, z = 0.0, 0.51 + 0.11
    y, z = y + 0.18 * d1[0], z + 0.18 * d1[1]
    y, z = y + 0.19 * d2[0], z + 0.19 * d2[1]
    y, z = y + 0.21 * d3[0], z + 0.21 * d3[1]       # head centre
    front = (-d3[1], d3[0])                           # forward of the head (-y at rest): (-cos, -sin) turned
    front = (-math.cos(r(f1 + f2 + f3)), -math.sin(r(f1 + f2 + f3)))
    hy, hz = y + 0.11 * front[0] + 0.05 * d3[0], z + 0.11 * front[1] + 0.05 * d3[1]
    return {"pelvis": {"at": (0, 0.0, 0.51)}, "spine": (f1, 0, 0), "chest": (f2, 0, 0), "neck": (f3, 0, 0),
            "feet": feet(0.1, y=0.43, z=0.085, yaw=180), "hands": hands(0.07, hy, hz)}


def _bug(pair, k=0.0):
    """Dead bug pose: pair 'RL' = right arm and left leg extended by fraction k (0..1), 'LR' the other way."""
    import math
    # home: arms straight up, knees over the hips, shins parallel to the floor
    arm_home = {s: (x * 0.2, 0.47, 0.64) for s, x in (("L", 1), ("R", -1))}
    leg_home = {s: (x * 0.1, -0.45, 0.54) for s, x in (("L", 1), ("R", -1))}
    arms, legs = dict(arm_home), dict(leg_home)
    if pair:
        a, l = pair[0], pair[1]
        t = k * math.pi / 2                       # arm arc from vertical (t = 0) to along the floor (t = 90)
        x = 1 if a == "L" else -1
        arms[a] = (x * 0.2, 0.46 + 0.52 * math.sin(t), max(0.16, 0.12 + 0.52 * math.cos(t)))
        xl = 1 if l == "L" else -1
        legs[l] = (xl * 0.1, -0.45 + (-0.85 + 0.45) * k, 0.54 + (0.21 - 0.54) * k)
    return {**_LIE_FLAT, "feet": {s: {"at": legs[s], "yaw": 0, "follow_body": True} for s in "LR"}, "hands": arms}


def _flag(gamma, tuck=False):
    """Dragon flag pose: the body is a straight plank from the shoulders (pivot on the bench end) raised
    gamma degrees above the horizontal towards -y; tuck = knees bent 90 degrees, shins towards the back."""
    import math
    g = math.radians(gamma)
    d = (0.0, -math.cos(g), math.sin(g))             # from the shoulders towards the feet
    b = (0.0, -math.sin(g), -math.cos(g))            # body back direction
    sh = (0.0, 0.12, 0.56)                           # shoulder pivot: upper back on the bench end
    pel = tuple(sh[i] + 0.46 * d[i] for i in range(3))
    hip = tuple(pel[i] + 0.03 * d[i] for i in range(3))
    if tuck:
        ank = tuple(hip[i] + 0.42 * d[i] + 0.415 * b[i] for i in range(3))
    else:
        ank = tuple(sh[i] + 1.318 * d[i] for i in range(3))
    feet_ = {s_: {"at": (x * 0.1, ank[1], ank[2]), "yaw": 0, "follow_body": True} for s_, x in (("L", 1), ("R", -1))}
    return {"pelvis": {"at": pel, "rot": (-(90 + gamma), 0, 0)}, "neck": (0.8 * gamma, 0, 0), "head": (0.2 * gamma, 0, 0),
            "feet": feet_, "hands": hands(0.19, 0.55, 0.42)}

EXERCISES = {
    "pullup": {
        "label": "Klimmzug",
        "muscles": ["lats", "biceps"],
        "camera": {"az": 148, "el": 6},
        "props": [{"type": "pullup_bar", "at": (0, -0.03, 2.2), "length": 1.4}],
        "grip": {"prop": "bar", "dx": 0.3},
        # elbows point out to the sides and slightly forward
        "hints": {"elbow": (1.0, -0.3, 0.0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.02, 1.205)}, "chest": (-4, 0, 0), "feet": feet(0.1, y=0.1, z=0.375, follow_body=True)}, "hold": 0.3, "move": 1.1},
            {"pose": {"pelvis": {"at": (0, 0.04, 1.6), "rot": (-6, 0, 0)}, "chest": (-10, 0, 0), "head": (-8, 0, 0), "feet": feet(0.1, y=0.16, z=0.77, follow_body=True)}, "hold": 0.25, "move": 1.4},
        ],
    },
    "curl": {
        "label": "Bizepscurl (Kurzhantel)",
        "muscles": ["biceps"],
        "camera": {"az": 55, "el": 8},
        "props": [{"type": "dumbbells", "hands": "both"}],
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0, 0.95)}, "feet": feet(0.12), "hands": {"L": (0.2, 0.0, 0.875), "R": (-0.2, 0.0, 0.875)}}, "hold": 0.25, "move": 1.0},
            {"pose": {"pelvis": {"at": (0, 0, 0.95)}, "feet": feet(0.12), "hands": {"L": (0.2, -0.13, 1.34), "R": (-0.2, -0.13, 1.34)}}, "hold": 0.15, "move": 1.1},
        ],
    },

    # ---- batch 1: vertical pulls and the barbell row ----
    "pullup_negative": {
        "label": "Negative Klimmzüge",
        "muscles": ["lats", "biceps"],
        "camera": {"az": 148, "el": 6},
        "props": [{"type": "pullup_bar", "at": (0, -0.03, 2.2), "length": 1.4}],
        "grip": {"prop": "bar", "dx": 0.3},
        "hints": {"elbow": (1.0, -0.3, 0.0)},
        # start on top (chin over the bar), lower in about 3.5 s, short rest hanging, then jump up again
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.04, 1.6), "rot": (-6, 0, 0)}, "chest": (-10, 0, 0), "head": (-8, 0, 0), "feet": feet(0.1, y=0.16, z=0.77, follow_body=True)}, "hold": 0.6, "move": 1.7},
            {"pose": {"pelvis": {"at": (0, 0.03, 1.4), "rot": (-3, 0, 0)}, "chest": (-6, 0, 0), "head": (-4, 0, 0), "feet": feet(0.1, y=0.12, z=0.57, follow_body=True)}, "hold": 0, "move": 1.7},
            {"pose": {"pelvis": {"at": (0, 0.02, 1.205)}, "chest": (-4, 0, 0), "feet": feet(0.1, y=0.1, z=0.375, follow_body=True)}, "hold": 0.4, "move": 0.7},
        ],
    },
    "pullup_assisted": {
        "label": "Klimmzüge assistiert (Maschine)",
        "muscles": ["lats", "biceps"],
        "camera": {"az": 40, "el": 5},
        # kneeling on the knee pad of the assist machine: the pad (attached to the thighs) rises with the body
        # on a cable from the counterweight column behind
        "props": [
            {"type": "pullup_bar", "at": (0, -0.03, 2.2), "length": 1.4},
            {"type": "box", "center": (0, 0.62, 1.1), "dims": (0.3, 0.14, 2.2), "mat": "gear"},
            {"type": "pad", "bone": "thigh.L", "at": (0.1, 0.1, 0.42), "dims": (0.14, 0.34, 0.05)},
            {"type": "pad", "bone": "thigh.R", "at": (-0.1, 0.1, 0.42), "dims": (0.14, 0.34, 0.05)},
            {"type": "cable", "a": (0.1, 0.62, 2.2), "b": "knee.L"},
            {"type": "cable", "a": (-0.1, 0.62, 2.2), "b": "knee.R"},
        ],
        "grip": {"prop": "bar", "dx": 0.3},
        "hints": {"elbow": (1.0, -0.3, 0.0), "knee": (0.1, -1.0, 0.0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.02, 1.205)}, "chest": (-4, 0, 0), "feet": feet(0.09, y=0.4, z=0.78, follow_body=True, pitch=50)}, "hold": 0.3, "move": 1.2},
            {"pose": {"pelvis": {"at": (0, 0.04, 1.6), "rot": (-6, 0, 0)}, "chest": (-10, 0, 0), "head": (-8, 0, 0), "feet": feet(0.09, y=0.42, z=1.18, follow_body=True, pitch=50)}, "hold": 0.25, "move": 1.5},
        ],
    },
    "lat_pulldown": {
        "label": "Latzug (Kabel)",
        "muscles": ["lats", "biceps"],
        "camera": {"az": 40, "el": 10},
        # seated, thigh pad, bar overhead on the cable; leans back only slightly while the bar goes to the upper chest
        "props": [
            {"type": "box", "center": (0, -0.03, 0.215), "dims": (0.4, 0.44, 0.43)},
            {"type": "box", "center": (0, -0.3, 0.64), "dims": (0.34, 0.2, 0.06)},
            {"type": "box", "center": (0, -0.3, 0.38), "dims": (0.08, 0.08, 0.5), "mat": "gear"},
            {"type": "pulley", "name": "pulley", "at": (0, 0.0, 2.15)},
            {"type": "lever", "a": "wrist.L", "b": "wrist.R", "radius": 0.016},
            {"type": "cable", "a": "prop:pulley", "b": "hands"},
        ],
        "hints": {"elbow": (0.6, 0.6, -1.0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0, 0.54), "rot": (-8, 0, 0)}, "feet": feet(0.17, y=-0.38, yaw=8), "hands": hands(0.42, -0.04, 1.43)}, "hold": 0.3, "move": 0.7},
            {"pose": {"pelvis": {"at": (0, 0, 0.54), "rot": (-12, 0, 0)}, "chest": (-3, 0, 0), "feet": feet(0.17, y=-0.38, yaw=8), "hands": hands(0.43, -0.1, 1.22)}, "hold": 0, "move": 0.6},
            {"pose": {"pelvis": {"at": (0, 0, 0.54), "rot": (-14, 0, 0)}, "chest": (-6, 0, 0), "feet": feet(0.17, y=-0.38, yaw=8), "hands": hands(0.38, -0.2, 0.98)}, "hold": 0.3, "move": 0.7},
            {"pose": {"pelvis": {"at": (0, 0, 0.54), "rot": (-12, 0, 0)}, "chest": (-3, 0, 0), "feet": feet(0.17, y=-0.38, yaw=8), "hands": hands(0.43, -0.1, 1.22)}, "hold": 0, "move": 0.9},
        ],
    },
    "lat_pulldown_band": {
        "label": "Latzug mit Band",
        "muscles": ["lats", "biceps"],
        "camera": {"az": 40, "el": 10},
        # seated on a box under the door-frame bar, band looped over the bar, pulled down to the chest
        "props": [
            {"type": "box", "center": (0, 0.0, 0.215), "dims": (0.4, 0.4, 0.43)},
            {"type": "pullup_bar", "at": (0, 0.0, 2.2), "length": 1.2},
            {"type": "handle", "hands": "both"},
            {"type": "band", "a": (0.06, 0.0, 2.2), "b": "wrist.L"},
            {"type": "band", "a": (-0.06, 0.0, 2.2), "b": "wrist.R"},
        ],
        "hints": {"elbow": (0.6, 0.6, -1.0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.0, 0.54), "rot": (-6, 0, 0)}, "feet": feet(0.17, y=-0.38, yaw=8), "hands": hands(0.36, -0.05, 1.42)}, "hold": 0.3, "move": 0.7},
            {"pose": {"pelvis": {"at": (0, 0.0, 0.54), "rot": (-8, 0, 0)}, "chest": (-2, 0, 0), "feet": feet(0.17, y=-0.38, yaw=8), "hands": hands(0.4, -0.1, 1.2)}, "hold": 0, "move": 0.6},
            {"pose": {"pelvis": {"at": (0, 0.0, 0.54), "rot": (-10, 0, 0)}, "chest": (-4, 0, 0), "feet": feet(0.17, y=-0.38, yaw=8), "hands": hands(0.37, -0.18, 0.98)}, "hold": 0.3, "move": 0.7},
            {"pose": {"pelvis": {"at": (0, 0.0, 0.54), "rot": (-8, 0, 0)}, "chest": (-2, 0, 0), "feet": feet(0.17, y=-0.38, yaw=8), "hands": hands(0.4, -0.1, 1.2)}, "hold": 0, "move": 0.9},
        ],
    },
    "row_bent": {
        "label": "Rudern vorgebeugt (Langhantel)",
        "muscles": ["lats", "upper_back", "biceps"],
        "camera": {"az": 40, "el": 12},
        "props": [{"type": "barbell"}],
        "grip": {"prop": "bar", "dx": 0.23},
        # hip hinge, torso about 45 degrees, knees soft; the bar goes to the belly, elbows up and back
        "hints": {"elbow": (0.5, 1.0, 0.0), "knee": (0.15, -1.0, 0.0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.18, 0.86), "rot": (45, 0, 0)}, "head": (-20, 0, 0), "feet": feet(0.13), "bar": (0, -0.15, 0.66)}, "hold": 0.25, "move": 0.9},
            {"pose": {"pelvis": {"at": (0, 0.18, 0.86), "rot": (45, 0, 0)}, "head": (-20, 0, 0), "feet": feet(0.13), "bar": (0, -0.05, 0.93)}, "hold": 0.3, "move": 1.2},
        ],
    },

    # ---- batch 2: rows and incline / machine curls ----
    "row_one_arm_db": {
        "label": "Einarmiges Kurzhantelrudern",
        "muscles": ["lats", "upper_back", "biceps"],
        "camera": {"az": 95, "el": 12},
        # right knee and hand on the bench, left foot on the floor beside it; the left arm rows the dumbbell
        # from hanging to the hip (wrist path in an arc: elbow leads up and back)
        "props": [{"type": "dumbbells", "hands": "L"}, {"type": "bench", "center": (-0.12, 0.1, 0.22), "dims": (0.3, 1.0, 0.44)}],
        "hints": {"elbow": (0.3, 1.0, 0.0), "knee": (0.15, -0.4, 0.9)},
        "phases": [
            {"pose": {**_ROW1, "hands": {"L": (0.2, -0.23, 0.4), "R": (-0.14, -0.25, 0.5)}}, "hold": 0.25, "move": 0.45},
            {"pose": {**_ROW1, "hands": {"L": (0.2, -0.1, 0.62), "R": (-0.14, -0.25, 0.5)}}, "hold": 0, "move": 0.45},
            {"pose": {**_ROW1, "hands": {"L": (0.2, 0.14, 0.8), "R": (-0.14, -0.25, 0.5)}}, "hold": 0.3, "move": 0.5},
            {"pose": {**_ROW1, "hands": {"L": (0.2, -0.1, 0.62), "R": (-0.14, -0.25, 0.5)}}, "hold": 0, "move": 0.6},
        ],
    },
    "row_chest_supported_db": {
        "label": "Kurzhantelrudern (Brust abgestützt)",
        "muscles": ["upper_back", "lats", "biceps"],
        "camera": {"az": 60, "el": 16},
        # face down on a 45 degree incline pad, head over the top edge, legs straight behind with the feet on
        # the floor; the elbows go up and back, pause at the top
        "props": [
            {"type": "dumbbells", "hands": "both"},
            {"type": "box", "center": (0, -0.05, 0.55), "dims": (0.26, 1.4, 0.08), "rot": (-45, 0, 0)},
            {"type": "box", "center": (0, 0.2, 0.12), "dims": (0.08, 0.08, 0.24), "mat": "gear"},
            {"type": "box", "center": (0, -0.3, 0.38), "dims": (0.08, 0.08, 0.76), "mat": "gear"},
            {"type": "box", "center": (0, -0.55, 0.5), "dims": (0.08, 0.08, 1.0), "mat": "gear"},
        ],
        "hints": {"elbow": (0.4, 1.0, 1.0), "knee": (0.1, -0.2, 1.0)},
        "phases": [
            {"pose": {**_ROW2, "hands": hands(0.25, -0.26, 0.5)}, "hold": 0.25, "move": 0.45},
            {"pose": {**_ROW2, "hands": hands(0.27, -0.24, 0.72)}, "hold": 0, "move": 0.45},
            {"pose": {**_ROW2, "hands": hands(0.3, -0.12, 0.92)}, "hold": 0.45, "move": 0.5},
            {"pose": {**_ROW2, "hands": hands(0.27, -0.24, 0.72)}, "hold": 0, "move": 0.7},
        ],
    },
    "row_seated": {
        "label": "Rudern sitzend (Kabel)",
        "muscles": ["upper_back", "lats", "biceps"],
        "camera": {"az": 70, "el": 10},
        # seated at a low cable, feet on the plate, knees soft; the handle goes to the stomach, the torso stays
        # upright, shoulder blades squeeze at the end
        "props": [
            {"type": "box", "center": (0, 0.05, 0.1), "dims": (0.36, 0.5, 0.2)},
            {"type": "box", "center": (0.16, -0.9, 0.2), "dims": (0.2, 0.05, 0.4), "mat": "gear"},
            {"type": "box", "center": (-0.16, -0.9, 0.2), "dims": (0.2, 0.05, 0.4), "mat": "gear"},
            {"type": "pulley", "name": "pulley", "at": (0, -1.0, 0.32), "height": 0.4},
            {"type": "handle", "hands": "both"},
            {"type": "cable", "a": "prop:pulley", "b": "hands"},
        ],
        "hints": {"elbow": (0.4, 1.0, -0.2), "knee": (0.1, -0.3, 1.0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.05, 0.3), "rot": (14, 0, 0)}, "feet": feet(0.13, y=-0.76, z=0.3, pitch=-70), "hands": hands(0.1, -0.58, 0.62)}, "hold": 0.25, "move": 0.5},
            {"pose": {"pelvis": {"at": (0, 0.05, 0.3), "rot": (6, 0, 0)}, "feet": feet(0.13, y=-0.76, z=0.3, pitch=-70), "hands": hands(0.1, -0.38, 0.56)}, "hold": 0, "move": 0.5},
            {"pose": {"pelvis": {"at": (0, 0.05, 0.3), "rot": (-4, 0, 0)}, "chest": (-6, 0, 0), "feet": feet(0.13, y=-0.76, z=0.3, pitch=-70), "hands": hands(0.1, -0.16, 0.52)}, "hold": 0.35, "move": 0.5},
            {"pose": {"pelvis": {"at": (0, 0.05, 0.3), "rot": (6, 0, 0)}, "feet": feet(0.13, y=-0.76, z=0.3, pitch=-70), "hands": hands(0.1, -0.38, 0.56)}, "hold": 0, "move": 0.7},
        ],
    },
    "row_machine_chest": {
        "label": "Rudermaschine (Brust abgestützt)",
        "muscles": ["upper_back", "lats", "biceps"],
        "camera": {"az": 55, "el": 10},
        # seated, chest against the pad, handles forward at chest height; the elbows drive back
        "props": [
            *_MACHINE_SEAT,
            {"type": "box", "center": (0, -0.23, 1.15), "dims": (0.32, 0.1, 0.5)},
            {"type": "box", "center": (0, -0.5, 0.98), "dims": (0.08, 0.6, 0.08), "mat": "gear"},
            {"type": "box", "center": (0, -0.82, 0.55), "dims": (0.14, 0.14, 1.1), "mat": "gear"},
            {"type": "handle", "hands": "both"},
            {"type": "lever", "a": (0.42, -0.82, 1.0), "b": "wrist.L"},
            {"type": "lever", "a": (-0.42, -0.82, 1.0), "b": "wrist.R"},
        ],
        "hints": {"elbow": (0.5, 1.0, 0.0)},
        "phases": [
            {"pose": {**_SEATED, "hands": hands(0.27, -0.5, 1.0)}, "hold": 0.25, "move": 0.5},
            {"pose": {**_SEATED, "hands": hands(0.32, -0.3, 0.99)}, "hold": 0, "move": 0.5},
            {"pose": {**_SEATED, "hands": hands(0.33, -0.1, 0.97)}, "hold": 0.35, "move": 0.5},
            {"pose": {**_SEATED, "hands": hands(0.32, -0.3, 0.99)}, "hold": 0, "move": 0.8},
        ],
    },
    "curl_incline": {
        "label": "Schrägbank-Curls (Kurzhanteln)",
        "muscles": ["biceps"],
        "camera": {"az": 55, "el": 10},
        # seated against a 60 degree backrest, the arms hang behind the torso (full stretch) and the
        # elbows stay put; the wrists curl up in an arc through a middle pose
        "props": [{"type": "dumbbells", "hands": "both"}, {"type": "bench", "center": (0, 0.0, 0.4), "dims": (0.3, 1.5, 0.1), "incline": 60, "hinge_y": 0.0}],
        "hints": {"elbow": (0.1, 1.0, -0.3)},
        "phases": [
            {"pose": {**_INCL, "hands": hands(0.25, 0.2, 0.45)}, "hold": 0.3, "move": 0.55},
            {"pose": {**_INCL, "hands": hands(0.25, -0.03, 0.7)}, "hold": 0, "move": 0.5},
            {"pose": {**_INCL, "hands": hands(0.23, 0.04, 0.94)}, "hold": 0.2, "move": 0.5},
            {"pose": {**_INCL, "hands": hands(0.25, -0.03, 0.7)}, "hold": 0, "move": 0.8},
        ],
    },

    # ---- batch 3: machine curl, face pull, inverted row, rear delts ----
    "curl_machine": {
        "label": "Bizepsmaschine",
        "muscles": ["biceps"],
        "camera": {"az": 55, "el": 10},
        # seated, upper arms flat on the sloped pad (30 degrees, elbows at the lower end); only the forearms
        # move: the wrists curl up on an arc around the elbows (hence the middle poses)
        "props": [
            *_MACHINE_SEAT,
            {"type": "box", "center": (0, -0.215, 0.771), "dims": (0.34, 0.3, 0.06), "rot": (30, 0, 0)},
            {"type": "box", "center": (0, -0.4, 0.72), "dims": (0.08, 0.3, 0.06), "mat": "gear"},
            {"type": "box", "center": (0, -0.5, 0.35), "dims": (0.1, 0.1, 0.7), "mat": "gear"},
            {"type": "handle", "hands": "both"},
        ],
        "hints": {"elbow": (0.05, -0.87, -0.5), "knee": (0.1, -1.0, 0.0)},
        "phases": [
            {"pose": {**_SEATED, "feet": feet(0.22, y=-0.38, yaw=10), "hands": hands(0.2, -0.472, 0.747)}, "hold": 0.25, "move": 0.45},
            {"pose": {**_SEATED, "feet": feet(0.22, y=-0.38, yaw=10), "hands": hands(0.2, -0.492, 0.899)}, "hold": 0, "move": 0.4},
            {"pose": {**_SEATED, "feet": feet(0.22, y=-0.38, yaw=10), "hands": hands(0.2, -0.387, 1.064)}, "hold": 0, "move": 0.4},
            {"pose": {**_SEATED, "feet": feet(0.22, y=-0.38, yaw=10), "hands": hands(0.2, -0.188, 1.104)}, "hold": 0.3, "move": 0.4},
            {"pose": {**_SEATED, "feet": feet(0.22, y=-0.38, yaw=10), "hands": hands(0.2, -0.387, 1.064)}, "hold": 0, "move": 0.5},
            {"pose": {**_SEATED, "feet": feet(0.22, y=-0.38, yaw=10), "hands": hands(0.2, -0.492, 0.899)}, "hold": 0, "move": 0.5},
        ],
    },
    "face_pull": {
        "label": "Face Pulls (Kabel)",
        "muscles": ["upper_back", "delts"],
        "camera": {"az": 55, "el": 8},
        # rope at eye height; the hands go to the face with the elbows high and wide, the forearms rotate up
        "props": [{"type": "pulley", "name": "pulley", "at": (0, -0.95, 1.6)}, {"type": "handle", "rope": True}, {"type": "cable", "a": "prop:pulley", "b": "hands"}],
        "hints": {"elbow": (1.0, 0.0, 0.3)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.0, 0.95)}, "feet": feet(0.13), "hands": hands(0.12, -0.52, 1.45)}, "hold": 0.25, "move": 0.55},
            {"pose": {"pelvis": {"at": (0, 0.0, 0.95)}, "feet": feet(0.13), "hands": hands(0.2, -0.3, 1.52)}, "hold": 0, "move": 0.5},
            {"pose": {"pelvis": {"at": (0, 0.02, 0.95), "rot": (-4, 0, 0)}, "feet": feet(0.13), "hands": hands(0.22, -0.1, 1.6)}, "hold": 0.4, "move": 0.5},
            {"pose": {"pelvis": {"at": (0, 0.0, 0.95)}, "feet": feet(0.13), "hands": hands(0.2, -0.3, 1.52)}, "hold": 0, "move": 0.7},
        ],
    },
    "inverted_row": {
        "label": "Umgekehrtes Rudern",
        "muscles": ["upper_back", "lats", "biceps"],
        "camera": {"az": 72, "el": 10},
        # hanging under a bar at 98 cm, body straight, heels on the floor; the chest goes to the bar. The
        # shoulders travel on an arc around the heels (radius 1.32), hence the body angle changes with the height.
        "props": [{"type": "pullup_bar", "at": (0, 0.0, 0.98), "length": 1.2}],
        "grip": {"prop": "bar", "dx": 0.25},
        "hints": {"elbow": (0.8, 0.3, -0.5), "knee": (0.0, -1.0, 0.0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, -0.376, 0.329), "rot": (-73.5, 0, 0)}, "head": (-10, 0, 0), "feet": feet(0.1, y=-1.2, follow_body=True)}, "hold": 0.3, "move": 1.0},
            {"pose": {"pelvis": {"at": (0, -0.471, 0.538), "rot": (-58.2, 0, 0)}, "head": (-10, 0, 0), "feet": feet(0.1, y=-1.2, follow_body=True)}, "hold": 0.3, "move": 1.1},
        ],
    },
    "rear_fly": {
        "label": "Reverse Butterfly (Maschine)",
        "muscles": ["upper_back", "delts"],
        "camera": {"az": 155, "el": 12},
        # seated FACING the machine, chest against the chest pad, handles in front at shoulder height; the straight-ish arms open on a horizontal arc (radius 0.52 around the
        # shoulder) from in front of the pad to just behind the shoulder line
        "props": [
            {"type": "box", "center": (0, -0.03, 0.215), "dims": (0.4, 0.44, 0.43)},
            {"type": "box", "center": (0, -0.22, 1.1), "dims": (0.4, 0.1, 0.6)},
            {"type": "box", "center": (0, -0.34, 0.6), "dims": (0.1, 0.1, 1.2), "mat": "gear"},
            {"type": "handle", "hands": "both"},
            {"type": "lever", "a": (0.0, -0.34, 1.0), "b": "wrist.L"},
            {"type": "lever", "a": (0.0, -0.34, 1.0), "b": "wrist.R"},
        ],
        "hints": {"elbow": (0.3, 0.2, -1.0), "knee": (0.1, -1.0, 0.0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0, 0.54)}, "feet": feet(0.2, y=-0.38, yaw=10), "hands": hands(0.154, -0.509, 1.0)}, "hold": 0.2, "move": 0.45},
            {"pose": {"pelvis": {"at": (0, 0, 0.54)}, "feet": feet(0.2, y=-0.38, yaw=10), "hands": hands(0.45, -0.44, 1.0)}, "hold": 0, "move": 0.45},
            {"pose": {"pelvis": {"at": (0, 0, 0.54)}, "feet": feet(0.2, y=-0.38, yaw=10), "hands": hands(0.661, -0.21, 1.0)}, "hold": 0, "move": 0.45},
            {"pose": {"pelvis": {"at": (0, 0, 0.54)}, "feet": feet(0.2, y=-0.38, yaw=10), "hands": hands(0.708, 0.055, 1.0)}, "hold": 0.35, "move": 0.45},
            {"pose": {"pelvis": {"at": (0, 0, 0.54)}, "feet": feet(0.2, y=-0.38, yaw=10), "hands": hands(0.661, -0.21, 1.0)}, "hold": 0, "move": 0.45},
            {"pose": {"pelvis": {"at": (0, 0, 0.54)}, "feet": feet(0.2, y=-0.38, yaw=10), "hands": hands(0.45, -0.44, 1.0)}, "hold": 0, "move": 0.5},
        ],
    },
    "rear_raise_bent": {
        "label": "Vorgebeugtes Seitheben (Kurzhanteln)",
        "muscles": ["upper_back", "delts"],
        "camera": {"az": 145, "el": 18},
        # hip hinge, torso almost parallel to the floor, flat back; the arms swing up and out on an arc around
        # the shoulder (radius 0.52) to shoulder height
        "props": [{"type": "dumbbells", "hands": "both"}],
        "hints": {"elbow": (0.7, 1.0, 0.0), "knee": (0.15, -0.34, 0.94)},
        "phases": [
            {"pose": {**_HINGE, "hands": hands(0.24, -0.232, 0.5)}, "hold": 0.25, "move": 0.45},
            {"pose": {**_HINGE, "hands": hands(0.524, -0.232, 0.609)}, "hold": 0, "move": 0.4},
            {"pose": {**_HINGE, "hands": hands(0.692, -0.232, 0.872)}, "hold": 0, "move": 0.4},
            {"pose": {**_HINGE, "hands": hands(0.708, -0.232, 0.96)}, "hold": 0.35, "move": 0.4},
            {"pose": {**_HINGE, "hands": hands(0.692, -0.232, 0.872)}, "hold": 0, "move": 0.5},
            {"pose": {**_HINGE, "hands": hands(0.524, -0.232, 0.609)}, "hold": 0, "move": 0.5},
        ],
    },

    # ---- batch 4: band pull-apart, wrist curl, holds, crunch ----
    "pull_apart": {
        "label": "Band Pull-Aparts",
        "muscles": ["upper_back", "delts"],
        "camera": {"az": 25, "el": 8},
        # arms straight in front of the chest at shoulder height, the band opens on a horizontal arc around
        # the shoulders (radius 0.52) until the arms form a T, shoulder blades together
        "props": [{"type": "handle", "hands": "both"}, {"type": "band", "a": "wrist.L", "b": "wrist.R"}],
        "hints": {"elbow": (0.3, 0.2, -1.0)},
        "phases": [
            {"pose": {**_STAND, "hands": hands(0.118, -0.505, 1.41)}, "hold": 0.25, "move": 0.5},
            {"pose": {**_STAND, "hands": hands(0.45, -0.44, 1.41)}, "hold": 0, "move": 0.45},
            {"pose": {**_STAND, "hands": hands(0.64, -0.25, 1.41)}, "hold": 0, "move": 0.45},
            {"pose": {**_STAND, "hands": hands(0.71, 0.01, 1.41)}, "hold": 0.35, "move": 0.45},
            {"pose": {**_STAND, "hands": hands(0.64, -0.25, 1.41)}, "hold": 0, "move": 0.5},
            {"pose": {**_STAND, "hands": hands(0.45, -0.44, 1.41)}, "hold": 0, "move": 0.5},
        ],
    },
    "wrist_curl": {
        "label": "Handgelenkcurls (Kurzhantel)",
        "muscles": ["forearms"],
        "camera": {"az": 60, "el": 12},
        # kneeling at a bench, forearms flat on it, the hands hang over the edge. The rig has no wrist joint:
        # the small curl is shown by the forearms lifting a few degrees at the wrist end (compromise)
        "props": [{"type": "dumbbells", "hands": "both"}, {"type": "box", "center": (0, -0.45, 0.22), "dims": (0.56, 0.55, 0.44)}],
        "hints": {"elbow": (0.2, -0.87, -0.5), "knee": (0.1, -1.0, 0.0)},
        "phases": [
            {"pose": {**_KNEEL, "hands": hands(0.2, -0.72, 0.5)}, "hold": 0.25, "move": 0.7},
            {"pose": {**_KNEEL, "hands": hands(0.2, -0.7, 0.62)}, "hold": 0.3, "move": 0.8},
        ],
    },
    "farmer_hold": {
        "label": "Farmer Hold (Kurzhanteln)",
        "muscles": ["forearms", "upper_back"],
        "camera": {"az": 35, "el": 8},
        # heavy dumbbells at the sides, tall posture, shoulders down; a hold with a breath of movement
        "props": [{"type": "dumbbells", "hands": "both", "size": 1.3}],
        "phases": [
            {"pose": {**_STAND, "chest": (-1, 0, 0), "hang_arms": {"dx": 0.27}}, "hold": 2.2, "move": 0.9},
            {"pose": {"pelvis": {"at": (0, 0, 0.945)}, "feet": feet(0.12), "chest": (-3, 0, 0), "head": (-2, 0, 0), "hang_arms": {"dx": 0.27}}, "hold": 1.6, "move": 0.9},
        ],
    },
    "dead_hang": {
        "label": "Dead Hang",
        "muscles": ["forearms", "lats"],
        "camera": {"az": 35, "el": 6},
        "props": [{"type": "pullup_bar", "at": (0, -0.03, 2.2), "length": 1.4}],
        "grip": {"prop": "bar", "dx": 0.3},
        "hints": {"elbow": (1.0, -0.3, 0.0)},
        # relaxed hang, then the shoulders switch on slightly (body rises about 3 cm), hold, let go
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.02, 1.205)}, "chest": (-3, 0, 0), "feet": feet(0.1, y=0.1, z=0.375, follow_body=True)}, "hold": 1.8, "move": 0.5},
            {"pose": {"pelvis": {"at": (0, 0.02, 1.235)}, "chest": (-6, 0, 0), "feet": feet(0.1, y=0.1, z=0.405, follow_body=True)}, "hold": 1.4, "move": 0.6},
        ],
    },
    "crunch": {
        "label": "Crunches",
        "muscles": ["abs"],
        "camera": {"az": 70, "el": 12},
        # on the back, knees bent, feet on the floor, fingertips at the temples; only head and shoulder blades
        # curl off the floor, the lower back stays down
        "props": [],
        "hints": {"elbow": (1.0, 0.0, 0.0)},
        "phases": [
            {"pose": {**_LIE, "hands": _lie_hands(0, 0)}, "hold": 0.3, "move": 0.8},
            {"pose": {**_LIE, "spine": (12, 0, 0), "chest": (32, 0, 0), "neck": (8, 0, 0), "hands": _lie_hands(12, 32)}, "hold": 0.4, "move": 0.9},
        ],
    },

    # ---- batch 5: core ----
    "leg_raise_hanging": {
        "label": "Beinheben hängend",
        "muscles": ["abs", "core", "forearms"],
        "camera": {"az": 72, "el": 8},
        # hanging from the bar, legs nearly straight swing up on an arc around the hips (radius 0.81); the
        # pelvis curls up (posterior tilt) while the torso stays hanging
        "props": [{"type": "pullup_bar", "at": (0, -0.03, 2.2), "length": 1.4}],
        "grip": {"prop": "bar", "dx": 0.3},
        "hints": {"elbow": (1.0, -0.3, 0.0), "knee": (0.15, -1.0, 0.0)},
        "phases": [
            _hang_leg(0, 0, 0, 0.3, 0.55),
            _hang_leg(30, -6, 5, 0, 0.35),
            _hang_leg(60, -13, 12, 0, 0.35),
            _hang_leg(100, -22, 20, 0.35, 0.35),
            _hang_leg(60, -13, 12, 0, 0.5),
            _hang_leg(30, -6, 5, 0, 0.5),
        ],
    },
    "leg_raise_lying": {
        "label": "Beinheben liegend",
        "muscles": ["abs", "core"],
        "camera": {"az": 80, "el": 10},
        # on the back, hands flat beside the hips, legs straight: from just above the floor (never resting) up
        # to vertical on an arc around the hips (radius 0.83), pause at the top
        "props": [],
        "hints": {"knee": (0.15, -1.0, 0.0), "elbow": (0.3, -1.0, 0.0)},
        "phases": [
            _lie_leg(8, 0.3, 0.55),
            _lie_leg(30, 0, 0.35),
            _lie_leg(60, 0, 0.35),
            _lie_leg(90, 0.35, 0.4),
            _lie_leg(60, 0, 0.5),
            _lie_leg(30, 0, 0.55),
        ],
    },
    "cable_crunch": {
        "label": "Cable Crunch",
        "muscles": ["abs", "core"],
        "camera": {"az": 70, "el": 10},
        # kneeling upright, rope held at the forehead; the spine curls forward (sternum towards the pelvis)
        # while the hips stay still
        "props": [
            {"type": "pulley", "name": "pulley", "at": (0, -0.85, 2.1)},
            {"type": "handle", "rope": True},
            {"type": "cable", "a": "prop:pulley", "b": "hands"},
        ],
        "hints": {"elbow": (0.5, -0.7, -0.3), "knee": (0.1, -1.0, 0.0)},
        "phases": [
            {"pose": _crunch_pose(0, 0, 0), "hold": 0.3, "move": 0.5},
            {"pose": _crunch_pose(16, 18, 4), "hold": 0, "move": 0.45},
            {"pose": _crunch_pose(35, 40, 10), "hold": 0.45, "move": 0.45},
            {"pose": _crunch_pose(16, 18, 4), "hold": 0, "move": 0.6},
        ],
    },
    "pallof": {
        "label": "Pallof Press",
        "muscles": ["core", "abs"],
        "camera": {"az": 310, "el": 10},
        # side-on to a band anchored at chest height on the left; the hands press straight forward and the
        # torso resists the pull (no rotation); hold at the end
        "props": [
            {"type": "pulley", "name": "pulley", "at": (0.9, -0.2, 1.3)},
            {"type": "handle", "hands": "both"},
            {"type": "band", "a": "prop:pulley", "b": "hands"},
        ],
        "hints": {"elbow": (0.3, 0.2, -1.0)},
        "phases": [
            {"pose": {**_STAND, "feet": feet(0.14), "hands": hands(0.04, -0.2, 1.28)}, "hold": 0.3, "move": 0.5},
            {"pose": {**_STAND, "feet": feet(0.14), "hands": hands(0.04, -0.36, 1.31)}, "hold": 0, "move": 0.4},
            {"pose": {**_STAND, "feet": feet(0.14), "hands": hands(0.04, -0.5, 1.34)}, "hold": 0.8, "move": 0.5},
            {"pose": {**_STAND, "feet": feet(0.14), "hands": hands(0.04, -0.36, 1.31)}, "hold": 0, "move": 0.6},
        ],
    },
    "dead_bug": {
        "label": "Dead Bug",
        "muscles": ["abs", "core"],
        "camera": {"az": 75, "el": 25},
        # on the back, arms to the ceiling, knees over the hips with the shins parallel to the floor; the
        # opposite arm goes overhead while the other leg extends, both just above the floor (arcs through
        # middle poses); then the other pair
        "props": [],
        "hints": {"knee": (0.15, -1.0, 0.0), "elbow": (0.2, 1.0, 0.0)},
        "phases": [
            {"pose": _bug(None), "hold": 0.3, "move": 0.5},
            {"pose": _bug("RL", 0.5), "hold": 0, "move": 0.45},
            {"pose": _bug("RL", 1.0), "hold": 0.35, "move": 0.45},
            {"pose": _bug("RL", 0.5), "hold": 0, "move": 0.5},
            {"pose": _bug(None), "hold": 0.15, "move": 0.5},
            {"pose": _bug("LR", 0.5), "hold": 0, "move": 0.45},
            {"pose": _bug("LR", 1.0), "hold": 0.35, "move": 0.45},
            {"pose": _bug("LR", 0.5), "hold": 0, "move": 0.5},
        ],
    },

    # ---- batch 6: dragon flag ----
    "dragon_flag": {
        "label": "Dragon Flag",
        "muscles": ["abs", "core", "lats"],
        "camera": {"az": 100, "el": 10},
        # lying on a bench with only the upper back on it, hands holding the bench behind the head; the body
        # stays one straight plank and pivots at the shoulders from vertical down to just above the bench,
        # the neck tucks so the head stays on the pad. Slow lowering.
        "props": [{"type": "box", "center": (0, 0.45, 0.22), "dims": (0.3, 0.9, 0.44)}],
        "hints": {"elbow": (1.0, -0.2, 0.3), "knee": (0.15, -1.0, 0.0)},
        "phases": [
            {"pose": _flag(88), "hold": 0.7, "move": 1.2},
            {"pose": _flag(55), "hold": 0, "move": 1.1},
            {"pose": _flag(25), "hold": 0, "move": 0.9},
            {"pose": _flag(8), "hold": 0.4, "move": 0.7},
            {"pose": _flag(25), "hold": 0, "move": 0.5},
            {"pose": _flag(55), "hold": 0, "move": 0.6},
        ],
    },
    "dragon_flag_tuck": {
        "label": "Dragon Flag (Tuck)",
        "muscles": ["abs", "core"],
        "camera": {"az": 100, "el": 10},
        # as the dragon flag, but the knees are bent about 90 degrees (thighs in line with the torso, hips
        # extended), which shortens the lever
        "props": [{"type": "box", "center": (0, 0.45, 0.22), "dims": (0.3, 0.9, 0.44)}],
        "hints": {"elbow": (1.0, -0.2, 0.3), "knee": (0.15, -1.0, 0.0)},
        "phases": [
            {"pose": _flag(88, True), "hold": 0.7, "move": 1.1},
            {"pose": _flag(55, True), "hold": 0, "move": 1.0},
            {"pose": _flag(25, True), "hold": 0, "move": 0.8},
            {"pose": _flag(10, True), "hold": 0.4, "move": 0.7},
            {"pose": _flag(25, True), "hold": 0, "move": 0.5},
            {"pose": _flag(55, True), "hold": 0, "move": 0.6},
        ],
    },
    # ---- equipment variants (12/2026) ----
    "curl_barbell": {
        "label": "Bizepscurl (Langhantel)",
        "muscles": ["biceps"],
        "camera": {"az": 55, "el": 8},
        "props": [{"type": "barbell", "length": 1.4}],
        "grip": {"prop": "bar", "dx": 0.2},
        "phases": [
            {"pose": {**_STAND, "bar": (0, -0.12, 0.86)}, "hold": 0.25, "move": 1.0},
            {"pose": {**_STAND, "bar": (0, -0.17, 1.32)}, "hold": 0.15, "move": 1.1},
        ],
    },
    "curl_cable": {
        "label": "Bizepscurl am Kabel",
        "muscles": ["biceps"],
        "camera": {"az": 55, "el": 8},
        # facing a low pulley, straight bar handle
        "props": [{"type": "pulley", "name": "pulley", "at": (0, -0.55, 0.2), "height": 0.4}, {"type": "handle", "hands": "both"}, {"type": "cable", "a": "prop:pulley", "b": "hands"}],
        "phases": [
            {"pose": {**_STAND, "hands": hands(0.17, -0.02, 0.875)}, "hold": 0.25, "move": 1.0},
            {"pose": {**_STAND, "hands": hands(0.17, -0.14, 1.34)}, "hold": 0.15, "move": 1.1},
        ],
    },
    "curl_band": {
        "label": "Bizepscurl mit Band",
        "muscles": ["biceps"],
        "camera": {"az": 55, "el": 8},
        # standing on the band, one handle per hand
        "props": [{"type": "handle", "hands": "both"}, {"type": "band", "a": (0.12, -0.05, 0.03), "b": "wrist.L"}, {"type": "band", "a": (-0.12, -0.05, 0.03), "b": "wrist.R"}],
        "phases": [
            {"pose": {**_STAND, "hands": hands(0.2, 0.0, 0.875)}, "hold": 0.25, "move": 1.0},
            {"pose": {**_STAND, "hands": hands(0.2, -0.13, 1.34)}, "hold": 0.15, "move": 1.1},
        ],
    },
    "row_seated_band": {
        "label": "Rudern mit Band (sitzend)",
        "muscles": ["upper_back", "lats", "biceps"],
        "camera": {"az": 70, "el": 10},
        # sitting on the floor, legs almost straight, heels down; the band loops around both feet
        "props": [
            {"type": "handle", "hands": "both"},
            {"type": "band", "a": "ankle.L", "b": "wrist.L"},
            {"type": "band", "a": "ankle.R", "b": "wrist.R"},
        ],
        "hints": {"elbow": (0.4, 1.0, -0.2), "knee": (0.1, -0.3, 1.0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.05, 0.14), "rot": (14, 0, 0)}, "feet": feet(0.13, y=-0.74, z=0.09, pitch=-60), "hands": hands(0.1, -0.58, 0.46)}, "hold": 0.25, "move": 0.5},
            {"pose": {"pelvis": {"at": (0, 0.05, 0.14), "rot": (6, 0, 0)}, "feet": feet(0.13, y=-0.74, z=0.09, pitch=-60), "hands": hands(0.1, -0.38, 0.4)}, "hold": 0, "move": 0.5},
            {"pose": {"pelvis": {"at": (0, 0.05, 0.14), "rot": (-4, 0, 0)}, "chest": (-6, 0, 0), "feet": feet(0.13, y=-0.74, z=0.09, pitch=-60), "hands": hands(0.1, -0.16, 0.36)}, "hold": 0.35, "move": 0.5},
            {"pose": {"pelvis": {"at": (0, 0.05, 0.14), "rot": (6, 0, 0)}, "feet": feet(0.13, y=-0.74, z=0.09, pitch=-60), "hands": hands(0.1, -0.38, 0.4)}, "hold": 0, "move": 0.7},
        ],
    },
}
