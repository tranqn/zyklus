"""3D exercises: Pushing: chest, shoulders, triceps. One entry per pattern name of tools/anim (same keys)."""
from .common import ANKLE, feet, hands  # noqa: F401

# lying flat on the bench, head at +y (shared by the flyes)
_FLY_BASE = {"pelvis": {"at": (0, -0.12, 0.56), "rot": (-90, 0, 0)}, "head": (-8, 0, 0), "feet": feet(0.26, y=-0.52, follow_body=False)}

# standing, legs straight, used by the standing arm exercises
_STAND = {"pelvis": {"at": (0, 0, 0.95)}, "feet": feet(0.12)}
# seated on a machine: pelvis on the seat (top 0.43), thighs forward, shins down
_SEATED = {"pelvis": {"at": (0, 0, 0.54)}, "feet": feet(0.17, y=-0.38, yaw=8)}
_MACHINE_SEAT = [
    {"type": "box", "center": (0, -0.03, 0.215), "dims": (0.4, 0.44, 0.43)},            # seat
    {"type": "box", "center": (0, 0.2, 1.0), "dims": (0.42, 0.1, 0.62)},                  # back pad
    {"type": "box", "center": (0, 0.32, 0.8), "dims": (0.2, 0.1, 1.6), "mat": "gear"},   # frame behind the pad
]

# seated against an 80 degree backrest (pelvis on the seat, leaning back 10 degrees)
_BENCH_SEATED = {"pelvis": {"at": (0, 0, 0.53), "rot": (-10, 0, 0)}, "feet": feet(0.2, y=-0.35, yaw=8, follow_body=False)}
# standing in a split stance, torso leaned forward 14 degrees
_CABLE_LEAN = {
    "pelvis": {"at": (0, -0.05, 0.84), "rot": (14, 0, 0)},
    "feet": {"L": {"at": (0.12, -0.38, 0.085)}, "R": {"at": (-0.12, 0.22, 0.085)}},
}

# cable fly: split stance, torso leaned forward 10 degrees
_FLY_STAND = {
    "pelvis": {"at": (0, 0, 0.92), "rot": (10, 0, 0)},
    "feet": {"L": {"at": (0.12, -0.2, 0.085)}, "R": {"at": (-0.12, 0.15, 0.085)}},
}

EXERCISES = {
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
    "triceps_pushdown": {
        "label": "Trizepsdrücken am Kabel (Seil)",
        "muscles": ["triceps"],
        "camera": {"az": 62, "el": 8},
        "props": [{"type": "pulley", "name": "pulley", "at": (0, -0.5, 2.05)}, {"type": "handle", "rope": True}, {"type": "cable", "a": "prop:pulley", "b": "hands"}],
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.05, 0.95), "rot": (8, 0, 0)}, "feet": feet(0.12, y=0.05), "hands": {"L": (0.1, -0.23, 1.2), "R": (-0.1, -0.23, 1.2)}}, "hold": 0.2, "move": 0.9},
            {"pose": {"pelvis": {"at": (0, 0.05, 0.95), "rot": (8, 0, 0)}, "feet": feet(0.12, y=0.05), "hands": {"L": (0.12, -0.08, 0.88), "R": (-0.12, -0.08, 0.88)}}, "hold": 0.3, "move": 1.0},
        ],
    },

    # ---- batch 1: seated / lying presses and flyes ----
    "chest_press_machine": {
        "label": "Brustpresse (Maschine)",
        "muscles": ["pecs", "triceps", "delts"],
        "camera": {"az": 58, "el": 10},
        "props": [
            {"type": "box", "center": (0, -0.03, 0.215), "dims": (0.4, 0.44, 0.43)},            # seat
            {"type": "box", "center": (0, 0.2, 1.0), "dims": (0.42, 0.1, 0.62)},                  # back pad
            {"type": "box", "center": (0, 0.32, 0.8), "dims": (0.2, 0.1, 1.6), "mat": "gear"},   # frame behind the pad
            {"type": "handle", "hands": "both"},
            {"type": "lever", "a": (0.36, 0.3, 1.0), "b": "wrist.L"},
            {"type": "lever", "a": (-0.36, 0.3, 1.0), "b": "wrist.R"},
        ],
        "hints": {"elbow": (0.5, 0.6, -0.5)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0, 0.54)}, "feet": feet(0.17, y=-0.38, yaw=8), "hands": hands(0.25, -0.2, 1.0)}, "hold": 0.2, "move": 1.0},
            {"pose": {"pelvis": {"at": (0, 0, 0.54)}, "feet": feet(0.17, y=-0.38, yaw=8), "hands": hands(0.22, -0.5, 1.0)}, "hold": 0.25, "move": 1.1},
        ],
    },
    "incline_press": {
        "label": "Schrägbankdrücken",
        "muscles": ["pecs", "delts", "triceps"],
        "camera": {"az": 62, "el": 16},
        # backrest 30 degrees above horizontal, hinged at y = -0.21
        "props": [{"type": "barbell"}, {"type": "bench", "center": (0, 0, 0.4), "dims": (0.3, 1.4, 0.1), "incline": 30, "hinge_y": -0.21}],
        "grip": {"prop": "bar", "dx": 0.3},
        "hints": {"elbow": (0.6, 0.8, 0.1)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, -0.252, 0.572), "rot": (-60, 0, 0)}, "feet": feet(0.24, y=-0.72, follow_body=False), "bar": (0, 0.1, 1.31)}, "hold": 0.3, "move": 1.3},
            {"pose": {"pelvis": {"at": (0, -0.252, 0.572), "rot": (-60, 0, 0)}, "feet": feet(0.24, y=-0.72, follow_body=False), "bar": (0, -0.02, 0.93)}, "hold": 0.1, "move": 1.0},
        ],
    },
    "shoulder_press": {
        "label": "Schulterdrücken (sitzend, Kurzhanteln)",
        "muscles": ["delts", "triceps"],
        "camera": {"az": 32, "el": 10},
        # upright backrest (80 degrees), dumbbells go from shoulder height to above the head
        "props": [{"type": "dumbbells", "hands": "both"}, {"type": "bench", "center": (0, 0.35, 0.38), "dims": (0.34, 1.3, 0.1), "incline": 80, "hinge_y": 0.15}],
        "hints": {"elbow": (0.9, 0.2, -0.4)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0, 0.53), "rot": (-10, 0, 0)}, "feet": feet(0.2, y=-0.35, yaw=8, follow_body=False), "hands": hands(0.32, 0.04, 1.26)}, "hold": 0.2, "move": 1.0},
            {"pose": {"pelvis": {"at": (0, 0, 0.53), "rot": (-10, 0, 0)}, "feet": feet(0.2, y=-0.35, yaw=8, follow_body=False), "hands": hands(0.2, 0.03, 1.5)}, "hold": 0.25, "move": 1.1},
        ],
    },
    "fly_bench_db": {
        "label": "Fliegende (Kurzhantel, Bank)",
        "muscles": ["pecs", "delts"],
        "camera": {"az": 180, "el": 32},
        "props": [{"type": "dumbbells", "hands": "both"}, {"type": "bench", "center": (0, 0.2, 0.22), "dims": (0.3, 1.15, 0.44)}],
        # arms stay slightly bent and open like a hug: elbows point out and down. The wrists follow an arc
        # (radius 0.53 around the shoulder), hence the middle key pose on the way down and up.
        "hints": {"elbow": (0.7, 0.7, -0.2)},
        "phases": [
            {"pose": {**_FLY_BASE, "hands": hands(0.16, 0.33, 1.083)}, "hold": 0.2, "move": 0.55},
            {"pose": {**_FLY_BASE, "hands": hands(0.545, 0.33, 0.954)}, "hold": 0, "move": 0.55},
            {"pose": {**_FLY_BASE, "hands": hands(0.718, 0.32, 0.514)}, "hold": 0.3, "move": 0.55},
            {"pose": {**_FLY_BASE, "hands": hands(0.545, 0.33, 0.954)}, "hold": 0, "move": 0.55},
        ],
    },
    "skullcrusher": {
        "label": "Stirndrücken (SZ-Stange)",
        "muscles": ["triceps"],
        "camera": {"az": 125, "el": 28},
        "props": [{"type": "barbell"}, {"type": "bench", "center": (0, 0.2, 0.22), "dims": (0.3, 1.15, 0.44)}],
        "grip": {"prop": "bar", "dx": 0.15},
        # upper arms stay vertical, only the forearms move; elbows point up
        "hints": {"elbow": (0.15, -1.0, 0.2)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, -0.12, 0.56), "rot": (-90, 0, 0)}, "head": (-8, 0, 0), "feet": feet(0.26, y=-0.52, follow_body=False), "bar": (0, 0.36, 1.07)}, "hold": 0.25, "move": 1.0},
            {"pose": {"pelvis": {"at": (0, -0.12, 0.56), "rot": (-90, 0, 0)}, "head": (-8, 0, 0), "feet": feet(0.26, y=-0.52, follow_body=False), "bar": (0, 0.5, 0.78)}, "hold": 0.1, "move": 0.9},
        ],
    },

    # ---- batch 2: lateral raises and the pec deck ----
    # The wrists follow an arc around the shoulder (radius 0.53, arms slightly bent), hence one middle key
    # pose on the way up and on the way down. Shoulder at (0.19, 0.01, 1.41); elbows lead: point out and up.
    "lateral_raise": {
        "label": "Seitheben (Kurzhanteln)",
        "muscles": ["delts"],
        "camera": {"az": 14, "el": 8},
        "props": [{"type": "dumbbells", "hands": "both"}],
        "hints": {"elbow": (0.6, 0.1, 0.6)},
        "phases": [
            {"pose": {**_STAND, "hands": hands(0.264, -0.02, 0.885)}, "hold": 0.2, "move": 0.5},
            {"pose": {**_STAND, "hands": hands(0.59, -0.03, 1.062)}, "hold": 0, "move": 0.5},
            {"pose": {**_STAND, "hands": hands(0.72, -0.05, 1.41)}, "hold": 0.25, "move": 0.6},
            {"pose": {**_STAND, "hands": hands(0.59, -0.03, 1.062)}, "hold": 0, "move": 0.6},
        ],
    },
    "lateral_raise_cable": {
        "label": "Seitheben am Kabel",
        "muscles": ["delts"],
        "camera": {"az": 14, "el": 8},
        # one arm works (left), the cable comes from low on the right and crosses in front of the body;
        # the free hand rests on the hip
        "props": [{"type": "pulley", "name": "pulley", "at": (-0.6, -0.3, 0.2)}, {"type": "handle", "hands": "L"}, {"type": "cable", "a": "prop:pulley", "b": "wrist.L"}],
        "hints": {"elbow": (0.6, 0.1, 0.6)},
        "phases": [
            {"pose": {**_STAND, "hands": {"L": (0.14, -0.12, 0.9), "R": (-0.2, -0.02, 1.0)}}, "hold": 0.2, "move": 0.5},
            {"pose": {**_STAND, "hands": {"L": (0.563, -0.043, 1.037), "R": (-0.2, -0.02, 1.0)}}, "hold": 0, "move": 0.5},
            {"pose": {**_STAND, "hands": {"L": (0.72, -0.05, 1.41), "R": (-0.2, -0.02, 1.0)}}, "hold": 0.25, "move": 0.6},
            {"pose": {**_STAND, "hands": {"L": (0.563, -0.043, 1.037), "R": (-0.2, -0.02, 1.0)}}, "hold": 0, "move": 0.6},
        ],
    },
    "lateral_raise_machine": {
        "label": "Seitheben (Maschine)",
        "muscles": ["delts"],
        "camera": {"az": 25, "el": 10},
        # elbows bent 90 degrees, pads on the upper arms; the levers swing out to shoulder height
        "props": [
            *_MACHINE_SEAT,
            {"type": "handle", "hands": "both"},
            {"type": "pad", "bone": "upperarm.L", "at": (0.28, 0.02, 1.27), "dims": (0.04, 0.1, 0.2)},
            {"type": "pad", "bone": "upperarm.R", "at": (-0.28, 0.02, 1.27), "dims": (0.04, 0.1, 0.2)},
            {"type": "lever", "a": (0.5, 0.32, 1.0), "b": "elbow.L"},
            {"type": "lever", "a": (-0.5, 0.32, 1.0), "b": "elbow.R"},
        ],
        "hints": {"elbow": (0.5, 0.8, -0.2)},
        "phases": [
            {"pose": {**_SEATED, "hands": hands(0.265, -0.25, 0.72)}, "hold": 0.2, "move": 1.0},
            {"pose": {**_SEATED, "hands": hands(0.48, -0.25, 1.0)}, "hold": 0.25, "move": 1.1},
        ],
    },
    "lateral_raise_band": {
        "label": "Seitheben mit Band",
        "muscles": ["delts"],
        "camera": {"az": 14, "el": 8},
        "props": [{"type": "handle", "hands": "both"}, {"type": "band", "a": (0.12, -0.05, 0.03), "b": "wrist.L"}, {"type": "band", "a": (-0.12, -0.05, 0.03), "b": "wrist.R"}],
        "hints": {"elbow": (0.6, 0.1, 0.6)},
        "phases": [
            {"pose": {**_STAND, "hands": hands(0.264, -0.02, 0.885)}, "hold": 0.2, "move": 0.5},
            {"pose": {**_STAND, "hands": hands(0.59, -0.03, 1.062)}, "hold": 0, "move": 0.5},
            {"pose": {**_STAND, "hands": hands(0.72, -0.05, 1.41)}, "hold": 0.25, "move": 0.6},
            {"pose": {**_STAND, "hands": hands(0.59, -0.03, 1.062)}, "hold": 0, "move": 0.6},
        ],
    },
    "pec_deck": {
        "label": "Butterfly-Maschine",
        "muscles": ["pecs", "delts"],
        "camera": {"az": 20, "el": 14},
        # elbows at shoulder height, forearms vertical against the pads; the arms sweep in a horizontal arc
        "props": [
            *_MACHINE_SEAT,
            {"type": "handle", "hands": "both"},
            {"type": "lever", "a": "elbow.L", "b": "wrist.L", "radius": 0.052},  # padded forearm rests
            {"type": "lever", "a": "elbow.R", "b": "wrist.R", "radius": 0.052},
        ],
        "hints": {"elbow": (0.3, -0.2, -1.0)},
        "phases": [
            {"pose": {**_SEATED, "hands": hands(0.474, 0.07, 1.26)}, "hold": 0.2, "move": 0.55},
            {"pose": {**_SEATED, "hands": hands(0.41, -0.176, 1.26)}, "hold": 0, "move": 0.55},
            {"pose": {**_SEATED, "hands": hands(0.15, -0.278, 1.26)}, "hold": 0.4, "move": 0.6},
            {"pose": {**_SEATED, "hands": hands(0.41, -0.176, 1.26)}, "hold": 0, "move": 0.6},
        ],
    },

    # ---- batch 3: overhead presses and overhead triceps ----
    "press_standing_barbell": {
        "label": "Schulterdrücken stehend (Langhantel)",
        "muscles": ["delts", "triceps"],
        "camera": {"az": 62, "el": 8},
        "props": [{"type": "barbell"}],
        "grip": {"prop": "bar", "dx": 0.22},
        # front rack: elbows forward under the bar; the bar passes close in front of the face, then the
        # head moves through under it
        "hints": {"elbow": (0.4, -0.7, -0.2)},
        "phases": [
            {"pose": {**_STAND, "feet": feet(0.13), "bar": (0, -0.16, 1.47)}, "hold": 0.25, "move": 0.55},
            {"pose": {**_STAND, "feet": feet(0.13), "bar": (0, -0.19, 1.68)}, "hold": 0, "move": 0.6},
            {"pose": {**_STAND, "feet": feet(0.13), "bar": (0, 0.02, 1.93)}, "hold": 0.3, "move": 1.2},
        ],
    },
    "press_kettlebell": {
        "label": "Schulterdrücken (Kettlebell)",
        "muscles": ["delts", "triceps"],
        "camera": {"az": 38, "el": 8},
        # one-arm press (left): bell in the rack beside the forearm, free arm hangs
        "props": [{"type": "kettlebell", "hands": "goblet"}],
        "hints": {"elbow": (0.0, -1.0, -0.2)},
        "phases": [
            {"pose": {**_STAND, "hands": {"L": (0.21, -0.14, 1.47), "R": (-0.22, 0.0, 0.91)}}, "hold": 0.25, "move": 1.1},
            {"pose": {**_STAND, "hands": {"L": (0.2, 0.0, 1.92), "R": (-0.22, 0.0, 0.91)}}, "hold": 0.3, "move": 1.2},
        ],
    },
    "press_band": {
        "label": "Schulterdrücken mit Band",
        "muscles": ["delts", "triceps"],
        "camera": {"az": 30, "el": 8},
        # stand on the band, handles from shoulder height to above the head
        "props": [{"type": "handle", "hands": "both"}, {"type": "band", "a": (0.14, -0.05, 0.03), "b": "wrist.L"}, {"type": "band", "a": (-0.14, -0.05, 0.03), "b": "wrist.R"}],
        "hints": {"elbow": (0.5, -0.2, -1.0)},
        "phases": [
            {"pose": {**_STAND, "feet": feet(0.14), "hands": hands(0.28, -0.08, 1.52)}, "hold": 0.25, "move": 1.0},
            {"pose": {**_STAND, "feet": feet(0.14), "hands": hands(0.2, 0.0, 1.93)}, "hold": 0.3, "move": 1.1},
        ],
    },
    "triceps_overhead_cable": {
        "label": "Überkopf-Trizepsstrecken am Kabel",
        "muscles": ["triceps"],
        "camera": {"az": 75, "el": 8},
        # back to the cable, split stance, torso leaned forward; the elbows stay beside the head and the
        # forearms swing from behind the head to straight overhead (arc around the elbow)
        "props": [{"type": "pulley", "name": "pulley", "at": (0, 0.6, 2.0)}, {"type": "handle", "rope": True}, {"type": "cable", "a": "prop:pulley", "b": "hands"}],
        "hints": {"elbow": (0.4, -0.3, 0.8)},
        "phases": [
            {"pose": {**_CABLE_LEAN, "hands": hands(0.05, -0.07, 1.42)}, "hold": 0.15, "move": 0.55},
            {"pose": {**_CABLE_LEAN, "hands": hands(0.03, -0.1, 1.72)}, "hold": 0, "move": 0.5},
            {"pose": {**_CABLE_LEAN, "hands": hands(0.12, -0.31, 1.8)}, "hold": 0.3, "move": 0.5},
            {"pose": {**_CABLE_LEAN, "hands": hands(0.03, -0.1, 1.72)}, "hold": 0, "move": 0.55},
        ],
    },
    "triceps_overhead": {
        "label": "Überkopf-Trizepsstrecken (Kurzhantel)",
        "muscles": ["triceps"],
        "camera": {"az": 70, "el": 10},
        # seated against an upright backrest, one dumbbell held vertically in both hands. The dumbbell is
        # built from blocks on the left hand (it continues the forearm beyond the fingers).
        "props": [
            {"type": "bench", "center": (0, 0.25, 0.38), "dims": (0.34, 1.1, 0.1), "incline": 80, "hinge_y": 0.15},
            {"type": "pad", "bone": "hand.L", "at": (0.2, 0.0, 0.79), "dims": (0.1, 0.1, 0.045), "mat": "plate"},
            {"type": "pad", "bone": "hand.L", "at": (0.2, 0.0, 0.7), "dims": (0.035, 0.035, 0.14), "mat": "gear"},
            {"type": "pad", "bone": "hand.L", "at": (0.2, 0.0, 0.61), "dims": (0.1, 0.1, 0.045), "mat": "plate"},
        ],
        "hints": {"elbow": (0.4, -0.3, 0.8)},
        "phases": [
            {"pose": {**_BENCH_SEATED, "hands": hands(0.03, 0.22, 1.12)}, "hold": 0.15, "move": 0.5},
            {"pose": {**_BENCH_SEATED, "hands": hands(0.03, 0.17, 1.45)}, "hold": 0, "move": 0.5},
            {"pose": {**_BENCH_SEATED, "hands": hands(0.03, 0.1, 1.5)}, "hold": 0.3, "move": 0.5},
            {"pose": {**_BENCH_SEATED, "hands": hands(0.03, 0.17, 1.45)}, "hold": 0, "move": 0.5},
        ],
    },

    # ---- batch 4: push-up variations, pike, bench dips ----
    "push_up_feet_elevated": {
        "label": "Liegestütze mit erhöhten Füßen",
        "muscles": ["pecs", "triceps", "delts"],
        "camera": {"az": 72, "el": 14},
        # toes on a bench (top 0.35), hands on the floor; the body stays straight from shoulders to toes
        "props": [{"type": "box", "center": (0, 0.98, 0.175), "dims": (0.5, 0.56, 0.35)}],
        "hints": {"elbow": (0.5, 0.5, -0.7)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, -0.061, 0.555), "rot": (87.5, 0, 0)}, "head": (-10, 0, 0), "feet": feet(0.1, y=0.8, z=0.5, follow_body=True, pitch=-25), "hands": hands(0.26, -0.56, 0.045), "hands_flat": True}, "hold": 0.25, "move": 1.2},
            {"pose": {"pelvis": {"at": (0, -0.048, 0.338), "rot": (102.3, 0, 0)}, "head": (-10, 0, 0), "feet": feet(0.1, y=0.8, z=0.5, follow_body=True, pitch=-25), "hands": hands(0.26, -0.56, 0.045), "hands_flat": True}, "hold": 0.1, "move": 1.0},
        ],
    },
    "push_up_deficit": {
        "label": "Decline-Defizit-Liegestütze",
        "muscles": ["pecs", "triceps", "delts"],
        "camera": {"az": 72, "el": 14},
        # toes on a bench, hands on two blocks (10 cm): the chest goes below the hands
        "props": [
            {"type": "box", "center": (0, 0.98, 0.175), "dims": (0.5, 0.56, 0.35)},
            {"type": "box", "center": (0.26, -0.56, 0.05), "dims": (0.22, 0.26, 0.1)},
            {"type": "box", "center": (-0.26, -0.56, 0.05), "dims": (0.22, 0.26, 0.1)},
        ],
        "hints": {"elbow": (0.5, 0.5, -0.7)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, -0.054, 0.617), "rot": (83.4, 0, 0)}, "head": (-10, 0, 0), "feet": feet(0.1, y=0.8, z=0.5, follow_body=True, pitch=-25), "hands": hands(0.26, -0.56, 0.145), "hands_flat": True}, "hold": 0.25, "move": 1.2},
            {"pose": {"pelvis": {"at": (0, -0.046, 0.363), "rot": (100.4, 0, 0)}, "head": (-10, 0, 0), "feet": feet(0.1, y=0.8, z=0.5, follow_body=True, pitch=-25), "hands": hands(0.26, -0.56, 0.145), "hands_flat": True}, "hold": 0.25, "move": 1.2},
        ],
    },
    "pike": {
        "label": "Pike-Liegestütze",
        "muscles": ["delts", "triceps"],
        "camera": {"az": 72, "el": 12},
        # inverted V: hips high, legs straight, feet flat; the head goes down between the hands
        "hints": {"elbow": (0.5, 0.5, -0.7)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.143, 0.806), "rot": (133, 0, 0)}, "feet": feet(0.1, y=0.53), "hands": hands(0.25, -0.41, 0.045), "hands_flat": True}, "hold": 0.25, "move": 1.1},
            {"pose": {"pelvis": {"at": (0, -0.045, 0.661), "rot": (143, 0, 0)}, "feet": feet(0.1, y=0.53), "hands": hands(0.25, -0.41, 0.045), "hands_flat": True}, "hold": 0.2, "move": 1.1},
        ],
    },
    "bench_dips": {
        "label": "Bankdips",
        "muscles": ["triceps", "delts"],
        "camera": {"az": 62, "el": 12},
        # hands grip the box edge behind the hips; the hips hang about 10 cm in front of the box front
        # (y = 0.30) and travel straight down until the upper arms are roughly parallel to the floor
        # (elbows about 95 degrees); legs extended forward with the heels on the floor
        "props": [{"type": "box", "center": (0, 0.525, 0.225), "dims": (0.5, 0.45, 0.45)}],
        "hints": {"elbow": (0.2, 1.0, -0.2)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.085, 0.544), "rot": (-6, 0, 0)}, "feet": feet(0.12, y=-0.5), "hands": hands(0.22, 0.32, 0.485), "hands_flat": True}, "hold": 0.25, "move": 1.0},
            {"pose": {"pelvis": {"at": (0, 0.085, 0.344), "rot": (-6, 0, 0)}, "feet": feet(0.12, y=-0.5), "hands": hands(0.22, 0.32, 0.485), "hands_flat": True}, "hold": 0.15, "move": 1.0},
        ],
    },
    # ---- batch 5: parallel-bar dips (bars at 1.2 m, hands on top, legs hang with bent knees) ----
    "dips_chest": {
        "label": "Dips (Brustfokus)",
        "muscles": ["pecs", "triceps", "delts"],
        "camera": {"az": 75, "el": 8},
        # torso leaned forward 25 -> 40 degrees, upper arms parallel to the floor at the bottom
        "props": [{"type": "dip_bars", "y": 0, "z": 1.2, "width": 0.55, "length": 0.9}],
        "hints": {"elbow": (0.35, 1.0, -0.4)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.155, 1.349), "rot": (25, 0, 0)}, "feet": feet(0.08, y=0.4, z=0.6, follow_body=True), "hands": hands(0.275, 0, 1.23)}, "hold": 0.25, "move": 1.0},
            {"pose": {"pelvis": {"at": (0, -0.002, 1.141), "rot": (40, 0, 0)}, "feet": feet(0.08, y=0.45, z=0.5, follow_body=True), "hands": hands(0.275, 0, 1.23)}, "hold": 0.1, "move": 0.9},
        ],
    },
    "dips_triceps": {
        "label": "Dips (Trizepsfokus)",
        "muscles": ["triceps", "delts", "pecs"],
        "camera": {"az": 75, "el": 8},
        # torso upright, elbows point back, full lockout at the top
        "props": [{"type": "dip_bars", "y": 0, "z": 1.2, "width": 0.55, "length": 0.9}],
        "hints": {"elbow": (0.35, 1.0, -0.4)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.014, 1.31), "rot": (3, 0, 0)}, "feet": feet(0.08, y=0.3, z=0.62, follow_body=True), "hands": hands(0.275, 0, 1.23)}, "hold": 0.25, "move": 1.0},
            {"pose": {"pelvis": {"at": (0, 0.014, 1.1), "rot": (3, 0, 0)}, "feet": feet(0.08, y=0.3, z=0.5, follow_body=True), "hands": hands(0.275, 0, 1.23)}, "hold": 0.1, "move": 0.9},
        ],
    },

    # ---- batch 6: cable crossover ----
    "fly_front": {
        "label": "Fliegende / Crossover am Kabel",
        "muscles": ["pecs", "delts"],
        "camera": {"az": 20, "el": 12},
        # slightly leaned forward, split stance, high pulleys on both sides; the hands sweep in an arc
        # (radius 0.53 around the shoulder, elbows slightly bent) from open behind the body to together
        # in front of the chest, hence the middle key pose each way
        "props": [
            {"type": "pulley", "name": "pulleyL", "at": (0.9, 0.1, 1.9)},
            {"type": "pulley", "name": "pulleyR", "at": (-0.9, 0.1, 1.9)},
            {"type": "handle", "hands": "both"},
            {"type": "cable", "a": "prop:pulleyL", "b": "wrist.L"},
            {"type": "cable", "a": "prop:pulleyR", "b": "wrist.R"},
        ],
        "hints": {"elbow": (0.5, 0.0, -0.8)},
        "phases": [
            {"pose": {**_FLY_STAND, "hands": hands(0.712, 0.022, 1.315)}, "hold": 0.2, "move": 0.55},
            {"pose": {**_FLY_STAND, "hands": hands(0.551, -0.458, 1.315)}, "hold": 0, "move": 0.55},
            {"pose": {**_FLY_STAND, "hands": hands(0.062, -0.584, 1.315)}, "hold": 0.3, "move": 0.6},
            {"pose": {**_FLY_STAND, "hands": hands(0.551, -0.458, 1.315)}, "hold": 0, "move": 0.6},
        ],
    },
    # ---- equipment variants (12/2026) ----
    "incline_press_db": {
        "label": "Schrägbankdrücken (Kurzhanteln)",
        "muscles": ["pecs", "delts", "triceps"],
        "camera": {"az": 62, "el": 16},
        # same bench and lean as incline_press; the dumbbells start wide beside the chest and meet above it
        "props": [{"type": "dumbbells", "hands": "both"}, {"type": "bench", "center": (0, 0, 0.4), "dims": (0.3, 1.4, 0.1), "incline": 30, "hinge_y": -0.21}],
        "hints": {"elbow": (0.8, 0.6, 0.1)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, -0.252, 0.572), "rot": (-60, 0, 0)}, "feet": feet(0.24, y=-0.72, follow_body=False), "hands": hands(0.16, 0.1, 1.31)}, "hold": 0.3, "move": 1.3},
            {"pose": {"pelvis": {"at": (0, -0.252, 0.572), "rot": (-60, 0, 0)}, "feet": feet(0.24, y=-0.72, follow_body=False), "hands": hands(0.32, 0.0, 0.95)}, "hold": 0.1, "move": 1.0},
        ],
    },
    "incline_press_machine": {
        "label": "Schrägbank-Brustpresse (Maschine)",
        "muscles": ["pecs", "delts", "triceps"],
        "camera": {"az": 62, "el": 16},
        # incline seat; two lever arms swing from pivots low behind the backrest up to the handles
        "props": [
            {"type": "bench", "center": (0, 0, 0.4), "dims": (0.3, 1.4, 0.1), "incline": 30, "hinge_y": -0.21},
            {"type": "box", "center": (0, 0.62, 0.55), "dims": (0.9, 0.12, 0.12), "mat": "gear"},
            {"type": "handle", "hands": "both"},
            {"type": "lever", "a": (0.42, 0.62, 0.55), "b": "wrist.L"},
            {"type": "lever", "a": (-0.42, 0.62, 0.55), "b": "wrist.R"},
        ],
        "hints": {"elbow": (0.7, 0.7, 0.1)},
        "phases": [
            {"pose": {"pelvis": {"at": (0, -0.252, 0.572), "rot": (-60, 0, 0)}, "feet": feet(0.24, y=-0.72, follow_body=False), "hands": hands(0.22, 0.1, 1.31)}, "hold": 0.3, "move": 1.2},
            {"pose": {"pelvis": {"at": (0, -0.252, 0.572), "rot": (-60, 0, 0)}, "feet": feet(0.24, y=-0.72, follow_body=False), "hands": hands(0.3, 0.0, 0.96)}, "hold": 0.1, "move": 1.0},
        ],
    },
    "shoulder_press_machine": {
        "label": "Schulterpresse (Maschine)",
        "muscles": ["delts", "triceps"],
        "camera": {"az": 32, "el": 10},
        # upright machine seat, handles from shoulder height to overhead; the levers pivot behind the back pad
        "props": [
            *_MACHINE_SEAT,
            {"type": "box", "center": (0, 0.36, 1.62), "dims": (0.9, 0.1, 0.1), "mat": "gear"},
            {"type": "handle", "hands": "both"},
            {"type": "lever", "a": (0.42, 0.36, 1.62), "b": "wrist.L"},
            {"type": "lever", "a": (-0.42, 0.36, 1.62), "b": "wrist.R"},
        ],
        "hints": {"elbow": (0.9, 0.2, -0.4)},
        "phases": [
            {"pose": {**_SEATED, "hands": hands(0.32, 0.02, 1.24)}, "hold": 0.2, "move": 1.0},
            {"pose": {**_SEATED, "hands": hands(0.22, 0.0, 1.5)}, "hold": 0.25, "move": 1.1},
        ],
    },
    "triceps_pushdown_band": {
        "label": "Trizepsdrücken mit Band",
        "muscles": ["triceps"],
        "camera": {"az": 62, "el": 8},
        # band looped over a bar above the door frame, same stance and path as the cable pushdown
        "props": [
            {"type": "pullup_bar", "at": (0, -0.5, 2.1), "length": 1.0},
            {"type": "handle", "hands": "both"},
            {"type": "band", "a": (0.04, -0.5, 2.1), "b": "wrist.L"},
            {"type": "band", "a": (-0.04, -0.5, 2.1), "b": "wrist.R"},
        ],
        "phases": [
            {"pose": {"pelvis": {"at": (0, 0.05, 0.95), "rot": (8, 0, 0)}, "feet": feet(0.12, y=0.05), "hands": {"L": (0.1, -0.23, 1.2), "R": (-0.1, -0.23, 1.2)}}, "hold": 0.2, "move": 0.9},
            {"pose": {"pelvis": {"at": (0, 0.05, 0.95), "rot": (8, 0, 0)}, "feet": feet(0.12, y=0.05), "hands": {"L": (0.12, -0.08, 0.88), "R": (-0.12, -0.08, 0.88)}}, "hold": 0.3, "move": 1.0},
        ],
    },
    "fly_front_band": {
        "label": "Fliegende mit Band",
        "muscles": ["pecs", "delts"],
        "camera": {"az": 20, "el": 12},
        # bands anchored on two posts behind the body at chest height, same arc as the cable crossover
        "props": [
            {"type": "box", "center": (0.85, 0.35, 0.8), "dims": (0.08, 0.08, 1.6), "mat": "gear"},
            {"type": "box", "center": (-0.85, 0.35, 0.8), "dims": (0.08, 0.08, 1.6), "mat": "gear"},
            {"type": "handle", "hands": "both"},
            {"type": "band", "a": (0.81, 0.35, 1.32), "b": "wrist.L"},
            {"type": "band", "a": (-0.81, 0.35, 1.32), "b": "wrist.R"},
        ],
        "hints": {"elbow": (0.5, 0.0, -0.8)},
        "phases": [
            {"pose": {**_FLY_STAND, "hands": hands(0.712, 0.022, 1.315)}, "hold": 0.2, "move": 0.55},
            {"pose": {**_FLY_STAND, "hands": hands(0.551, -0.458, 1.315)}, "hold": 0, "move": 0.55},
            {"pose": {**_FLY_STAND, "hands": hands(0.062, -0.584, 1.315)}, "hold": 0.3, "move": 0.6},
            {"pose": {**_FLY_STAND, "hands": hands(0.551, -0.458, 1.315)}, "hold": 0, "move": 0.6},
        ],
    },
}
