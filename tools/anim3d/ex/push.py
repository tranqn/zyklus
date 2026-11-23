"""3D exercises: Pushing: chest, shoulders, triceps. One entry per pattern name of tools/anim (same keys)."""
from .common import ANKLE, feet, hands  # noqa: F401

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
}
