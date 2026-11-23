"""3D exercises: Pulling, arms and core. One entry per pattern name of tools/anim (same keys)."""
from .common import ANKLE, feet, hands  # noqa: F401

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
}
