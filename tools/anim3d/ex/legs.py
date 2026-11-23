"""3D exercises: Legs and hips. One entry per pattern name of tools/anim (same keys)."""
from .common import ANKLE, feet, hands  # noqa: F401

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
}
