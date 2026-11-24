"""Exercise definitions for the 3D clips (pilot: five exercises).

A pose places the pelvis (hip centre, bone head) in world space with a world rotation applied to
the upright rest pose, bends spine/chest/neck/head locally (X = flex forward), and puts the IK
targets: feet (ankle position, yaw = toes out, pitch, follow_body = foot turns with the pelvis)
and hands (wrist positions) unless the hands grip a prop. `hints` give the direction knees and
elbows point to, in the body frame at rest (x outward, -y front, +y back, z up). Metres, Z up, the figure faces -Y.
Phases: pose, hold (s), move (s) to the next phase; the last phase moves back to the first.
"""

from ex import cardio, legs, mobility, pull, push

# every package owns its own file; names must be unique across packages
EXERCISES = {}
for _pkg in (legs, push, pull, mobility, cardio):
    _dup = set(EXERCISES) & set(_pkg.EXERCISES)
    assert not _dup, f"duplicate exercise names: {_dup}"
    EXERCISES.update(_pkg.EXERCISES)
