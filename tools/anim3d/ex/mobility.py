"""3D exercises: Mobility moves (keyed by the 2D pattern names in MOBILITY_ANIMATION). One entry per pattern name of tools/anim (same keys)."""
import math

from .common import ANKLE, feet, hands  # noqa: F401

# ---- small forward kinematics of the torso (plain python, mirrors rig.py / build.py) ----
# Used to pin the pelvis so that a point of the body lands on a world point, and to read shoulders/hips
# for placing hands and feet. Euler angles follow Blender XYZ (X first); the spine bones are vertical,
# their local axes at rest are X = world x, Y = world z (the bone), Z = world -y, so a local (flex, a, b)
# is: flex forward about x, a = TWIST about the vertical axis, b = SIDE BEND (positive = to the figure's right).
MAT_T = 0.02  # a floor mat is 2 cm thick: contacts of mat moves are lifted by this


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
    """Joint positions of the figure for one pose (pelvis bone head `at`, world euler `rot`, local bends)."""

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
        self.head_c = _add(self.head_h, _vec(self.Rh, (0, -0.01, 0.11)))

    def shoulder(self, side):  # side +1 = left (x > 0)
        return _add(self.chest_h, _vec(self.Rc, (0.19 * side, 0.01, 0.17)))

    def hip(self, side):
        return _add(self.at, _vec(self.Rp, (0.095 * side, 0, -0.03)))

    def on_chest(self, p):
        """World position of a point that sits at p (rest frame) on the chest."""
        return _add(self.chest_h, _vec(self.Rc, (p[0], p[1], p[2] - 1.24)))

    def on_pelvis(self, p):
        return _add(self.at, _vec(self.Rp, (p[0], p[1], p[2] - 0.95)))

    def on_head(self, p):
        return _add(self.head_h, _vec(self.Rh, (p[0], p[1], p[2] - 1.53)))


def pin(target, part, rest, **kw):
    """Pelvis `at` that puts the body point `rest` of `part` ('pelvis' | 'chest' | 'head') on the world point `target`."""
    t = Torso((0, 0, 0.95), **kw)
    p = getattr(t, "on_" + part)(rest)
    return tuple(round(target[i] - p[i] + (0, 0, 0.95)[i], 4) for i in range(3))


def bh(rot, world):
    """A knee/elbow hint given as a world direction, converted to the body frame (the hint turns with the pelvis)."""
    r = _eul(*rot)
    t = [[r[j][i] for j in range(3)] for i in range(3)]
    return tuple(round(c, 3) for c in _vec(t, world))


def R3(v):
    return tuple(round(c, 3) for c in v)


def hand_down(sh, dx=0.0, reach=0.53, z=0.045, fwd=-1):
    """Wrist on the floor (z) at lateral offset dx from the shoulder sh and `reach` metres from it, in front (fwd -1) or behind (+1)."""
    dz = sh[2] - z
    dy = math.sqrt(max(reach * reach - dz * dz - dx * dx, 0.0))
    return (round(sh[0] + dx, 3), round(sh[1] + fwd * dy, 3), z)


def lift(pose, dz=MAT_T):
    """Raise a whole pose (floor level authored at 0) onto a mat of thickness dz."""
    out = dict(pose)
    out["pelvis"] = {**pose["pelvis"], "at": (pose["pelvis"]["at"][0], pose["pelvis"]["at"][1], round(pose["pelvis"]["at"][2] + dz, 4))}
    out["feet"] = {s: {**f, "at": (f["at"][0], f["at"][1], round(f["at"][2] + dz, 4))} for s, f in pose["feet"].items()}
    if "hands" in pose:
        out["hands"] = {s: (h[0], h[1], round(h[2] + dz, 4)) for s, h in pose["hands"].items()}
    return out


def mat(cy, length, width=0.7, cx=0.0):
    """A thin floor mat (top at MAT_T), centred at (cx, cy)."""
    return {"type": "box", "center": (cx, cy, MAT_T / 2), "dims": (width, length, MAT_T), "mat": "gear"}


def P(rot=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), neck=(0, 0, 0), head=(0, 0, 0), at=None, pin_to=None, **extra):
    """A pose. Either `at` (pelvis bone head) or pin_to = (part, rest_point, world_point). Bends are dropped when zero."""
    kw = dict(rot=rot, spine=spine, chest=chest, neck=neck, head=head)
    if at is None:
        at = pin(pin_to[2], pin_to[0], pin_to[1], **kw)
    out = {"pelvis": {"at": R3(at), "rot": tuple(round(a, 2) for a in rot)}}
    for k in ("spine", "chest", "neck", "head"):
        if any(kw[k]):
            out[k] = tuple(round(a, 2) for a in kw[k])
    out.update(extra)
    return out


def tor(rot=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), neck=(0, 0, 0), head=(0, 0, 0), at=None, pin_to=None):
    kw = dict(rot=rot, spine=spine, chest=chest, neck=neck, head=head)
    if at is None:
        at = pin(pin_to[2], pin_to[0], pin_to[1], **kw)
    return Torso(at, **kw)


HIP_MID = (0, 0, 0.92)  # rest point between the hip joints (on the pelvis)


def kneel_feet(ky, x=0.1, z=0.085):
    """Both shins flat on the floor behind the knees (ky = knee y), toes pointing back."""
    return feet(x, y=round(ky + 0.415, 3), z=z, pitch=160)


def toe_foot(x, toe_y, pitch, z0=0.0, **kw):
    """One foot on the ball of the foot (heel lifted by `pitch` degrees), toe tip at (x, toe_y)."""
    a = math.radians(18 + pitch)
    # the toe tip sinks a little below the floor while the foot tilts: lift by up to 1.4 cm
    lift_ = 0.014 * min(1.0, pitch / 15.0)
    return {"at": (x, round(toe_y + 0.18 * math.cos(a), 3), round(z0 + 0.025 + 0.18 * math.sin(a) + lift_, 3)), "pitch": pitch, **kw}


def _fours(rx, sp, ch, nk, hd, hands_y=-0.48):
    t0 = dict(rot=(rx, 0, 0), spine=(sp, 0, 0), chest=(ch, 0, 0), neck=(nk, 0, 0), head=(hd, 0, 0))
    return lift(P(**t0, pin_to=("pelvis", HIP_MID, (0, 0, 0.5)), feet=kneel_feet(0.0), hands=hands(0.2, hands_y, 0.045), hands_flat=True))


def _child(side):
    """Child's pose with wide knees: hips back over the heels, chest between the thighs, forehead on the mat,
    arms stretched forward (side = 0 centre, 1 walked to the left)."""
    kw = dict(rot=(86, 0, 0), spine=(6, 0, -9 * side), chest=(8, 0, -8 * side), neck=(25, 0, 0), head=(10, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0, 0.30, 0.30))
    t = tor(**kw, pin_to=pin_to)
    hL = hand_down(t.shoulder(1), dx=0.04 + 0.3 * side, reach=0.535)
    hR = hand_down(t.shoulder(-1), dx=-0.04 + 0.22 * side, reach=0.535)
    return lift(P(**kw, pin_to=pin_to, feet=feet(0.09, y=0.5, z=0.085, pitch=160), hands={"L": hL, "R": hR}, hands_flat=True))


def _squat(k):
    """Deep squat, heels down, palms together in front of the chest; k = 0 the hold, 1 a little deeper with the elbows pressing out."""
    kw = dict(rot=(38 - 4 * k, 0, 0), neck=(-12, 0, 0), head=(-8, 0, 0))
    t = tor(**kw, pin_to=("pelvis", HIP_MID, (0, 0.14 + 0.02 * k, 0.33 - 0.03 * k)))
    palms = {"L": t.on_chest((0.04, -0.17 - 0.01 * k, 1.27)), "R": t.on_chest((-0.04, -0.17 - 0.01 * k, 1.27))}
    return P(**kw, pin_to=("pelvis", HIP_MID, (0, 0.14 + 0.02 * k, 0.33 - 0.03 * k)), feet=feet(0.24, yaw=28), hands={s: R3(v) for s, v in palms.items()})


_DOG_FEET = dict(y=0.56, z=0.085)


def _dog(bend):
    """Downward dog: hips high, straight arms, heels towards the floor; bend = None / 'L' / 'R' bends that knee (heel lifts)."""
    kw = dict(rot=(133, 0, 0), neck=(10, 0, 0), head=(8, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0, 0.16, 0.8))
    fts = feet(0.1, **_DOG_FEET)
    if bend:
        fts[bend] = toe_foot(0.1 if bend == "L" else -0.1, 0.42, 38)
    return lift(P(**kw, pin_to=pin_to, feet=fts, hands=hands(0.25, -0.44, 0.045), hands_flat=True))


def _wgs(stage):
    """World's greatest stretch: left foot forward, deep lunge, both hands inside the foot; then the left arm opens to the ceiling
    (stage 0 hands down, 1 swinging up, 2 open with the chest turned to the left)."""
    tw = (0, 18, 38)[stage]
    kw = dict(rot=(72, 0, 0), spine=(0, tw * 0.4, 0), chest=(0, tw * 0.6, 0), neck=(-28, -tw * 0.3, 0), head=(-8, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0.04, -0.05, 0.42))
    t = tor(**kw, pin_to=pin_to)
    shL = t.shoulder(1)
    hL = hand_down(shL, dx=-0.0, reach=0.53) if stage == 0 else (
        (round(shL[0] + 0.1, 3), round(shL[1] - 0.36, 3), round(shL[2] + 0.38, 3)) if stage == 1 else (round(shL[0] + 0.0, 3), round(shL[1] + 0.0, 3), round(shL[2] + 0.52, 3)))
    return lift(P(**kw, pin_to=pin_to,
                  feet={"L": {"at": (0.3, -0.55, 0.085), "yaw": 6}, "R": toe_foot(-0.1, 0.72, 72)},
                  hands={"L": hL, "R": (-0.14, -0.5, 0.045)}, hands_flat=True))


def _arm_circle(deg):
    """Both arms straight, wrists on a circle of radius 0.53 around the shoulders in the side plane (0 = hanging, 90 = forward, 180 = overhead)."""
    a = math.radians(deg)
    y, z = 0.01 - 0.53 * math.sin(a), 1.41 - 0.53 * math.cos(a)
    return {"pelvis": {"at": (0, 0, 0.95)}, "feet": feet(0.12), "hands": hands(0.2, round(y, 3), round(z, 3))}


def _circles():
    ph = []
    for d in list(range(0, 360, 30)) + [360 - d for d in range(0, 360, 30)]:
        ph.append({"pose": _arm_circle(d % 360), "hold": 0, "move": 0.17})
    return ph


def _hfk(k):
    """Half-kneeling hip flexor stretch: right knee on the mat, left foot flat in front; k = 0 upright, 1 pelvis glided forward."""
    hy, hz = 0.32 - 0.13 * k, 0.5 - 0.03 * k
    pin_to = ("pelvis", HIP_MID, (0, hy, hz))
    kw = dict(rot=(-4 - 4 * k, 0, 0), chest=(-2 * k, 0, 0), neck=(0, 0, 0))
    t = tor(**kw, pin_to=pin_to)
    pose = P(**kw, pin_to=pin_to, feet={"L": {"at": (0.1, -0.12, 0.085), "yaw": 4}, "R": {"at": (-0.1, 0.715, 0.085), "pitch": 160}},
             hands={"L": R3(t.on_pelvis((0.21, -0.02, 1.04))), "R": R3(t.on_pelvis((-0.21, -0.02, 1.04)))})
    pose["hints"] = {"knee.L": (0.1, -1, 0.4), "knee.R": (0, -0.5, -1), "elbow": (1, 0.4, 0)}
    return lift(pose)


def _pigeon(k):
    """Pigeon: left shin folded across in front, right leg straight behind; k = 0 upright on the hands, 1 folded onto the forearms."""
    if k == 0:
        kw = dict(rot=(38, 0, 0), spine=(0, 0, 0), chest=(-6, 0, 0), neck=(-10, 0, 0))
    else:
        kw = dict(rot=(78, 0, 0), spine=(8, 0, 0), chest=(10, 0, 0), neck=(25, 0, 0), head=(8, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0.0, 0.14, 0.19))
    t = tor(**kw, pin_to=pin_to)
    if k == 0:
        hl, hr = hand_down(t.shoulder(1), dx=0.04, reach=0.5), hand_down(t.shoulder(-1), dx=-0.04, reach=0.5)
    else:
        sh = t.shoulder(1)
        hl, hr = (0.2, round(t.shoulder(1)[1] - 0.3, 3), 0.045), (-0.2, round(t.shoulder(-1)[1] - 0.3, 3), 0.045)
    pose = P(**kw, pin_to=pin_to, feet={"L": {"at": (-0.04, -0.33, 0.085), "yaw": 0}, "R": {"at": (-0.1, 0.93, 0.07), "pitch": 160}},
             hands={"L": hl, "R": hr}, hands_flat=True)
    pose["hints"] = {"knee.L": bh(kw["rot"], (1, -0.6, -0.2)), "knee.R": bh(kw["rot"], (0, -0.3, 1)), "elbow": (0.4, 0.4, -0.5)}
    return lift(pose)


def _frog(k):
    """Frog: knees wide, shins parallel behind them, forearms on the mat; k = 0 hips forward, 1 hips pushed back."""
    hy, hz = 0.25 + 0.09 * k, 0.33 - 0.1 * k
    kw = dict(rot=(74 + 12 * k, 0, 0), spine=(6, 0, 0), chest=(8, 0, 0), neck=(8, 0, 0), head=(2, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0, hy, hz))
    t = tor(**kw, pin_to=pin_to)
    sy = t.shoulder(1)[1]
    pose = P(**kw, pin_to=pin_to, feet=feet(0.42, y=0.52, z=0.085, pitch=160),
             hands={"L": (0.2, round(sy - 0.27, 3), 0.045), "R": (-0.2, round(sy - 0.27, 3), 0.045)}, hands_flat=True)
    pose["hints"] = {"knee": bh(kw["rot"], (1, -1, -0.3)), "elbow": bh((kw["rot"][0] + 14, 0, 0), (0.5, 0.2, 0.8))}
    return lift(pose)


def _cossack(side):
    """Cossack squat seen from the front: sitting deep into one leg (side +1 = left), the other leg straight with the toes up."""
    s = side
    pin_to = ("pelvis", HIP_MID, (0.4 * s, 0.0, 0.36))
    kw = dict(rot=(8, 0, 0), neck=(-4, 0, 0))
    t = tor(**kw, pin_to=pin_to)
    bent, straight = ("L", "R") if s > 0 else ("R", "L")
    fts = {bent: {"at": (0.5 * s, 0.0, 0.085), "yaw": 0}, straight: {"at": (-0.478 * s, 0.0, 0.09), "pitch": -38}}
    hnd = {"L": R3(t.on_chest((0.12, -0.5, 1.32))), "R": R3(t.on_chest((-0.12, -0.5, 1.32)))}
    pose = P(**kw, pin_to=pin_to, feet=fts, hands=hnd)
    pose["hints"] = {"knee.L": bh(kw["rot"], (0, -1, 0.1)), "knee.R": bh(kw["rot"], (0, -1, 0.1)), "elbow": (0.4, 0.8, -0.3)}
    return pose


def _thread(stage):
    """Thread the needle on all fours (right hand planted): 0 left arm open to the ceiling, 1 arm sweeping down in front,
    2 left arm threaded under the chest, shoulder and cheek towards the mat."""
    rx, tw = ((82, 70), (92, 0), (100, -55))[stage]
    kw = dict(rot=(rx, 0, 0), spine=(4, tw * 0.4, 0), chest=(6, tw * 0.6, 0), neck=(8 + 10 * (stage == 2), 0, 0))
    pin_to = ("pelvis", HIP_MID, (0, 0, 0.5))
    t = tor(**kw, pin_to=pin_to)
    shL = t.shoulder(1)
    if stage == 0:
        hl = (round(shL[0] + 0.02, 3), round(shL[1] - 0.05, 3), round(shL[2] + 0.52, 3))
    elif stage == 1:
        hl = (round(shL[0] + 0.05, 3), round(shL[1] - 0.46, 3), round(shL[2] - 0.12, 3))
    else:
        hl = hand_down(shL, dx=-0.44, reach=0.5)
    pose = P(**kw, pin_to=pin_to, feet=kneel_feet(0.0), hands={"L": hl, "R": (-0.2, -0.5, 0.045)}, hands_flat=True)
    pose["hints"] = {"elbow.L": (0.5, 0.5, -0.4), "elbow.R": (-0.4, 0.5, -0.6)}
    return lift(pose)


def _wall_angels(k):
    """Back against the wall, front view: k = 0 goalpost (elbows 90 degrees), 1 arms slid up into a Y."""
    w = (0.5, 0.07, 1.62) if k == 0 else (0.44, 0.07, 1.86)
    return {"pelvis": {"at": (0, 0.0, 0.95), "rot": (0, 0, 0)}, "feet": feet(0.12, y=-0.1, yaw=8), "hands": hands(*w)}


def _door(k):
    """Doorway chest stretch: left forearm on the left jamb, the body steps through and turns away (k = 0 standing at the frame, 1 stretched)."""
    kw = dict(rot=(0, 0, 0), spine=(0, -10 * k, 0), chest=(0, -22 * k, 0), neck=(0, 12 * k, 0))
    pin_to = ("pelvis", HIP_MID, (0.0, -0.05 - 0.1 * k, 0.87))
    t = tor(**kw, pin_to=pin_to)
    pose = P(**kw, pin_to=pin_to, feet={"L": {"at": (0.14, -0.3 - 0.1 * k, 0.085)}, "R": {"at": (-0.14, 0.12, 0.085)}},
             hands={"L": (0.47, 0.0, 1.67), "R": R3(t.on_pelvis((-0.2, -0.04, 1.02)))})
    pose["hints"] = {"elbow.L": (1, 0.6, -0.3), "elbow.R": (-1, 0.5, 0), "knee.L": (0.1, -1, 0), "knee.R": (-0.1, -1, 0)}
    return pose


def _dislocate(deg):
    """Wide band grip, straight arms: wrists on a circle around the shoulder axis (0 = in front of the thighs, 90 = forward, 180 = overhead, 270 = behind)."""
    a = math.radians(deg)
    y, z = 0.01 - 0.39 * math.sin(a), 1.41 - 0.39 * math.cos(a)
    return {"pelvis": {"at": (0, 0, 0.95)}, "feet": feet(0.12), "hands": hands(0.55, round(y, 3), round(z, 3))}


def _knees_chest(k):
    """Lying on the back, hands around the shins; k = 0 knees held, 1 pulled in a little further (pelvis rocks)."""
    kw = dict(rot=(-90 - 7 * k, 0, 0), spine=(5 * k, 0, 0), neck=(10, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0, 0.0, 0.12 + 0.03 * k))
    t = tor(**kw, pin_to=pin_to)
    ank = {"L": (0.1, 0.02 + 0.05 * k, 0.37 + 0.03 * k), "R": (-0.1, 0.02 + 0.05 * k, 0.37 + 0.03 * k)}
    kh = bh(kw["rot"], (0, 0.6, 1))
    pts = {}
    for s_, sd in (("L", 1), ("R", -1)):
        kn, _, _ = _leg(t.hip(sd), ank[s_], (kh[0] * sd, kh[1], kh[2]), t.Rp)
        pts[s_] = (round((kn[0] + ank[s_][0]) / 2 + 0.07 * sd, 3), round((kn[1] + ank[s_][1]) / 2 + 0.02, 3), round((kn[2] + ank[s_][2]) / 2 + 0.03, 3))
    pose = P(**kw, pin_to=pin_to, feet={s_: {"at": ank[s_], "pitch": 55} for s_ in "LR"}, hands=pts)
    pose["hints"] = {"elbow": (1, -0.3, 0.3)}
    return lift(pose)


def _leg(hip, ank, hint_body, Rp):
    """Knee of a leg like build.py solves it (for placing hands on the shin). hint_body is in the pelvis frame."""
    h = _vec(Rp, hint_body)
    v = [ank[i] - hip[i] for i in range(3)]
    d_full = math.sqrt(sum(c * c for c in v))
    d = min(max(d_full, 0.0051), 0.8349)
    u = [c / d_full for c in v]
    l1, l2 = 0.42, 0.415
    ca = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
    sa = math.sqrt(max(0.0, 1 - ca * ca))
    hu = sum(h[i] * u[i] for i in range(3))
    b = [h[i] - u[i] * hu for i in range(3)]
    n = math.sqrt(sum(c * c for c in b))
    b = [c / n for c in b]
    kn = [hip[i] + u[i] * l1 * ca + b[i] * l1 * sa for i in range(3)]
    return kn, None, d_full


def _bird(arm=None):
    """Bird dog on all fours; arm = None (base), 'R' (right arm and left leg stretched) or 'L' (left arm and right leg)."""
    kw = dict(rot=(88, 0, 0), neck=(4, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0, 0, 0.5))
    t = tor(**kw, pin_to=pin_to)
    fts = kneel_feet(0.0)
    hnd = {"L": (0.2, -0.48, 0.045), "R": (-0.2, -0.48, 0.045)}
    if arm:
        a_side, l_side = arm, "L" if arm == "R" else "R"
        sh = t.shoulder(1 if a_side == "L" else -1)
        hnd[a_side] = (round(sh[0] * 0.8, 3), round(sh[1] - 0.52, 3), round(sh[2] + 0.0, 3))
        hp = t.hip(1 if l_side == "L" else -1)
        fts[l_side] = {"at": (round(hp[0] * 1.05, 3), round(hp[1] + 0.82, 3), round(hp[2] + 0.02, 3)), "pitch": 150}
    pose = P(**kw, pin_to=pin_to, feet=fts, hands=hnd, hands_flat=True)
    return lift(pose)


def _ham(k):
    """Hamstring stretch: left heel on a box, straight leg, torso hinges forward with a flat back and the hands slide along the shin."""
    rx = 4 + 62 * k
    kw = dict(rot=(rx, 0, 0), neck=(-10 * k, 0, 0), head=(-6 * k, 0, 0))
    t = tor(**kw, pin_to=("pelvis", HIP_MID, (0, 0.06 - 0.04 * k, 0.9)))
    hip, ank = t.hip(1), (0.1, -0.66, 0.47)
    hnd = {}
    for s_, x in (("L", 0.15), ("R", 0.05)):
        sh = t.shoulder(1 if s_ == "L" else -1)
        best = None
        for i in range(30, 100):
            u = i / 100
            p = [hip[0] + u * (ank[0] - hip[0]) + (x - 0.1), hip[1] + u * (ank[1] - hip[1]), hip[2] + u * (ank[2] - hip[2]) + 0.06]
            dd = math.dist(sh, p)
            if dd <= 0.52:
                best = p
        hnd[s_] = R3(best if best else (x, ank[1] + 0.3, ank[2] + 0.1))
    if k == 0:
        hnd = {"L": R3(t.on_pelvis((0.2, -0.1, 1.0))), "R": R3(t.on_pelvis((-0.2, -0.1, 1.0)))}
    pose = P(**kw, pin_to=("pelvis", HIP_MID, (0, 0.06 - 0.04 * k, 0.9)),
             feet={"L": {"at": ank, "pitch": -50}, "R": {"at": (-0.1, 0.0, 0.085)}}, hands=hnd)
    pose["hints"] = {"elbow": (0.6, 0.5, -0.6)}
    return pose


def _quad(k):
    """Standing quad stretch on the right leg: left heel pulled to the buttock and held by the left hand, right arm out for balance."""
    kw = dict(rot=(-10 - 3 * k, 0, 0), spine=(0, 0, -4), chest=(0, 0, -4), neck=(6, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0.0, 0.02, 0.92))
    t = tor(**kw, pin_to=pin_to)
    ank = (0.1, round(0.25 + 0.02 * k, 3), round(0.86 + 0.02 * k, 3))
    wr = (0.11, ank[1] + 0.0, ank[2] + 0.03)
    pose = P(**kw, pin_to=pin_to, feet={"L": {"at": ank, "pitch": 60}, "R": {"at": (-0.1, 0.0, 0.085)}},
             hands={"L": wr, "R": R3(t.on_chest((-0.45, -0.3, 1.38)))})
    pose["hints"] = {"knee.L": (0.1, -1, -0.3), "knee.R": (-0.1, -1, 0), "elbow.L": (0.6, 1, -0.3), "elbow.R": (-0.6, 0.3, -0.5)}
    return pose


def _lat(k):
    """Lat stretch: both hands on a post at hip height, arms straight, hips pushed back, chest sinking (k = 1 deeper)."""
    rx = 74 + 8 * k
    kw = dict(rot=(rx, 0, 0), neck=(-20, 0, 0), head=(-10, 0, 0))
    py = 0.1 + 0.0 * k
    t = tor(**kw, pin_to=("pelvis", HIP_MID, (0, py, 0.88 - 0.02 * k)))
    sh = t.shoulder(1)
    z = round(1.05 - 0.07 * k, 3)
    dy = math.sqrt(max(0.52 ** 2 - (0.07 - sh[0]) ** 2 - (z - sh[2]) ** 2, 0))
    y = round(sh[1] - dy, 3)
    pose = P(**kw, pin_to=("pelvis", HIP_MID, (0, py, 0.88 - 0.02 * k)), feet=feet(0.12, y=0.0),
             hands={"L": (0.07, y, z), "R": (-0.07, y, z)})
    pose["hints"] = {"elbow": (0.5, 0.5, -0.5), "knee": bh(kw["rot"], (0, -1, 0))}
    return pose, y


def _calf(k):
    """Calf stretch at the wall: back leg straight with the heel down, front knee bent, body leaning onto the wall."""
    hy, hz, rx = ((0.14, 0.72, 30), (0.18, 0.68, 36))[k]
    kw = dict(rot=(rx, 0, 0), neck=(-14, 0, 0), head=(-6, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0, hy, hz))
    t = tor(**kw, pin_to=pin_to)
    sh = t.shoulder(1)
    z = round(sh[2] + 0.04, 3)
    pose = P(**kw, pin_to=pin_to, feet={"L": {"at": (0.12, -0.2, 0.085)}, "R": {"at": (-0.12, 0.68, 0.085)}},
             hands={"L": (0.18, -0.62, z), "R": (-0.18, -0.62, z)})
    pose["hints"] = {"knee": bh(kw["rot"], (0.1, -1, 0.3)), "elbow": (0.5, 0.5, -0.5)}
    return pose


def _shf(k):
    """Standing hip flexor stretch in a split stance (left foot forward, right heel up): the pelvis tucks and glides forward."""
    kw = dict(rot=(-5 - 6 * k, 0, 0), chest=(-2 * k, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0, 0.1 - 0.07 * k, 0.8 - 0.02 * k))
    t = tor(**kw, pin_to=pin_to)
    pose = P(**kw, pin_to=pin_to, feet={"L": {"at": (0.12, -0.25, 0.085), "yaw": 4}, "R": toe_foot(-0.12, 0.46, 35)},
             hands={"L": R3(t.on_pelvis((0.21, -0.02, 1.04))), "R": R3(t.on_pelvis((-0.21, -0.02, 1.04)))})
    pose["hints"] = {"knee.L": (0.1, -1, 0.1), "knee.R": (-0.1, -1, 0), "elbow": (1, 0.4, 0)}
    return pose


def _fold(k):
    """Forward fold: knees soft, the torso hangs down in front of the legs, hands towards the floor."""
    kw = dict(rot=(108 + 4 * k, 0, 0), spine=(28 + 2 * k, 0, 0), chest=(40 + 2 * k, 0, 0), neck=(25, 0, 0), head=(10, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0, 0.08 - 0.01 * k, 0.9))
    t = tor(**kw, pin_to=pin_to)
    pose = P(**kw, pin_to=pin_to, feet=feet(0.12, y=0.0), hands={"L": hand_down(t.shoulder(1), dx=0.0, reach=0.52), "R": hand_down(t.shoulder(-1), dx=0.0, reach=0.52)}, hands_flat=True)
    pose["hints"] = {"knee": bh(kw["rot"], (0.1, -1, 0.5)), "elbow": (0.3, 0.5, -0.6)}
    return pose


def _opener(k):
    """Chest opener: hands clasped behind the back, arms straight, chest lifts (k = 1 arms higher, chest further open)."""
    kw = dict(rot=(0, 0, 0), spine=(-3 * k, 0, 0), chest=(-8 * k, 0, 0), neck=(-6 * k, 0, 0), head=(-4 * k, 0, 0))
    w = (0.05, 0.2, 0.95) if k == 0 else (0.05, 0.34, 1.07)
    return {"pelvis": {"at": (0, 0, 0.95)}, "feet": feet(0.12), "hands": hands(*w), **{kk: v for kk, v in P(**kw, at=(0, 0, 0.95)).items() if kk in ("spine", "chest", "neck", "head")}}


def _kneewall(k):
    """Knee to the wall: front foot flat, the knee glides over the toes towards the wall, back knee stays on the mat."""
    hy = -0.04 - 0.12 * k
    kw = dict(rot=(14, 0, 0), neck=(-8, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0, hy, 0.5))
    t = tor(**kw, pin_to=pin_to)
    wz = round(t.shoulder(1)[2] - 0.05, 3)
    pose = P(**kw, pin_to=pin_to, feet={"L": {"at": (0.1, -0.34, 0.085)}, "R": {"at": (-0.1, round(hy + 0.42, 3), 0.085), "pitch": 160}},
             hands={"L": (0.16, -0.58, wz), "R": (-0.16, -0.58, wz)})
    pose["hints"] = {"knee.L": (0.1, -1, 0.2), "knee.R": (0, -0.5, -1), "elbow": (0.5, 0.7, -0.5)}
    return lift(pose)


def _calfraise(k):
    """Slow calf raise on both feet: heels rise on the balls of the feet (k = 0 down, 1 up)."""
    pitch = 40 * k
    f = toe_foot(0.12, -0.08, pitch)
    z_up = f["at"][2] - 0.085
    return {"pelvis": {"at": (0, 0, round(0.95 + z_up, 3))}, "feet": {"L": f, "R": {**f, "at": (-0.12, f["at"][1], f["at"][2])}}, "hang_arms": True}


def _tib(k):
    """Tibialis raise: back and hips against the wall, legs straight out in front, heels stay down while the toes lift."""
    kw = dict(rot=(-6, 0, 0), neck=(4, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0, 0.08, 0.8))
    return {**P(**kw, pin_to=pin_to), "feet": feet(0.1, y=-0.26, z=0.085 + 0.02 * k, pitch=-38 * k), "hang_arms": True}


def _spanish(k):
    """Spanish squat: a band from a post in front loops behind the knees; the shins stay vertical, the hips sit back (k = 0 high, 1 held low)."""
    hy, hz = (0.0, 0.92) if k == 0 else (0.4, 0.52)
    kw = dict(rot=(-4 * k, 0, 0), neck=(-4 * k, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0, hy, hz))
    t = tor(**kw, pin_to=pin_to)
    ank = {"L": (0.13, 0.0, 0.085), "R": (-0.13, 0.0, 0.085)}
    mv = {}
    for s_, sd in (("L", 1), ("R", -1)):
        kn, _, _ = _leg(t.hip(sd), ank[s_], (0.1 * sd, -1, 0.0), t.Rp)
        mv["k" + s_] = (round(kn[0], 3), round(kn[1] + 0.07, 3), round(kn[2], 3))
    pose = P(**kw, pin_to=pin_to, feet={s_: {"at": ank[s_]} for s_ in "LR"},
             hands={"L": R3(t.on_chest((0.12, -0.5, 1.3))), "R": R3(t.on_chest((-0.12, -0.5, 1.3)))})
    pose["move"] = mv
    pose["hints"] = {"elbow": (0.4, 0.8, -0.3)}
    return pose


def _bridge_hold(k):
    """Glute bridge: shoulder blades stay on the mat, hips rise (k = 0 flat, 1 up, 1.25 squeeze a little higher)."""
    flat = tor(rot=(-90, 0, 0), neck=(8, 0, 0), pin_to=("pelvis", HIP_MID, (0, 0, 0.12)))
    anchor = flat.on_chest((0, 0.0, 1.33))
    kw = dict(rot=(-90 - 32 * k, 0, 0), spine=(20 * k, 0, 0), chest=(12 * k, 0, 0), neck=(8, 0, 0))
    pin_to = ("chest", (0, 0.0, 1.33), anchor)
    t = tor(**kw, pin_to=pin_to)
    hl, hr = hand_down(t.shoulder(1), dx=0.08, reach=0.5, fwd=-1), hand_down(t.shoulder(-1), dx=-0.08, reach=0.5, fwd=-1)
    pose = P(**kw, pin_to=pin_to, feet=feet(0.12, y=-0.36, z=0.085, yaw=6), hands={"L": hl, "R": hr}, hands_flat=True)
    pose["hints"] = {"knee": bh(kw["rot"], (0.1, -0.4, 1)), "elbow": (1, 0, 0)}
    return lift(pose)


def _squat_shift(x):
    """Deep squat seen from the front, hips shifted over one foot (x = +0.12 left, -0.12 right), palms together."""
    kw = dict(rot=(30, 0, 0), neck=(-10, 0, 0), head=(-6, 0, 0))
    pin_to = ("pelvis", HIP_MID, (x, 0.1, 0.33))
    t = tor(**kw, pin_to=pin_to)
    palms = {"L": R3(t.on_chest((0.04, -0.17, 1.27))), "R": R3(t.on_chest((-0.04, -0.17, 1.27)))}
    return P(**kw, pin_to=pin_to, feet=feet(0.26, yaw=30), hands=palms)


def _unit(v):
    n = math.sqrt(sum(c * c for c in v))
    return tuple(c / n for c in v)


def _along(p, d, length):
    return tuple(p[i] + length * d[i] for i in range(3))


def _legpose(t, rot, targets):
    """Leg targets from knee directions: targets = {side: (thigh_dir, shin_dir)} in world space. Returns feet dict and per-side knee hints (pelvis frame)."""
    fts, hints = {}, {}
    for s_, (td, sd) in targets.items():
        hip = t.hip(1 if s_ == "L" else -1)
        kn = _along(hip, _unit(td), 0.42)
        an = _along(kn, _unit(sd), 0.415)
        mid = tuple((hip[i] + an[i]) / 2 for i in range(3))
        fts[s_] = {"at": R3(an)}
        hints[f"knee.{s_}"] = bh(rot, tuple(kn[i] - mid[i] for i in range(3)))
    return fts, hints


def _hip9090(side):
    """90/90 hip rotation seen from the front-above: side +1 = right leg in front, left leg out to the side; 0 = the middle position
    (feet flat, knees up) the legs pass through when they switch."""
    kw = dict(rot=(-18, 0, 0), spine=(0, -8 * side, 0), chest=(0, -6 * side, 0), neck=(0, 6 * side, 0))
    pin_to = ("pelvis", HIP_MID, (0, 0.0, 0.115))
    t = tor(**kw, pin_to=pin_to)
    h = 0.075
    if side == 0:
        fts = feet(0.3, y=-0.42, z=0.085, yaw=10)
        hints = {"knee": (0.15, -0.5, 1)}
    else:
        r = 0.707
        tw = {"R": ((-r, -r, 0), (r, -r, 0)), "L": ((r, -r, 0), (r, r, 0))}
        if side < 0:
            tw = {"L": ((r, -r, 0), (-r, -r, 0)) if False else ((r, -r, 0), (-r, -r, 0)), "R": ((-r, -r, 0), (-r, r, 0))}
            tw = {"L": ((r, -r, 0), (-r, -r, 0)), "R": ((-r, -r, 0), (-r, r, 0))}
            tw = {"L": tw["L"], "R": tw["R"]}
        fts, hints = _legpose(t, kw["rot"], tw)
        for k in fts:
            fts[k]["at"] = (fts[k]["at"][0], fts[k]["at"][1], 0.06)
    shL, shR = t.shoulder(1), t.shoulder(-1)
    hnd = {"L": hand_down(shL, dx=0.12, reach=0.54, fwd=1), "R": hand_down(shR, dx=-0.12, reach=0.54, fwd=1)}
    pose = P(**kw, pin_to=pin_to, feet=fts, hands=hnd, hands_flat=True)
    pose["hints"] = hints if side else {"knee": (0.15, -0.5, 1)}
    return lift(pose)


def _lying_twist(side):
    """Lying spinal twist: shoulders flat with the arms out, the knees (hips and knees bent 90 degrees) drop to one side, the head turns the other way.
    side +1 = knees to the left, -1 = right, 0 = the knees held up in the middle."""
    phi = 55 * side
    kw = dict(rot=(-90, phi, 0), spine=(0, -0.4 * phi, 0), chest=(0, -0.6 * phi, 0), neck=(6, -32 * side, 0), head=(0, -12 * side, 0))
    pin_to = ("pelvis", HIP_MID, (0, 0, 0.15 if side else 0.12))
    t = tor(**kw, pin_to=pin_to)
    if side:
        sx = side
        # thighs fall towards the floor on that side (the lower leg first, the upper leg rests on it)
        low, up = ("L", "R") if side > 0 else ("R", "L")
        tw = {low: ((0.92 * sx, 0.38, 0.0), (-0.4 * sx, -0.9, 0.0)), up: ((0.85 * sx, 0.42, 0.22), (-0.4 * sx, -0.9, 0.0))}
        fts, hints = _legpose(t, kw["rot"], tw)
        for k in fts:
            a = fts[k]["at"]
            fts[k]["at"] = (a[0], a[1], max(a[2], 0.07))
        low_z = fts[low]["at"][2]
        fts[up]["at"] = (fts[up]["at"][0], fts[up]["at"][1], max(fts[up]["at"][2], low_z + 0.09))
    else:
        fts = {"L": {"at": (0.12, -0.14, 0.42)}, "R": {"at": (-0.12, -0.14, 0.42)}}
        hints = {"knee.L": bh(kw["rot"], (0.1, 0.6, 1)), "knee.R": bh(kw["rot"], (-0.1, 0.6, 1))}
    sh = {1: t.shoulder(1), -1: t.shoulder(-1)}
    hnd = {"L": (round(sh[1][0] + 0.52, 3), round(sh[1][1], 3), 0.06), "R": (round(sh[-1][0] - 0.52, 3), round(sh[-1][1], 3), 0.06)}
    pose = P(**kw, pin_to=pin_to, feet=fts, hands=hnd, hands_flat=True)
    pose["hints"] = {**hints, "elbow": (1, 0, 0)}
    return lift(pose)


def _open_book(stage):
    """Open book: side-lying on the right, hips and knees bent 90 degrees, arms stretched forward together; the top (left) arm
    sweeps up and over to the other side while the chest turns and the head follows (stage 0 closed, 1 arm up, 2 open)."""
    tw = (0, 40, 70)[stage]
    kw = dict(rot=(-90, -80, 0), spine=(0, tw * 0.4, 0), chest=(0, tw * 0.6, 0), neck=(4, tw * 0.3, 0), head=(0, tw * 0.15, 0))
    pin_to = ("pelvis", HIP_MID, (0, 0, 0.235))
    t = tor(**kw, pin_to=pin_to)
    fd = _vec(t.Rp, (0, -1, 0))  # body front after the roll
    tw_ = {"R": ((fd[0], 0.03, fd[2] - 0.05), (0.0, -1, 0.0)), "L": ((fd[0], 0.03, fd[2] - 0.2), (0.0, -1, 0.0))}
    fts, hints = _legpose(t, kw["rot"], tw_)
    bot = fts["R"]["at"][2]
    fts["R"]["at"] = (fts["R"]["at"][0], fts["R"]["at"][1], max(bot, 0.07))
    fts["L"]["at"] = (fts["L"]["at"][0], fts["L"]["at"][1], max(fts["L"]["at"][2], fts["R"]["at"][2] + 0.09))
    shL, shR = t.shoulder(1), t.shoulder(-1)
    wr = (round(shR[0] - 0.52, 3), round(shR[1], 3), 0.07)
    a = math.radians((8, 95, 165)[stage])
    wl = (round(shL[0] + 0.52 * -math.cos(a), 3), round(shL[1], 3), round(shL[2] + 0.52 * math.sin(a), 3))
    if stage == 0:
        tgt = (wr[0], wr[1], wr[2] + 0.1)
        v = [tgt[i] - shL[i] for i in range(3)]
        n = math.sqrt(sum(c * c for c in v))
        wl = R3(tuple(shL[i] + v[i] / n * min(n, 0.53) for i in range(3)))
    pose = P(**kw, pin_to=pin_to, feet=fts, hands={"L": wl, "R": wr}, hands_flat=True)
    pose["hints"] = {**hints, "elbow.L": (0.2, 0.5, 0.8), "elbow.R": (-0.2, 0.5, -0.8)}
    return lift(pose)


def _neck(side):
    """Neck tilt: ear towards the shoulder, the opposite shoulder drops (side +1 = tilt to the left, -1 = right)."""
    kw = dict(spine=(0, 0, 3 * side), chest=(0, 0, 2 * side), neck=(0, 0, -26 * side), head=(0, 0, -10 * side))
    t = tor(**kw, at=(0, 0, 0.95))
    hnd = {}
    for s_, sd in (("L", 1), ("R", -1)):
        sh = t.shoulder(sd)
        hnd[s_] = (round(sh[0] + 0.01 * sd, 3), round(sh[1] - 0.02, 3), round(sh[2] - 0.52, 3))
    return P(**kw, at=(0, 0, 0.95), feet=feet(0.12), hands=hnd)


def _roll(deg):
    """One shoulder roll backwards. The rig has no shoulder girdle, so the roll is shown by the chest tipping back and forth,
    the head staying level and the arms swinging with it (0 = up, 90 = back, 180 = down, 270 = forward)."""
    a = math.radians(deg)
    f = -9 * math.sin(a)                     # chest extends when the shoulders go back
    kw = dict(spine=(f * 0.4, 0, 0), chest=(f * 0.6, 0, 0), neck=(-f * 0.7, 0, 0), head=(-f * 0.3, 0, 0))
    t = tor(**kw, at=(0, 0, 0.95))
    hnd = {}
    for s_, sd in (("L", 1), ("R", -1)):
        sh = t.shoulder(sd)
        hnd[s_] = (round(sh[0] + 0.01 * sd, 3), round(sh[1] - 0.02 - 0.05 * math.sin(a), 3), round(sh[2] - 0.5 + 0.04 * math.cos(a), 3))
    return P(**kw, at=(0, 0, 0.95), feet=feet(0.12), hands=hnd)


def _breath(k):
    """Box breathing seated on a chair: the chest rises a little on the inhale (k = 1) and settles on the exhale."""
    kw = dict(rot=(0, 0, 0), spine=(-2 * k, 0, 0), chest=(-4 * k, 0, 0), neck=(2 * k, 0, 0))
    pin_to = ("pelvis", HIP_MID, (0, 0.0, 0.53 - 0.0))
    t = tor(**kw, pin_to=pin_to)
    pose = P(**kw, pin_to=pin_to, feet=feet(0.17, y=-0.38, yaw=8), hands={"L": (0.2, -0.17, 0.64), "R": (-0.2, -0.17, 0.64)})
    pose["hints"] = {"elbow": (0.5, 0.8, -0.3), "knee": (0.15, -1, 0)}
    return pose


EXERCISES = {
    "cat_cow": {
        "label": "Katze-Kuh",
        "muscles": ["upper_back", "abs"],
        "camera": {"az": 82, "el": 10},
        "props": [mat(-0.15, 1.5)],
        "hints": {"knee": (0.1, -1, 0), "elbow": (0.5, 0.5, -0.7)},
        "phases": [
            {"pose": _fours(66, 14, 22, 14, 8), "hold": 0.5, "move": 1.5},   # cat: back rounded
            {"pose": _fours(100, -12, -18, -14, -10), "hold": 0.5, "move": 1.5},  # cow: belly sinks
        ],
    },
    "child_pose": {
        "label": "Kindhaltung",
        "muscles": ["lats", "upper_back"],
        "camera": {"az": 70, "el": 22},
        "props": [mat(0.0, 1.5)],
        "hints": {"knee": bh((86, 0, 0), (1, -0.5, -0.2)), "elbow": (0.3, 0.2, 0.8)},
        "phases": [
            {"pose": _child(0), "hold": 1.2, "move": 1.5},
            {"pose": _child(1), "hold": 1.0, "move": 1.5},
        ],
    },
    "worlds_greatest": {
        "label": "Weltbeste Dehnung",
        "muscles": ["adductors", "glutes", "upper_back"],
        "camera": {"az": 38, "el": 12},
        "props": [mat(0.08, 1.7)],
        "hints": {"knee": bh((72, 0, 0), (0.3, -1, 0.5)), "elbow": (0.6, 0.6, -0.2)},
        "phases": [
            {"pose": _wgs(0), "hold": 0.6, "move": 0.8},
            {"pose": _wgs(1), "hold": 0, "move": 0.7},
            {"pose": _wgs(2), "hold": 1.0, "move": 0.7},
            {"pose": _wgs(1), "hold": 0, "move": 0.8},
        ],
    },
    "down_dog": {
        "label": "Herabschauender Hund",
        "muscles": ["hamstrings", "calves", "delts"],
        "camera": {"az": 75, "el": 10},
        "props": [mat(0.1, 1.7)],
        "hints": {"knee": bh((133, 0, 0), (0.1, -1, 0.5)), "elbow": (0.5, 0.5, -0.7)},
        "phases": [
            {"pose": _dog(None), "hold": 0.3, "move": 0.9},
            {"pose": _dog("L"), "hold": 0.3, "move": 0.9},
            {"pose": _dog(None), "hold": 0.3, "move": 0.9},
            {"pose": _dog("R"), "hold": 0.3, "move": 0.9},
        ],
    },
    "deep_squat_hold": {
        "label": "Tiefe Hocke",
        "muscles": ["adductors", "glutes", "quads"],
        "camera": {"az": 28, "el": 8},
        "hints": {"knee": bh((38, 0, 0), (0.7, -1, 0.1)), "elbow": (1, 0.2, -0.6)},
        "phases": [
            {"pose": _squat(0), "hold": 0.6, "move": 1.4},
            {"pose": _squat(1), "hold": 0.6, "move": 1.4},
        ],
    },
    "arm_circles": {
        "label": "Armkreisen",
        "muscles": ["delts", "upper_back"],
        "camera": {"az": 78, "el": 8},
        "phases": _circles(),
    },
    "hip_flexor_kneel": {
        "label": "Hüftbeuger-Dehnung kniend",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 82, "el": 10},
        "props": [mat(0.25, 1.3)],
        "phases": [
            {"pose": _hfk(0), "hold": 0.5, "move": 1.4},
            {"pose": _hfk(1), "hold": 1.0, "move": 1.4},
        ],
    },
    "pigeon": {
        "label": "Taube",
        "muscles": ["glutes", "adductors", "quads"],
        "camera": {"az": 55, "el": 18},
        "props": [mat(0.3, 1.7, width=0.9)],
        "phases": [
            {"pose": _pigeon(0), "hold": 0.5, "move": 1.8},
            {"pose": _pigeon(1), "hold": 1.0, "move": 1.6},
        ],
    },
    "frog": {
        "label": "Froschdehnung (Knie weit auseinander)",
        "muscles": ["adductors", "glutes"],
        "camera": {"az": 25, "el": 38},
        "props": [mat(0.15, 1.5, width=1.2)],
        "phases": [
            {"pose": _frog(0), "hold": 0.4, "move": 1.5},
            {"pose": _frog(1), "hold": 0.8, "move": 1.5},
        ],
    },
    "cossack": {
        "label": "Cossack Squat",
        "muscles": ["adductors", "glutes", "quads"],
        "camera": {"az": 14, "el": 8},
        "phases": [
            {"pose": _cossack(1), "hold": 0.4, "move": 0.9},
            {"pose": _cossack(-1), "hold": 0.4, "move": 0.9},
        ],
    },
    "thread_needle": {
        "label": "Thread the Needle",
        "muscles": ["upper_back", "delts"],
        "camera": {"az": 30, "el": 28},
        "props": [mat(-0.15, 1.5)],
        "hints": {"knee": (0.1, -1, 0)},
        "phases": [
            {"pose": _thread(0), "hold": 0.4, "move": 1.0},
            {"pose": _thread(1), "hold": 0, "move": 0.7},
            {"pose": _thread(2), "hold": 0.8, "move": 0.8},
            {"pose": _thread(1), "hold": 0, "move": 1.0},
        ],
    },
    "wall_angels": {
        "label": "Wandengel (Frontansicht)",
        "muscles": ["upper_back", "delts"],
        "camera": {"az": 12, "el": 6},
        "props": [{"type": "box", "center": (0, 0.185, 1.1), "dims": (1.3, 0.12, 2.2)}],
        "hints": {"elbow": (0.3, 0.3, -1)},
        "phases": [
            {"pose": _wall_angels(0), "hold": 0.3, "move": 1.3},
            {"pose": _wall_angels(1), "hold": 0.3, "move": 1.3},
        ],
    },
    "doorway_chest": {
        "label": "Brustdehnung im Türrahmen",
        "muscles": ["pecs", "delts"],
        "camera": {"az": 28, "el": 8},
        "props": [
            {"type": "box", "center": (0.57, 0.0, 1.05), "dims": (0.1, 0.16, 2.1)},
            {"type": "box", "center": (-0.57, 0.0, 1.05), "dims": (0.1, 0.16, 2.1)},
            {"type": "box", "center": (0.0, 0.0, 2.15), "dims": (1.24, 0.16, 0.1)},
        ],
        "phases": [
            {"pose": _door(0), "hold": 0.5, "move": 1.4},
            {"pose": _door(1), "hold": 0.9, "move": 1.4},
        ],
    },
    "band_dislocates": {
        "label": "Schulter-Dislocates mit Band",
        "muscles": ["delts", "upper_back", "pecs"],
        "camera": {"az": 60, "el": 10},
        "props": [{"type": "band", "a": "wrist.L", "b": "wrist.R"}],
        "phases": [{"pose": _dislocate(a), "hold": 0.1 if a in (20, 328) else 0, "move": 0.3} for a in (20, 60, 100, 140, 180, 220, 260, 300, 328, 300, 260, 220, 180, 140, 100, 60)],
    },
    "knees_chest": {
        "label": "Knie zur Brust",
        "muscles": ["glutes", "abs"],
        "camera": {"az": 75, "el": 14},
        "props": [mat(0.3, 1.9)],
        "hints": {"knee": bh((-90, 0, 0), (0, 0.6, 1)), "elbow": (1, -0.3, 0.3)},
        "phases": [
            {"pose": _knees_chest(0), "hold": 0.4, "move": 1.2},
            {"pose": _knees_chest(1), "hold": 0.4, "move": 1.2},
        ],
    },
    "bird_dog": {
        "label": "Bird Dog",
        "muscles": ["glutes", "core", "delts"],
        "camera": {"az": 70, "el": 12},
        "props": [mat(0.05, 2.3, cx=0.0)],
        "hints": {"knee": (0.1, -1, 0), "elbow": (0.5, 0.5, -0.7)},
        "phases": [
            {"pose": _bird(None), "hold": 0.2, "move": 1.1},
            {"pose": _bird("R"), "hold": 0.8, "move": 1.1},
            {"pose": _bird(None), "hold": 0.2, "move": 1.1},
            {"pose": _bird("L"), "hold": 0.8, "move": 1.1},
        ],
    },
    "hamstring_stretch": {
        "label": "Beinbeuger-Dehnung",
        "muscles": ["hamstrings", "calves"],
        "camera": {"az": 70, "el": 10},
        "props": [{"type": "box", "center": (0.1, -0.72, 0.2), "dims": (0.36, 0.34, 0.4)}],
        "hints": {"knee": (0.05, -1, 0.2)},
        "phases": [
            {"pose": _ham(0), "hold": 0.4, "move": 1.5},
            {"pose": _ham(1), "hold": 1.0, "move": 1.4},
        ],
    },
    "quad_stretch": {
        "label": "Quadrizeps-Dehnung",
        "muscles": ["quads"],
        "camera": {"az": 72, "el": 8},
        "phases": [
            {"pose": _quad(0), "hold": 0.6, "move": 1.4},
            {"pose": _quad(1), "hold": 0.9, "move": 1.4},
        ],
    },
    "lat_stretch": {
        "label": "Latissimus-Dehnung",
        "muscles": ["lats", "upper_back"],
        "camera": {"az": 62, "el": 10},
        "props": [{"type": "box", "center": (0, _lat(0)[1] - 0.06, 1.1), "dims": (0.14, 0.12, 2.2), "mat": "gear"}],
        "phases": [
            {"pose": _lat(0)[0], "hold": 0.4, "move": 1.4},
            {"pose": _lat(1)[0], "hold": 0.9, "move": 1.4},
        ],
    },
    "calf_wall": {
        "label": "Waden-Dehnung an der Wand",
        "muscles": ["calves"],
        "camera": {"az": 75, "el": 8},
        "props": [{"type": "box", "center": (0, -0.76, 1.1), "dims": (1.3, 0.12, 2.2)}],
        "phases": [
            {"pose": _calf(0), "hold": 0.5, "move": 1.4},
            {"pose": _calf(1), "hold": 0.9, "move": 1.4},
        ],
    },
    "standing_hip_flexor": {
        "label": "Stehende Hüftbeuger-Dehnung",
        "muscles": ["quads", "glutes"],
        "camera": {"az": 75, "el": 8},
        "phases": [
            {"pose": _shf(0), "hold": 0.5, "move": 1.4},
            {"pose": _shf(1), "hold": 0.9, "move": 1.4},
        ],
    },
    "forward_fold": {
        "label": "Vorbeuge hängen lassen",
        "muscles": ["hamstrings", "lats"],
        "camera": {"az": 70, "el": 8},
        "phases": [
            {"pose": _fold(0), "hold": 0.5, "move": 1.6},
            {"pose": _fold(1), "hold": 0.8, "move": 1.6},
        ],
    },
    "chest_opener": {
        "label": "Brustöffner (Hände hinter dem Rücken)",
        "muscles": ["pecs", "delts"],
        "camera": {"az": 105, "el": 10},
        "hints": {"elbow": (0.3, 1, -0.3)},
        "phases": [
            {"pose": _opener(0), "hold": 0.4, "move": 1.2},
            {"pose": _opener(1), "hold": 0.9, "move": 1.2},
        ],
    },
    "knee_to_wall": {
        "label": "Knie zur Wand",
        "muscles": ["calves"],
        "camera": {"az": 80, "el": 8},
        "props": [mat(-0.1, 1.4), {"type": "box", "center": (0, -0.7, 0.8), "dims": (1.1, 0.1, 1.6)}],
        "phases": [
            {"pose": _kneewall(0), "hold": 0.4, "move": 1.2},
            {"pose": _kneewall(1), "hold": 0.6, "move": 1.2},
        ],
    },
    "calf_raise_slow": {
        "label": "Wadenheben langsam",
        "muscles": ["calves"],
        "camera": {"az": 70, "el": 6},
        "phases": [
            {"pose": _calfraise(0), "hold": 0.4, "move": 3.0},
            {"pose": _calfraise(1), "hold": 0.8, "move": 3.0},
        ],
    },
    "tibialis_raise": {
        "label": "Tibialis heben (Rücken an der Wand)",
        "muscles": ["calves"],
        "camera": {"az": 72, "el": 8},
        "props": [{"type": "box", "center": (0, 0.26, 0.8), "dims": (1.1, 0.12, 1.6)}],
        "hints": {"knee": (0.05, -1, 0)},
        "phases": [
            {"pose": _tib(0), "hold": 0.3, "move": 0.7},
            {"pose": _tib(1), "hold": 0.4, "move": 0.7},
        ],
    },
    "spanish_squat_hold": {
        "label": "Spanish Squat halten",
        "muscles": ["quads"],
        "camera": {"az": 70, "el": 8},
        "props": [
            {"type": "box", "center": (0, -0.95, 0.6), "dims": (0.12, 0.12, 1.2), "mat": "gear"},
            {"type": "ball", "name": "kL", "radius": 0.012, "at": (0.13, 0.07, 0.5), "mat": "muscle"},
            {"type": "ball", "name": "kR", "radius": 0.012, "at": (-0.13, 0.07, 0.5), "mat": "muscle"},
            {"type": "band", "a": (0.0, -0.92, 0.5), "b": "prop:kL"},
            {"type": "band", "a": (0.0, -0.92, 0.5), "b": "prop:kR"},
            {"type": "band", "a": "prop:kL", "b": "prop:kR"},
        ],
        "hints": {"knee": (0.1, -1, 0)},
        "phases": [
            {"pose": _spanish(0), "hold": 0.5, "move": 1.6},
            {"pose": _spanish(1), "hold": 3.0, "move": 1.4},
        ],
    },
    "glute_bridge_hold": {
        "label": "Glute Bridge halten",
        "muscles": ["glutes", "hamstrings"],
        "camera": {"az": 74, "el": 12},
        "props": [mat(0.0, 1.9, cx=0.0)],
        "phases": [
            {"pose": _bridge_hold(0), "hold": 0.5, "move": 1.8},
            {"pose": _bridge_hold(1), "hold": 1.2, "move": 0.5},
            {"pose": _bridge_hold(1.15), "hold": 1.2, "move": 1.8},
        ],
    },
    "deep_squat_shift": {
        "label": "Tiefe Hocke mit Gewichtsverlagerung (Frontansicht)",
        "muscles": ["adductors", "glutes", "quads"],
        "camera": {"az": 12, "el": 8},
        "hints": {"knee": bh((30, 0, 0), (0.6, -1, 0.1)), "elbow": (1, 0.2, -0.6)},
        "phases": [
            {"pose": _squat_shift(0.12), "hold": 0.6, "move": 1.8},
            {"pose": _squat_shift(-0.12), "hold": 0.6, "move": 1.8},
        ],
    },
    "hip_90_90": {
        "label": "90/90 Hüftrotation",
        "muscles": ["glutes", "adductors", "abductors"],
        "camera": {"az": 8, "el": 42},
        "props": [mat(-0.1, 1.5, width=1.5)],
        "phases": [
            {"pose": _hip9090(1), "hold": 0.8, "move": 1.0},
            {"pose": _hip9090(0), "hold": 0.0, "move": 1.0},
            {"pose": _hip9090(-1), "hold": 0.8, "move": 1.0},
            {"pose": _hip9090(0), "hold": 0.0, "move": 1.0},
        ],
    },
    "open_book": {
        "label": "Offenes Buch",
        "muscles": ["upper_back", "pecs"],
        "camera": {"az": 12, "el": 26},
        "props": [mat(0.1, 1.9, width=1.6)],
        "phases": [
            {"pose": _open_book(0), "hold": 0.4, "move": 0.9},
            {"pose": _open_book(1), "hold": 0.0, "move": 0.7},
            {"pose": _open_book(2), "hold": 1.0, "move": 0.7},
            {"pose": _open_book(1), "hold": 0.0, "move": 0.9},
        ],
    },
    "lying_twist": {
        "label": "Liegende Drehdehnung",
        "muscles": ["abs", "glutes", "upper_back"],
        "camera": {"az": 8, "el": 40},
        "props": [mat(0.3, 1.9, width=1.7)],
        "phases": [
            {"pose": _lying_twist(1), "hold": 1.0, "move": 1.2},
            {"pose": _lying_twist(0), "hold": 0.0, "move": 1.2},
            {"pose": _lying_twist(-1), "hold": 1.0, "move": 1.2},
            {"pose": _lying_twist(0), "hold": 0.0, "move": 1.2},
        ],
    },
    "neck_tilt": {
        "label": "Nackenneigung",
        "muscles": ["upper_back"],
        "camera": {"az": 8, "el": 6},
        "phases": [
            {"pose": _neck(-1), "hold": 1.2, "move": 1.4},
            {"pose": _neck(1), "hold": 1.2, "move": 1.4},
        ],
    },
    "shoulder_rolls": {
        "label": "Schulterkreisen",
        "muscles": ["upper_back", "delts"],
        "camera": {"az": 62, "el": 6},
        "phases": [{"pose": _roll(d), "hold": 0, "move": 0.4} for d in range(0, 360, 45)],
    },
    "box_breathing": {
        "label": "Box Breathing",
        "muscles": ["core", "abs"],
        "camera": {"az": 40, "el": 8},
        "props": [{"type": "box", "center": (0, -0.03, 0.215), "dims": (0.4, 0.44, 0.43)}],
        "phases": [
            {"pose": _breath(0), "hold": 4.0, "move": 4.0},
            {"pose": _breath(1), "hold": 4.0, "move": 4.0},
        ],
    },
}
