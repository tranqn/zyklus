"""3D exercises: Legs and hips. One entry per pattern name of tools/anim (same keys)."""
import math

from .common import ANKLE, feet, hands  # noqa: F401


def carry(pel, lean, rest, spine=0, chest=0):
    """World (y, z) of a point carried by the torso. pel = (y, z) of the pelvis bone head, lean = pelvis
    tilt forward in degrees (rx), rest = (y, z) of the point at rest, spine/chest = local flex (degrees).
    Sagittal only: use it to place hands on things that ride on the chest or hips."""
    def rot(p, piv, deg):
        a = math.radians(deg)
        dy, dz = p[0] - piv[0], p[1] - piv[1]
        return (piv[0] + dy * math.cos(a) - dz * math.sin(a), piv[1] + dy * math.sin(a) + dz * math.cos(a))
    p = rest
    for piv, deg in (((0, 1.24), chest), ((0, 1.06), spine), ((0, 0.95), lean)):
        p = rot(p, piv, deg)
    return (round(p[0] + pel[0], 4), round(p[1] + pel[1] - 0.95, 4))


def on_chest(pel, lean, x, y, z, spine=0, chest=0):
    """Both wrists at the rest-frame point (+-x, y, z) of the chest, carried along with the torso."""
    return hands(x, *carry(pel, lean, (y, z), spine, chest))


def kb_pose(pel, lean, spine=0):
    """Goblet kettlebell: both wrists at the horns on the sternum, the bell (a ball prop named 'kb') centred below them."""
    y, z = carry(pel, lean, (-0.2, 1.2), spine)
    return {"hands": hands(0.06, y, z), "move": {"kb": (0, round(y - 0.01, 4), round(z - 0.11, 4))}}


def arms_fwd(pel, lean, spine=0, x=0.14, reach=0.5, drop=0.02):
    """Straight arms held out in front, level with the shoulders (counterweight)."""
    y, z = carry(pel, lean, (0.01, 1.41), spine)
    return hands(x, y - reach, z - drop)


def pin(target, rest, lean, spine=0, chest=0):
    """Pelvis (y, z) that puts the torso point `rest` (y, z at rest) at the world point `target`."""
    y, z = carry((0, 0.95), lean, rest, spine, chest)
    return (round(target[0] - y, 4), round(target[1] - z + 0.95, 4))


HANG = {"hang_arms": {"dx": 0.25}}


def foot(x, y, z, **kw):
    """One foot as a dict (use for feet that are not mirrored)."""
    return {"at": (x, y, z), **kw}


def toes_foot(x, toe_y, pitch, z0=0.0):
    """A foot on the ball of the foot (heel lifted by `pitch` degrees), toe tip at (x, toe_y) on the floor."""
    a = math.radians(18 + pitch)
    return {"at": (x, round(toe_y + 0.18 * math.cos(a), 4), round(z0 + 0.035 + 0.18 * math.sin(a), 4)), "pitch": pitch}


def toe_feet(x, toe_y, pitch, z0=0.0, yaw=0, **kw):
    """Both feet standing on the ball of the foot: heel lifted by `pitch` degrees (0 = flat), toe tip on
    the surface at height z0. The ankle follows from the foot length (0.18 m, 18 degrees rest slope)."""
    a = math.radians(18 + pitch)
    return feet(x, y=round(toe_y + 0.18 * math.cos(a), 4), z=round(z0 + 0.025 + 0.18 * math.sin(a), 4), yaw=yaw, pitch=pitch, **kw)


def vdb(y=-0.19, z=1.28, mat="plate"):
    """A dumbbell held upright in front of the chest (goblet): three blocks riding on the chest bone."""
    return [
        {"type": "pad", "bone": "chest", "at": (0, y, z), "dims": (0.03, 0.03, 0.12), "mat": "gear"},
        {"type": "pad", "bone": "chest", "at": (0, y, z + 0.085), "dims": (0.1, 0.1, 0.07), "mat": mat},
        {"type": "pad", "bone": "chest", "at": (0, y, z - 0.085), "dims": (0.1, 0.1, 0.07), "mat": mat},
    ]

def _hack(slide):
    """Hack squat pose: the pelvis slides `slide` metres down the rail (25 degrees back from vertical)."""
    y, z = 0.03 - 0.4226 * slide, 0.9 - 0.9063 * slide
    return {"pelvis": {"at": (0, y, z), "rot": (-25, 0, 0)}, "head": (14, 0, 0), "feet": feet(0.16, y=-0.27, z=0.135, yaw=18),
            "hands": hands(0.29, *carry((y, z), -25, (0.0, 0.93)))}


def _press(d):
    """Leg press pose: hips fixed on the reclined seat, the ankles slide along the leg line (hip to ankle distance d)."""
    pel = (0.55, 0.42)
    hy, hz = pel[0] - 0.024, pel[1] - 0.018
    ay, az = hy - d * 0.766, hz + d * 0.643
    return {"pelvis": {"at": (0, *pel), "rot": (-52, 0, 0)}, "neck": (28, 0, 0), "head": (8, 0, 0),
            "feet": feet(0.15, y=round(ay, 4), z=round(az, 4), pitch=-130),
            "hands": hands(0.29, *carry(pel, -52, (0.0, 0.93)))}


def _thrust(lean):
    """Hip thrust: shoulder blades stay on the bench edge, the pelvis drops/rises around them (lean = pelvis tilt)."""
    S = (0.5, 0.5)
    pel = pin(S, (0.01, 1.41), lean)
    return {"pelvis": {"at": (0, *pel), "rot": (lean, 0, 0)}, "neck": (14, 0, 0), "head": (6, 0, 0),
            "feet": feet(0.13, y=-0.33, yaw=8),
            "hands": hands(0.4, *carry(pel, lean, (-0.14, 0.95)))}


def _bridge(k, ay=-0.36):
    """Glute bridge: the shoulder blades stay on the floor (k = 0 flat, 1 hips up; the lumbar spine bends)."""
    lean, sp, ch = -90 - 32 * k, 20 * k, 12 * k
    S0 = carry((0.0, 0.12), -90, (0.01, 1.41))  # shoulder joint when lying flat
    pel = pin(S0, (0.01, 1.41), lean, sp, ch)
    return {"pelvis": {"at": (0, *pel), "rot": (lean, 0, 0)}, "spine": (sp, 0, 0), "chest": (ch, 0, 0), "neck": (8, 0, 0),
            "feet": feet(0.12, y=ay, z=0.085 if ay > -0.5 else 0.075, yaw=6, pitch=0 if ay > -0.5 else -30), "hands": hands(0.27, S0[0] - 0.52, 0.04), "hands_flat": True}


def _bridge_single(k):
    """Single-leg glute bridge: the left foot pushes, the right leg stays straight in line with the left thigh
    (knees level), so it rises with the hips. Thigh 0.42 + shin 0.415 m; the knee comes from the two-bone IK."""
    p = _bridge(k)
    pel, lean = p["pelvis"]["at"][1:], p["pelvis"]["rot"][0]
    hy, hz = carry(pel, lean, (0, 0.92))
    ay, az = -0.36, 0.085
    d = math.hypot(ay - hy, az - hz)
    ang = math.atan2(az - hz, ay - hy) - math.acos((0.42 ** 2 + d * d - 0.415 ** 2) / (2 * 0.42 * d))
    uy, uz = math.cos(ang), math.sin(ang)
    p["feet"] = {"L": {"at": (0.1, ay, az), "yaw": 6},
                 "R": {"at": (-0.1, round(hy + 0.835 * uy, 4), round(hz + 0.835 * uz, 4)), "follow_body": False,
                       "pitch": round(-math.degrees(math.atan2(uz, -uy)))}}
    return p


def _bulg(k, extra=None):
    """Bulgarian split squat, k = 0 standing, 1 bottom. Rear foot (R) instep on the bench, front foot (L) on the floor."""
    extra = extra or {}
    pel = (0, -0.15 + 0.13 * k, 0.83 - 0.3 * k)
    lean = 6 + 6 * k
    return {"pelvis": {"at": pel, "rot": (lean, 0, 0)}, "neck": (-6, 0, 0), "head": (-4, 0, 0),
            "feet": {"L": foot(0.1, -0.42, 0.085, yaw=6), "R": foot(-0.1, 0.5, 0.52, pitch=150)}, **extra}


def _lunge(side, phase, rev=False, arms="db"):
    """One phase of a lunge cycle. side = +1 (left leg works) or -1; phase: 0 stand, 1 step out, 2 bottom, 3 step back.
    Forward: the working foot steps ahead, the other foot stays. Reverse: the working foot steps back, the other stays."""
    w, o = ("L", "R") if side > 0 else ("R", "L")
    xw, xo = 0.1 * side, -0.1 * side
    stand = {"L": foot(0.1, 0, 0.085), "R": foot(-0.1, 0, 0.085)}
    if phase == 0:
        pel, lean, fw = (0, 0, 0.95), 2, stand[w]
        fo = stand[o]
    elif not rev:
        fo = toes_foot(xo, -0.04, 45 if phase == 2 else 24)
        fw = {1: foot(xw, -0.42, 0.22, pitch=12), 2: foot(xw, -0.72, 0.085), 3: foot(xw, -0.45, 0.2, pitch=12)}[phase]
        pel, lean = {1: ((0, -0.05, 0.9), 4), 2: ((0, -0.34, 0.55), 6), 3: ((0, -0.14, 0.8), 4)}[phase]
    else:
        fo = stand[o]
        fw = {1: toes_foot(xw, 0.3, 20), 2: toes_foot(xw, 0.7, 45), 3: toes_foot(xw, 0.32, 20)}[phase]
        pel, lean = {1: ((0, 0.1, 0.9), 3), 2: ((0, 0.36, 0.55), 6), 3: ((0, 0.14, 0.8), 4)}[phase]
    pose = {"pelvis": {"at": pel, "rot": (lean, 0, 0)}, "neck": (-4, 0, 0), "head": (-3, 0, 0), "feet": {w: fw, o: fo}}
    if arms == "db":
        pose["hang_arms"] = {"dx": 0.25}
    if arms == "hips":
        pose["hands"] = hands(0.25, *carry(pel[1:], lean, (0.0, 1.02)))
    return pose


def _lunges(rev, arms):
    seq = []
    for side in (1, -1):
        for ph, (hold, move) in enumerate(((0.2, 0.5), (0, 0.5), (0.25, 0.55), (0, 0.55))):
            seq.append({"pose": _lunge(side, ph, rev, arms), "hold": hold, "move": move})
    return seq


def _step(ph):
    """Step-up onto a 40 cm box: 0 start, 1 pushing, 2 top (standing on the box, other knee lifted)."""
    pose = {
        0: {"pelvis": {"at": (0, -0.14, 0.88), "rot": (8, 0, 0)}, "feet": {"L": foot(0.1, -0.42, 0.485, yaw=4), "R": foot(-0.1, 0.0, 0.085)}},
        1: {"pelvis": {"at": (0, -0.3, 1.0), "rot": (5, 0, 0)}, "feet": {"L": foot(0.1, -0.42, 0.485, yaw=4), "R": foot(-0.1, -0.22, 0.3, pitch=20)}},
        2: {"pelvis": {"at": (0, -0.42, 1.31), "rot": (0, 0, 0)}, "feet": {"L": foot(0.1, -0.42, 0.485, yaw=4), "R": foot(-0.1, -0.5, 0.66, pitch=25)}},
    }[ph]
    return {**pose, **HANG}


def _seat(thigh_pad=False):
    """Machine seat with a back pad for the seated leg exercises (pelvis at (0, 0, 0.58))."""
    p = [{"type": "box", "center": (0, 0.0, 0.225), "dims": (0.45, 0.5, 0.45)},
         {"type": "box", "center": (0, 0.2, 0.98), "dims": (0.4, 0.08, 0.7)}]
    if thigh_pad:
        p.append({"type": "box", "center": (0, -0.2, 0.7), "dims": (0.35, 0.25, 0.1)})
    return p


def _seated(ankle, thigh_pad=False):
    return {"pelvis": {"at": (0, 0, 0.58)}, "head": (-3, 0, 0), "feet": feet(0.11, y=ankle[0], z=ankle[1], yaw=4),
            "hands": hands(0.25, -0.15, 0.7)}


def _prone_curl(ay, az):
    """Lying leg curl on a bench: pelvis face down on the pad, ankles at (ay, az)."""
    return {"pelvis": {"at": (0, 0, 0.55), "rot": (90, 0, 0)}, "neck": (-25, 0, 0), "head": (-10, 0, 0),
            "feet": feet(0.1, y=ay, z=az, follow_body=True, pitch=72), "hands": hands(0.2, -0.88, 0.52)}


def _floor_curl(ay, az):
    """Prone leg curl on the floor, hands stacked under the forehead."""
    return {"pelvis": {"at": (0, 0, 0.135), "rot": (90, 0, 0)}, "neck": (-20, 0, 0), "head": (-8, 0, 0),
            "feet": feet(0.1, y=ay, z=az, follow_body=True, pitch=72), "hands": hands(0.07, -0.74, 0.2)}


def _calf(pitch, step, single=None, hold=None):
    """Calf raise on a step edge of height `step`: heel dropped (pitch < 0) or raised. single = None (both feet),
    'L'/'R' = one-legged (the other leg bends behind). hold = what the free hands do."""
    a = math.radians(18 + pitch)
    ay, az = -0.12 + 0.18 * math.cos(a), step + 0.035 + 0.18 * math.sin(a)
    pz = az + 0.84
    if single is None:
        return {"pelvis": {"at": (0, ay - 0.03, pz)}, "head": (-3, 0, 0), "feet": toe_feet(0.11, -0.12, pitch, z0=step - 0.01), "hands": hands(0.25, 0.0, pz + 0.46 - 0.5)}
    pose = {"pelvis": {"at": (0.03, ay - 0.01, pz)}, "head": (-3, 0, 0),
            "feet": {"L": toes_foot(0.12, -0.12, pitch, z0=step - 0.01), "R": foot(-0.04, 0.34, step + 0.4, pitch=20)},
            "hands": {"L": (0.24, 0.0, pz + 0.46 - 0.535), "R": (-0.46, -0.05, 1.25)}}
    return pose


def _sissy(k):
    """Sissy squat: heels up, knees travel far forward, torso leans back; the left hand holds a post."""
    top = {"p": (0.03, 1.0), "lean": 0, "pitch": 25}
    bot = {"p": (0.12, 0.78), "lean": -40, "pitch": 55}
    d = bot if k else top
    p, lean, pitch = d["p"], d["lean"], d["pitch"]
    a = math.radians(18 + pitch)
    ay, az = -0.1 + 0.18 * math.cos(a), 0.035 + 0.18 * math.sin(a)
    return {"pelvis": {"at": (0, *p), "rot": (lean, 0, 0)}, "head": (-4 + 8 * k, 0, 0),
            "feet": {"L": foot(0.11, ay, az, pitch=pitch), "R": foot(-0.11, ay, az, pitch=pitch)},
            "hands": {"R": (-0.4, 0.1, 1.2), "L": (0.06, *carry(p, lean, (-0.2, 1.3)))}}


def _spanish(k):
    """Spanish squat: shins stay vertical, the hips sit back against the band (k = 0 high, 1 held low)."""
    p, lean = ((0.0, 0.12, 0.9), 8) if not k else ((0.0, 0.4, 0.55), 22)
    h = on_chest(p[1:], lean, 0.07, -0.2, 1.3) if not k else arms_fwd(p[1:], lean, x=0.12, reach=0.45)
    return {"pelvis": {"at": p, "rot": (lean, 0, 0)}, "head": (-3 - 5 * k, 0, 0), "feet": feet(0.12, yaw=8), "hands": h}


def _nordic(th):
    """Nordic curl: knees on the mat, ankles fixed under a pad; the body tips forward as one board around the knees."""
    a = math.radians(th)
    hy, hz = -0.42 * math.sin(a), 0.08 + 0.42 * math.cos(a)
    pel = (round(hy - 0.03 * math.sin(a), 4), round(hz + 0.03 * math.cos(a), 4))
    if th < 45:
        h = on_chest(pel, th, 0.06, -0.2, 1.3)
    else:
        h = hands(0.22, -0.98, 0.065)
    return {"pelvis": {"at": (0, *pel), "rot": (th, 0, 0)}, "head": (-4, 0, 0),
            "feet": feet(0.1, y=0.415, z=0.085, pitch=160), "hands": h, "hands_flat": th >= 31}


def _abd(k):
    """Seated hip abduction seen from the front: knees open from 12 to 44 degrees."""
    a = math.radians(12 + 32 * k)
    return {"pelvis": {"at": (0, 0, 0.58)}, "head": (-3, 0, 0),
            "feet": feet(0.2 + 0.1 * k, y=-0.4, z=0.085, yaw=8), "hands": hands(0.25, -0.12, 0.75)}


def _pistol(k, box=False):
    """Pistol squat on the left leg, the right leg stays straight out in front, arms forward for balance."""
    if k == 0:
        pel, lean, free = (0.04, 0.02, 0.95), 4, (-0.03, -0.62, 0.52)
    elif box:
        pel, lean, free = (0.04, 0.26, 0.55), 34, (-0.03, -0.55, 0.56)
    else:
        pel, lean, free = (0.04, 0.2, 0.5), 40, (-0.03, -0.62, 0.5)
    y, z = carry(pel[1:], lean, (0.01, 1.41))
    ay = -0.25 if k else -0.2
    hnd = {"L": (0.12, y - 0.48, z - 0.03), "R": (-0.06, y - 0.48, z - 0.03)}
    return {"pelvis": {"at": pel, "rot": (lean, 0, 0)}, "neck": (-10 * k, 0, 0), "head": (-6 * k, 0, 0),
            "feet": {"L": foot(0.1, 0.0, 0.085, yaw=6), "R": foot(*free)}, "hands": hnd}


def _kneel_hinge(th):
    """Kneeling hip hinge: knees stay on the mat, the hips travel back and the torso tips forward."""
    a = math.radians(th * 20 / 74)
    hy, hz = 0.42 * math.sin(a), 0.08 + 0.42 * math.cos(a)
    t = math.radians(th)
    pel = (round(hy - 0.03 * math.sin(t), 4), round(hz + 0.03 * math.cos(t), 4))
    return {"pelvis": {"at": (0, *pel), "rot": (th, 0, 0)}, "neck": (-th * 0.2, 0, 0), "head": (-3, 0, 0),
            "feet": feet(0.1, y=0.415, z=0.085, pitch=160), "hands": on_chest(pel, th, 0.07, -0.2, 1.3)}


def _kick(k):
    """Cable kickback: standing on the right leg, the left leg drives back; hands hold the cable column."""
    pel, lean = (-0.02, 0.0, 0.93), 18
    ank = (0.1, -0.3, 0.45) if not k else (0.1, 0.42, 0.22)
    return {"pelvis": {"at": pel, "rot": (lean, 0, 0)}, "neck": (-12, 0, 0), "head": (-6, 0, 0),
            "feet": {"R": foot(-0.1, 0.0, 0.085, yaw=4), "L": foot(*ank, pitch=20 if k else 0)}, "hands": hands(0.15, -0.63, 1.15)}


def _clam(k, sd=14):
    """Clamshell on the left side (face towards +X): knees 90 degrees, heels stacked; the top (right) knee opens upward."""
    top = {"knee.R": (0.5, -1, 0)} if not k else {"knee.R": (-0.8, -1, 0)}
    return {"pelvis": {"at": (0, 0, 0.185), "rot": (-90, 90, 0)}, "spine": (0, sd, 22), "chest": (0, sd, 22), "neck": (0, -sd, 0),
            "feet": {"L": foot(0.0, -0.61, 0.09, yaw=90), "R": foot(0.0, -0.61, 0.19, yaw=-90)},
            "hands": {"L": (0.0, 0.75, 0.08), "R": (0.12, 0.1, 0.36)},
            "hints": {"knee.L": (0, -1, 0), "elbow.L": (0, 1, 0), "elbow.R": (-1, 0.5, 0), **top}}


EXERCISES = {
    "squat": {
        "label": "Kniebeuge (Langhantel)",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 52, "el": 8},
        "props": [{"type": "barbell", "bone": "chest", "at": (0, 0.075, 1.45)}],
        "grip": {"prop": "bar", "dx": 0.42},
        # elbows point down and back while the hands hold the bar; knees track over the toes
        "hints": {"elbow": (0.4, 0.6, -0.8), "knee": (0.32, -1, 0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0, 0.95)}, "head": (-4, 0, 0), "feet": feet(0.17, yaw=14)}, "hold": 0.4, "move": 1.2},
            {"pose": {"pelvis": {"at": (0, 0.2, 0.53), "rot": (36, 0, 0)}, "spine": (4, 0, 0), "neck": (-12, 0, 0), "head": (-14, 0, 0), "feet": feet(0.17, yaw=14)}, "hold": 0.15, "move": 1.0},
        ],
    },
    "hinge": {
        "label": "Rumänisches Kreuzheben",
        "muscles": ["hamstrings", "glutes"],
        "camera": {"az": 68, "el": 10},
        "props": [{"type": "barbell"}],
        # straight arms hang from the shoulders and carry the bar (it follows the hands)
        "grip": {"prop": "bar", "dx": 0.24, "hang": True},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0, 0.95)}, "feet": feet(0.12), "hang_arms": {"dx": 0.22}}, "hold": 0.3, "move": 1.4},
            {"pose": {"pelvis": {"at": (0, 0.2, 0.87), "rot": (80, 0, 0)}, "neck": (-6, 0, 0), "head": (-6, 0, 0), "feet": feet(0.12), "hang_arms": {"dx": 0.22}}, "hold": 0.2, "move": 1.1},
        ],
    },
    "squat_goblet": {
        "label": "Goblet Squat (Kurzhantel)",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 50, "el": 8},
        "props": vdb(),
        # elbows point down between the knees, which track over the toes
        "hints": {"elbow": (0.6, -0.1, -1), "knee": (0.32, -1, 0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0, 0.95)}, "head": (-3, 0, 0), "feet": feet(0.15, yaw=14), "hands": on_chest((0, 0.95), 0, 0.07, -0.2, 1.27)}, "hold": 0.4, "move": 1.2},
            {"pose": {"pelvis": {"at": (0, 0.19, 0.5), "rot": (26, 0, 0)}, "spine": (4, 0, 0), "neck": (-10, 0, 0), "head": (-12, 0, 0), "feet": feet(0.15, yaw=14), "hands": on_chest((0.19, 0.5), 26, 0.07, -0.2, 1.27, spine=4)}, "hold": 0.15, "move": 1.0},
        ],
    },
    "squat_goblet_kb": {
        "label": "Goblet Squat (Kettlebell)",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 50, "el": 8},
        "props": [{"type": "ball", "name": "kb", "radius": 0.085, "mat": "plate", "at": (0, -0.2, 1.1)}],
        "hints": {"elbow": (0.6, -0.1, -1), "knee": (0.32, -1, 0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0, 0.95)}, "head": (-3, 0, 0), "feet": feet(0.15, yaw=14), **kb_pose((0, 0.95), 0)}, "hold": 0.4, "move": 1.2},
            {"pose": {"pelvis": {"at": (0, 0.19, 0.5), "rot": (26, 0, 0)}, "spine": (4, 0, 0), "neck": (-10, 0, 0), "head": (-12, 0, 0), "feet": feet(0.15, yaw=14), **kb_pose((0.19, 0.5), 26, spine=4)}, "hold": 0.15, "move": 1.0},
        ],
    },
    "squat_bw": {
        "label": "Kniebeuge (Körpergewicht)",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 50, "el": 8},
        # arms swing forward as a counterweight and come back to the chest
        "hints": {"elbow": (0.5, 0.2, -1), "knee": (0.32, -1, 0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0, 0.95)}, "head": (-3, 0, 0), "feet": feet(0.15, yaw=14), "hands": on_chest((0, 0.95), 0, 0.06, -0.2, 1.3)}, "hold": 0.4, "move": 1.2},
            {"pose": {"pelvis": {"at": (0, 0.19, 0.5), "rot": (28, 0, 0)}, "spine": (4, 0, 0), "neck": (-10, 0, 0), "head": (-12, 0, 0), "feet": feet(0.15, yaw=14), "hands": arms_fwd((0.19, 0.5), 28, spine=4)}, "hold": 0.15, "move": 1.0},
        ],
    },
    "hack_squat": {
        "label": "Hackenschmidt-Kniebeuge",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 62, "el": 10},
        "props": [
            # rail 25 degrees back from vertical, the back pad rides on it with the chest, footplate in front
            {"type": "box", "center": (0, 0.30, 0.98), "dims": (0.6, 0.05, 1.6), "rot": (-25, 0, 0)},
            {"type": "box", "center": (0, 0.13, 0.125), "dims": (0.7, 0.2, 0.25)},
            {"type": "box", "center": (0, -0.27, 0.025), "dims": (0.8, 0.7, 0.05)},
            {"type": "pad", "bone": "chest", "at": (0, 0.16, 1.2), "dims": (0.42, 0.05, 0.7)},
            {"type": "pad", "bone": "pelvis", "at": (0.31, 0.0, 0.93), "dims": (0.1, 0.03, 0.03), "mat": "gear"},
            {"type": "pad", "bone": "pelvis", "at": (-0.31, 0.0, 0.93), "dims": (0.1, 0.03, 0.03), "mat": "gear"},
        ],
        "hints": {"knee": (0.35, -1, 0), "elbow": (0.3, 0.6, -0.8)},
        "phases": [
            {"pose": _hack(0), "hold": 0.3, "move": 1.3},
            {"pose": _hack(0.33), "hold": 0.2, "move": 1.1},
        ],
    },
    "leg_press": {
        "label": "Beinpresse",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 70, "el": 14},
        "props": [
            {"type": "box", "center": (0, 0.62, 0.23), "dims": (0.5, 0.42, 0.1)},
            {"type": "box", "center": (0, 0.99, 0.51), "dims": (0.5, 0.08, 1.0), "rot": (-52, 0, 0)},
            {"type": "box", "center": (0.36, -0.056, 0.563), "dims": (0.08, 0.08, 1.4), "rot": (50, 0, 0), "mat": "gear"},
            {"type": "box", "center": (-0.36, -0.056, 0.563), "dims": (0.08, 0.08, 1.4), "rot": (50, 0, 0), "mat": "gear"},
            # footplate rides on the left foot bone and turns with it (soles flat on the plate)
            {"type": "pad", "bone": "foot.L", "at": (0, 0.09, 0.015), "dims": (0.65, 0.6, 0.04)},
            {"type": "pad", "bone": "pelvis", "at": (0.31, 0.0, 0.93), "dims": (0.05, 0.03, 0.12), "mat": "gear"},
            {"type": "pad", "bone": "pelvis", "at": (-0.31, 0.0, 0.93), "dims": (0.05, 0.03, 0.12), "mat": "gear"},
        ],
        "hints": {"knee": (0.3, -1, 0), "elbow": (0.3, 0.6, -0.8)},
        "phases": [
            {"pose": _press(0.8), "hold": 0.2, "move": 1.2},
            {"pose": _press(0.52), "hold": 0.25, "move": 1.1},
        ],
    },
    "hinge_db": {
        "label": "Rumänisches Kreuzheben (Kurzhantel)",
        "muscles": ["hamstrings", "glutes"],
        "camera": {"az": 68, "el": 10},
        "props": [{"type": "dumbbells", "hands": "both"}],
        "hints": {"knee": (0.2, -1, 0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0, 0.95)}, "feet": feet(0.12), "hang_arms": {"dx": 0.22}}, "hold": 0.3, "move": 1.4},
            {"pose": {"pelvis": {"at": (0, 0.2, 0.87), "rot": (80, 0, 0)}, "neck": (-6, 0, 0), "head": (-6, 0, 0), "feet": feet(0.12), "hang_arms": {"dx": 0.22}}, "hold": 0.2, "move": 1.1},
        ],
    },
    "deadlift": {
        "label": "Kreuzheben",
        "muscles": ["hamstrings", "glutes", "upper_back"],
        "camera": {"az": 64, "el": 10},
        "props": [{"type": "barbell"}],
        "grip": {"prop": "bar", "dx": 0.3, "hang": True},
        "hints": {"knee": (0.25, -1, 0)},
        "phases": [
            # bar over the mid-foot on the floor (plates touch it), shins against the bar, back flat
            {"pose": {"pelvis": {"at": (0, 0.39, 0.5), "rot": (58, 0, 0)}, "neck": (-22, 0, 0), "head": (-14, 0, 0), "feet": feet(0.12, y=0.06, yaw=8)}, "hold": 0.3, "move": 1.3},
            {"pose": {"pelvis": {"at": (0, -0.03, 0.94), "rot": (8, 0, 0)}, "neck": (-6, 0, 0), "head": (-2, 0, 0), "feet": feet(0.12, y=0.06, yaw=8)}, "hold": 0.4, "move": 1.2},
        ],
    },
    "hip_thrust": {
        "label": "Hip Thrust",
        "muscles": ["glutes", "hamstrings"],
        "camera": {"az": 72, "el": 12},
        "props": [
            {"type": "box", "center": (0, 0.82, 0.2), "dims": (0.5, 0.7, 0.4)},
            {"type": "barbell", "bone": "pelvis", "at": (0, -0.14, 0.95)},
        ],
        "hints": {"knee": (0.2, -1, 0), "elbow": (0.4, 1, 0)},
        "phases": [
            {"pose": _thrust(-63), "hold": 0.25, "move": 0.9},
            {"pose": _thrust(-88), "hold": 0.45, "move": 0.9},
        ],
    },
    "kb_swing": {
        "label": "Kettlebell Swing",
        "muscles": ["glutes", "hamstrings"],
        "camera": {"az": 62, "el": 8},
        "props": [{"type": "kettlebell", "hands": "L"}],
        "hints": {"knee": (0.35, -1, 0), "elbow": (0.3, 0.6, -0.8)},
        "phases": [
            # hips snap forward, the arms float up to chest height, the bell swings back between the legs
            {"pose": {"pelvis": {"at": (0, 0.27, 0.8), "rot": (62, 0, 0)}, "neck": (-20, 0, 0), "head": (-12, 0, 0), "feet": feet(0.19, yaw=15), "hands": {"L": (0.03, 0.13, 0.7), "R": (-0.05, 0.13, 0.7)}}, "move": 0.55},
            {"pose": {"pelvis": {"at": (0, -0.02, 0.95), "rot": (-2, 0, 0)}, "head": (-4, 0, 0), "feet": feet(0.19, yaw=15), "hands": {"L": (0.03, -0.5, 1.35), "R": (-0.05, -0.5, 1.35)}}, "hold": 0.12, "move": 0.6},
        ],
    },
    "glute_bridge": {
        "label": "Glute Bridge",
        "muscles": ["glutes", "hamstrings"],
        "camera": {"az": 72, "el": 12},
        "hints": {"knee": (0.15, -1, 0), "elbow": (1, 0, 0)},
        "phases": [
            {"pose": _bridge(0), "hold": 0.2, "move": 0.8},
            {"pose": _bridge(1), "hold": 0.4, "move": 0.8},
        ],
    },
    "glute_bridge_single": {
        "label": "Einbeinige Glute Bridge",
        "muscles": ["glutes", "hamstrings"],
        "camera": {"az": 72, "el": 12},
        "hints": {"knee": (0.15, -1, 0.3), "elbow": (1, 0, 0)},
        "phases": [
            {"pose": _bridge_single(0), "hold": 0.2, "move": 0.9},
            {"pose": _bridge_single(1), "hold": 0.4, "move": 0.9},
        ],
    },
    "bulgarian": {
        "label": "Bulgarische Split Squats",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 75, "el": 10},
        "props": [{"type": "box", "center": (0, 0.38, 0.225), "dims": (0.4, 0.5, 0.45)}, {"type": "dumbbells", "hands": "both"}],
        # front knee forward over the toes, rear knee points down to the floor
        "hints": {"knee": (0.25, -1, -0.5)},
        "phases": [
            {"pose": _bulg(0, HANG), "hold": 0.25, "move": 1.2},
            {"pose": _bulg(1, HANG), "hold": 0.2, "move": 1.0},
        ],
    },
    "bulgarian_bw": {
        "label": "Bulgarische Split Squats (Körpergewicht)",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 75, "el": 10},
        "props": [{"type": "box", "center": (0, 0.38, 0.225), "dims": (0.4, 0.5, 0.45)}],
        "hints": {"knee": (0.25, -1, -0.5), "elbow": (0.5, 0.3, -1)},
        "phases": [
            {"pose": {**_bulg(0), "hands": on_chest((-0.15, 0.83), 6, 0.07, -0.2, 1.3)}, "hold": 0.25, "move": 1.2},
            {"pose": {**_bulg(1), "hands": arms_fwd((0.0, 0.53), 12, x=0.14, reach=0.45)}, "hold": 0.2, "move": 1.0},
        ],
    },
    "lunge_forward": {
        "label": "Ausfallschritte (Kurzhantel)",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 58, "el": 8},
        "props": [{"type": "dumbbells", "hands": "both"}],
        "hints": {"knee": (0.2, -1, 0)},
        "phases": _lunges(False, "db"),
    },
    "lunge_reverse": {
        "label": "Ausfallschritte rückwärts",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 58, "el": 8},
        "hints": {"knee": (0.2, -1, 0), "elbow": (1, 0.3, 0)},
        "phases": _lunges(True, "hips"),
    },
    "step_up": {
        "label": "Step-ups (Kurzhantel)",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 60, "el": 8},
        "props": [{"type": "box", "center": (0, -0.45, 0.2), "dims": (0.5, 0.4, 0.4)}, {"type": "dumbbells", "hands": "both"}],
        "hints": {"knee": (0.2, -1, 0)},
        "phases": [
            {"pose": _step(0), "hold": 0.2, "move": 0.8},
            {"pose": _step(1), "move": 0.5},
            {"pose": _step(2), "hold": 0.3, "move": 0.5},
            {"pose": _step(1), "move": 0.8},
        ],
    },
    "leg_extension": {
        "label": "Beinstrecker",
        "muscles": ["quads"],
        "camera": {"az": 72, "el": 10},
        "props": _seat() + [
            {"type": "pad", "bone": "shin.L", "at": (0, -0.075, 0.17), "dims": (0.4, 0.07, 0.1)},
            {"type": "lever", "a": "ankle.L", "b": (0.32, -0.15, 0.3)},
            {"type": "lever", "a": "ankle.R", "b": (-0.32, -0.15, 0.3)},
        ],
        "hints": {"knee": (0.1, -1, 0.3)},
        "phases": [
            {"pose": _seated((-0.42, 0.1)), "hold": 0.15, "move": 1.0},
            {"pose": _seated((-0.79, 0.5)), "hold": 0.35, "move": 1.0},
        ],
    },
    "leg_curl_seated": {
        "label": "Beinbeuger sitzend",
        "muscles": ["hamstrings"],
        "camera": {"az": 72, "el": 10},
        "props": _seat(True) + [
            {"type": "pad", "bone": "shin.L", "at": (0, 0.075, 0.17), "dims": (0.4, 0.07, 0.1)},
            {"type": "lever", "a": "ankle.L", "b": (0.32, -0.1, 0.3)},
            {"type": "lever", "a": "ankle.R", "b": (-0.32, -0.1, 0.3)},
        ],
        "hints": {"knee": (0.1, -1, 0.3)},
        "phases": [
            {"pose": _seated((-0.79, 0.5)), "hold": 0.15, "move": 1.0},
            {"pose": _seated((-0.3, 0.17)), "hold": 0.35, "move": 1.1},
        ],
    },
    "seated_calf": {
        "label": "Wadenheben sitzend",
        "muscles": ["calves"],
        "camera": {"az": 72, "el": 10},
        "props": [
            {"type": "box", "center": (0, 0.0, 0.225), "dims": (0.45, 0.5, 0.45)},
            {"type": "box", "center": (0, 0.2, 0.98), "dims": (0.4, 0.08, 0.7)},
            {"type": "box", "center": (0, -0.57, 0.05), "dims": (0.5, 0.3, 0.1)},
            {"type": "pad", "bone": "thigh.L", "at": (0, -0.075, 0.56), "dims": (0.3, 0.07, 0.12)},
        ],
        "hints": {"knee": (0.1, -1, 0.3)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0, 0.58)}, "head": (-3, 0, 0), "feet": toe_feet(0.11, -0.59, 0, z0=0.1), "hands": hands(0.25, -0.2, 0.75)}, "hold": 0.2, "move": 0.8},
            {"pose": {"pelvis": {"at": (0, 0, 0.58)}, "head": (-3, 0, 0), "feet": toe_feet(0.11, -0.59, 40, z0=0.1), "hands": hands(0.25, -0.2, 0.75)}, "hold": 0.4, "move": 0.8},
        ],
    },
    "leg_curl_lying": {
        "label": "Beinbeuger liegend",
        "muscles": ["hamstrings"],
        "camera": {"az": 70, "el": 12},
        "props": [
            {"type": "box", "center": (0, -0.25, 0.225), "dims": (0.4, 1.2, 0.45)},
            {"type": "pad", "bone": "shin.L", "at": (0, 0.075, 0.17), "dims": (0.4, 0.07, 0.1)},
            {"type": "box", "center": (0.2, -0.88, 0.52), "dims": (0.03, 0.03, 0.14), "mat": "gear"},
            {"type": "box", "center": (-0.2, -0.88, 0.52), "dims": (0.03, 0.03, 0.14), "mat": "gear"},
        ],
        "hints": {"knee": (0.1, -1, 0), "elbow": (0.5, 0.3, -1)},
        "phases": [
            {"pose": _prone_curl(0.855, 0.55), "hold": 0.15, "move": 1.0},
            {"pose": _prone_curl(0.35, 0.96), "hold": 0.3, "move": 1.0},
        ],
    },
    "leg_curl_band": {
        "label": "Beinbeuger mit Band",
        "muscles": ["hamstrings"],
        "camera": {"az": 68, "el": 14},
        "props": [
            {"type": "box", "center": (0, 1.45, 0.25), "dims": (0.5, 0.1, 0.5), "mat": "gear"},
            {"type": "band", "a": (0.1, 1.4, 0.2), "b": "ankle.L"},
            {"type": "band", "a": (-0.1, 1.4, 0.2), "b": "ankle.R"},
        ],
        "hints": {"knee": (1, -0.3, 0), "elbow": (1, 0, 0)},
        "phases": [
            {"pose": _floor_curl(0.855, 0.135), "hold": 0.15, "move": 1.0},
            {"pose": _floor_curl(0.34, 0.55), "hold": 0.3, "move": 1.0},
        ],
    },
    "calf_raise_machine": {
        "label": "Wadenheben stehend (Maschine)",
        "muscles": ["calves"],
        "camera": {"az": 60, "el": 8},
        "props": [
            {"type": "box", "center": (0, -0.215, 0.05), "dims": (0.5, 0.37, 0.1)},
            {"type": "pad", "bone": "chest", "at": (0.19, 0.0, 1.5), "dims": (0.2, 0.16, 0.06)},
            {"type": "pad", "bone": "chest", "at": (-0.19, 0.0, 1.5), "dims": (0.2, 0.16, 0.06)},
            {"type": "lever", "a": "shoulder.L", "b": (0.32, 0.05, 2.3)},
            {"type": "lever", "a": "shoulder.R", "b": (-0.32, 0.05, 2.3)},
        ],
        "hints": {"knee": (0.1, -1, 0), "elbow": (0.4, 0.6, -0.8)},
        "phases": [
            {"pose": _calf(-15, 0.1), "hold": 0.3, "move": 0.8},
            {"pose": _calf(45, 0.1), "hold": 0.5, "move": 0.8},
        ],
    },
    "calf_raise_db": {
        "label": "Wadenheben einbeinig (Kurzhantel)",
        "muscles": ["calves"],
        "camera": {"az": 60, "el": 8},
        "props": [
            {"type": "box", "center": (0, -0.17, 0.075), "dims": (0.5, 0.34, 0.15)},
            {"type": "box", "center": (-0.55, 0, 1.1), "dims": (0.1, 1.0, 2.2)},
            {"type": "dumbbells", "hands": "L"},
        ],
        "hints": {"knee": (0.1, -1, 0), "elbow": (0.4, 0.6, -0.8)},
        "phases": [
            {"pose": _calf(-15, 0.15, "L"), "hold": 0.3, "move": 1.0},
            {"pose": _calf(45, 0.15, "L"), "hold": 0.4, "move": 1.0},
        ],
    },
    "calf_raise_step": {
        "label": "Wadenheben einbeinig (Stufe)",
        "muscles": ["calves"],
        "camera": {"az": 60, "el": 8},
        "props": [
            {"type": "box", "center": (0, -0.17, 0.075), "dims": (0.5, 0.34, 0.15)},
            {"type": "box", "center": (-0.55, 0, 1.1), "dims": (0.1, 1.0, 2.2)},
        ],
        "hints": {"knee": (0.1, -1, 0), "elbow": (0.4, 0.6, -0.8)},
        "phases": [
            {"pose": _calf(-15, 0.15, "L"), "hold": 0.3, "move": 1.0},
            {"pose": _calf(45, 0.15, "L"), "hold": 0.5, "move": 1.0},
        ],
    },
    "sissy_squat": {
        "label": "Sissy Squat",
        "muscles": ["quads"],
        "camera": {"az": 75, "el": 8},
        "props": [{"type": "box", "center": (-0.45, 0.1, 1.0), "dims": (0.08, 0.08, 2.0), "mat": "gear"}],
        "hints": {"knee": (0.1, -1, 0), "elbow": (0.4, 0.6, -0.8)},
        "phases": [
            {"pose": _sissy(0), "hold": 0.25, "move": 1.3},
            {"pose": _sissy(1), "hold": 0.15, "move": 1.0},
        ],
    },
    "spanish_squat": {
        "label": "Spanish Squat",
        "muscles": ["quads"],
        "camera": {"az": 70, "el": 8},
        "props": [
            {"type": "box", "center": (0, -0.95, 0.6), "dims": (0.12, 0.12, 1.2), "mat": "gear"},
            {"type": "band", "a": (0.03, -0.95, 0.5), "b": "knee.L"},
            {"type": "band", "a": (-0.03, -0.95, 0.5), "b": "knee.R"},
            {"type": "band", "a": "knee.L", "b": "knee.R"},
        ],
        "hints": {"knee": (0.1, -1, 0), "elbow": (0.5, 0.3, -1)},
        "phases": [
            {"pose": _spanish(0), "hold": 0.25, "move": 1.2},
            {"pose": _spanish(1), "hold": 0.4, "move": 1.0},
        ],
    },
    "nordic_curl": {
        "label": "Nordic Curl",
        "muscles": ["hamstrings"],
        "camera": {"az": 75, "el": 8},
        "props": [
            {"type": "box", "center": (0, 0.1, 0.01), "dims": (0.6, 0.9, 0.02)},
            {"type": "box", "center": (0, 0.415, 0.165), "dims": (0.5, 0.1, 0.08), "mat": "gear"},
            {"type": "box", "center": (0, 0.5, 0.1), "dims": (0.5, 0.06, 0.2), "mat": "gear"},
        ],
        "hints": {"knee": (0.05, -1, 0), "elbow": (0.5, 0.3, -1)},
        "phases": [
            # the mid key keeps the hips on the arc around the knees (a straight blend would cut the corner)
            {"pose": _nordic(0), "hold": 0.3, "move": 1.1},
            {"pose": _nordic(31), "move": 1.1},
            {"pose": _nordic(62), "hold": 0.2, "move": 0.45},
            {"pose": _nordic(31), "move": 0.45},
        ],
    },
    "slider_curl": {
        "label": "Beinbeuger mit Handtuch",
        "muscles": ["hamstrings", "glutes"],
        "camera": {"az": 72, "el": 12},
        "hints": {"knee": (0.15, -1, 0), "elbow": (1, 0, 0)},
        "phases": [
            {"pose": _bridge(1, -0.34), "hold": 0.2, "move": 1.1},
            {"pose": _bridge(1, -0.74), "hold": 0.3, "move": 1.1},
        ],
    },
    "hip_abduction_seated": {
        "label": "Abduktorenmaschine",
        "muscles": ["abductors", "glutes"],
        "camera": {"az": 25, "el": 22},
        "props": _seat() + [
            {"type": "pad", "bone": "thigh.L", "at": (0.19, 0.0, 0.64), "dims": (0.07, 0.16, 0.2)},
            {"type": "pad", "bone": "thigh.R", "at": (-0.19, 0.0, 0.64), "dims": (0.07, 0.16, 0.2)},
        ],
        "hints": {"knee": (1, -0.5, 0), "elbow": (0.5, 0.3, -1)},
        "phases": [
            {"pose": _abd(0), "hold": 0.2, "move": 1.0},
            {"pose": _abd(1), "hold": 0.35, "move": 1.0},
        ],
    },
    "pistol": {
        "label": "Pistol Squat",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 60, "el": 8},
        "hints": {"knee": (0.3, -1, 0.3), "elbow": (0.5, 0.3, -1)},
        "phases": [
            {"pose": _pistol(0), "hold": 0.3, "move": 1.6},
            {"pose": _pistol(1), "hold": 0.15, "move": 1.1},
        ],
    },
    "pistol_box": {
        "label": "Pistol Squat auf Bank oder Stuhl",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 60, "el": 8},
        "props": [{"type": "box", "center": (0.04, 0.32, 0.19), "dims": (0.5, 0.36, 0.38)}],
        "hints": {"knee": (0.3, -1, 0.3), "elbow": (0.5, 0.3, -1)},
        "phases": [
            {"pose": _pistol(0, True), "hold": 0.3, "move": 1.5},
            {"pose": _pistol(1, True), "hold": 0.25, "move": 1.1},
        ],
    },
    "hip_hinge_kneeling": {
        "label": "Hüftbeuge kniend",
        "muscles": ["hamstrings", "glutes"],
        "camera": {"az": 75, "el": 8},
        "props": [
            {"type": "box", "center": (0, 0.1, 0.01), "dims": (0.6, 0.9, 0.02)},
            {"type": "box", "center": (0, 0.415, 0.165), "dims": (0.5, 0.1, 0.08), "mat": "gear"},
        ],
        "hints": {"knee": (0.05, -1, 0), "elbow": (0.5, 0.3, -1)},
        "phases": [
            {"pose": _kneel_hinge(0), "hold": 0.3, "move": 1.3},
            {"pose": _kneel_hinge(74), "hold": 0.15, "move": 0.9},
        ],
    },
    "kickback": {
        "label": "Kickbacks am Kabel",
        "muscles": ["glutes"],
        "camera": {"az": 70, "el": 8},
        "props": [
            {"type": "pulley", "name": "pulley", "at": (0.1, -0.75, 0.25), "height": 2.2},
            {"type": "cable", "a": "prop:pulley", "b": "ankle.L"},
            {"type": "pad", "bone": "shin.L", "at": (0.1, 0.0, 0.13), "dims": (0.1, 0.1, 0.07), "mat": "gear"},
        ],
        "hints": {"knee": (0.1, -1, 0), "elbow": (0.4, 0.6, -0.8)},
        "phases": [
            {"pose": _kick(0), "hold": 0.15, "move": 0.9},
            {"pose": _kick(1), "hold": 0.35, "move": 0.9},
        ],
    },
    "clamshell": {
        "label": "Clamshell (Seitlage, Band über den Knien)",
        "muscles": ["glutes", "abductors"],
        "camera": {"az": 85, "el": 32},
        "props": [
            {"type": "box", "center": (0, 0.68, 0.045), "dims": (0.3, 0.3, 0.09)},
            {"type": "band", "a": "knee.L", "b": "knee.R"},
        ],
        "phases": [
            {"pose": _clam(0), "hold": 0.2, "move": 0.9},
            {"pose": _clam(1), "hold": 0.4, "move": 0.9},
        ],
    },
    # @@NEXT@@
}
