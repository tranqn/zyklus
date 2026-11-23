"""Shared helpers for the exercise definitions (see ../exercises.py for the format)."""

ANKLE = 0.085


def feet(x=0.12, y=0.0, z=ANKLE, yaw=0, **kw):
    """Both ankles: x = half the stance width, yaw = toes turned out (degrees)."""
    return {"L": {"at": (x, y, z), "yaw": yaw, **kw}, "R": {"at": (-x, y, z), "yaw": yaw, **kw}}


def hands(x, y, z):
    """Both wrists mirrored at +-x."""
    return {"L": (x, y, z), "R": (-x, y, z)}
