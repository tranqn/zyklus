"""Exercise definitions for the 3D clips (pilot: five exercises).

A pose places the pelvis (hip centre, bone head) in world space with a world rotation applied to
the upright rest pose, bends spine/chest/neck/head locally (X = flex forward), and puts the IK
targets: feet (ankle position, yaw = toes out, pitch, follow_body = foot turns with the pelvis)
and hands (wrist positions) unless the hands grip a prop. `hints` give the direction knees and
elbows point to, in the body frame at rest (x outward, -y front, +y back, z up). Metres, Z up, the figure faces -Y.
Phases: pose, hold (s), move (s) to the next phase; the last phase moves back to the first.
"""

ANKLE = 0.085


def feet(x=0.12, y=0.0, z=ANKLE, yaw=0, **kw):
    return {"L": {"at": (x, y, z), "yaw": yaw, **kw}, "R": {"at": (-x, y, z), "yaw": yaw, **kw}}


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
            {"pose": {"pelvis": {"at": (0, 0, 0.95)}, "feet": feet(0.12)}, "hold": 0.3, "move": 1.4},
            {"pose": {"pelvis": {"at": (0, 0.2, 0.87), "rot": (80, 0, 0)}, "neck": (-6, 0, 0), "head": (-6, 0, 0), "feet": feet(0.12)}, "hold": 0.2, "move": 1.1},
        ],
    },
    "bench_press": {
        "label": "Bankdrücken",
        "muscles": ["pecs", "triceps", "delts"],
        "camera": {"az": 68, "el": 22},
        "props": [{"type": "barbell"}, {"type": "bench", "center": (0, 0.2, 0.22), "dims": (0.3, 1.15, 0.44)}],
        "grip": {"prop": "bar", "dx": 0.3},
        # elbows go down beside the bench and a little out
        "hints": {"elbow": (0.7, 0.7, 0.0)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, -0.12, 0.56), "rot": (-90, 0, 0)}, "head": (-8, 0, 0), "feet": feet(0.26, y=-0.52, follow_body=False), "bar": (0, 0.36, 1.06)}, "hold": 0.3, "move": 1.3},
            {"pose": {"pelvis": {"at": (0, -0.12, 0.56), "rot": (-90, 0, 0)}, "head": (-8, 0, 0), "feet": feet(0.26, y=-0.52, follow_body=False), "bar": (0, 0.24, 0.7)}, "hold": 0.1, "move": 1.0},
        ],
    },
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
    "push_up": {
        "label": "Liegestütz",
        "muscles": ["pecs", "triceps"],
        "camera": {"az": 72, "el": 14},
        "grip": None,
        # elbows about 45 degrees from the body, pointing towards the feet
        "hints": {"elbow": (0.5, 0.5, -0.7)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, -0.081, 0.448), "rot": (74, 0, 0)}, "head": (-10, 0, 0), "feet": feet(0.1, y=0.75, z=0.21, follow_body=True, pitch=-25), "hands": {"L": (0.26, -0.56, 0.045), "R": (-0.26, -0.56, 0.045)}, "hands_flat": True}, "hold": 0.25, "move": 1.2},
            {"pose": {"pelvis": {"at": (0, -0.113, 0.261), "rot": (86.6, 0, 0)}, "head": (-10, 0, 0), "feet": feet(0.1, y=0.75, z=0.21, follow_body=True, pitch=-25), "hands": {"L": (0.26, -0.56, 0.045), "R": (-0.26, -0.56, 0.045)}, "hands_flat": True}, "hold": 0.1, "move": 1.0},
        ],
    },
}
