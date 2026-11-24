// Pose helpers shared by the pattern files. Poses use a hip position plus angles or IK targets (see rig.mjs).
// Angles: 0 = up, 90 = forward (figure faces right), 180 = down, 270 = back.

import { dir, FLOOR_Y, ik, LEN, shoulderFrom } from './rig.mjs'

export const ANKLE_Y = FLOOR_Y - 6
export const X = 180
export const hangArms = [180, 180]
export const feet = (x = X, y = ANKLE_Y) => ({ ik: [x, y], bend: 'fwd', foot: 90 })

export const hands = (x, y, bend = 'fwd') => ({ ik: [x, y], bend })
/** face-down straight body; hip y/x and torso angle from the toe pivot (see push_up) */
export const plank = (hipY, hipX, torso) => ({
  torso,
  armN: hands(104, FLOOR_Y - 4),
  armF: hands(104, FLOOR_Y - 4),
  legN: { ik: [318, ANKLE_Y], bend: 'back', foot: 160 },
  legF: { ik: [318, ANKLE_Y], bend: 'back', foot: 160 },
  root: { by: 'hip', at: [hipX, hipY] },
})

/** standing, arms down */
export const stand = (over = {}) => ({ torso: 0, armN: hangArms, armF: hangArms, legN: feet(), legF: feet(), root: { by: 'hip', at: [X - 4, ANKLE_Y - 150] }, ...over })

/** hip position for a body that pivots around a fixed shoulder (dragon flag) */
export const hipFromShoulder = (sx, sy, torso) => {
  const d = dir(torso)
  return [sx - d[0] * LEN.torso, sy - d[1] * LEN.torso]
}
/** lying on the upper back, hands gripping behind the head, body straight or tucked */
export const flag = (torso, legN, legF) => ({
  torso,
  armN: hands(32, FLOOR_Y - 8, 'fwd'),
  armF: hands(36, FLOOR_Y - 8, 'fwd'),
  legN,
  legF,
  root: { by: 'hip', at: hipFromShoulder(72, FLOOR_Y - 26, torso) },
})

export const seatedLegs = (hipX, footX = hipX + 70) => ({ legN: feet(footX), legF: feet(footX - 6) })


// ---- mobility helpers ----
export const KNEE_Y = FLOOR_Y - 9
/** kneeling leg: thigh down to the knee on the floor, shin flat behind it */
export const kneel = (thigh = 180) => [thigh, 270, 270]
/** on hands and knees: knee under the hip; armN/armF default to hands on the floor below the shoulder */
export const quad = (torso, over = {}) => {
  const hip = over.hip ?? [150, KNEE_Y - LEN.thigh]
  const d = dir(torso)
  const sx = hip[0] + d[0] * LEN.torso
  return { torso, armN: hands(sx, FLOOR_Y - 6, 'fwd'), armF: hands(sx - 4, FLOOR_Y - 6, 'fwd'), legN: kneel(), legF: kneel(), ...over, root: { by: 'hip', at: hip } }
}
/** front view standing legs (see pull_apart) */
export const frontLegs = { legN: [172, 178, 90], legF: [188, 182, 270] }


// ---- strength helpers (builder A) ----
/** face-down straight body on the toes (ankle lifted so the toes rest on the floor); torso is the angle from the ankle to the head */
export const TOE = [326, FLOOR_Y - 30]
export const toePlank = (torso, handX = 96) => {
  const d = dir(torso)
  return {
    torso,
    armN: hands(handX, FLOOR_Y - 4),
    armF: hands(handX, FLOOR_Y - 4),
    legN: { ik: TOE, bend: 'back', foot: 160 },
    legF: { ik: TOE, bend: 'back', foot: 160 },
    root: { by: 'hip', at: [TOE[0] + d[0] * (LEN.thigh + LEN.shin), TOE[1] + d[1] * (LEN.thigh + LEN.shin)] },
  }
}
/** hip for a body whose shoulder is fixed and whose lower back (`torso`) and chest differ (glute bridge) */
export const hipFromShoulder2 = (sx, sy, torso, chest, len = LEN.torso) => {
  const a = dir(torso)
  const b = dir(chest)
  return [sx - (b[0] + a[0]) * (len / 2), sy - (b[1] + a[1]) * (len / 2)]
}

// ---- helpers added in the mobility pass ----
/** arm angles [upper, fore] that bring the hand to `target` for a body hanging from `hip` (uses the LEN at call time) */
export const armTo = (hip, torso, chest, target, bend = 'back') => ik(shoulderFrom(hip, { torso, chest }), target, LEN.upperArm, LEN.forearm, bend)
/** kneeling leg whose ankle stays on the floor while the hip moves (the knee is solved by IK and stays on the floor) */
export const kneelAt = (ankleX) => ({ ik: [ankleX, KNEE_Y], bend: 'fwd', foot: 270 })
/** kneeling leg with the knee fixed at kneeX: the hip sits at hipX, its height and the thigh angle follow */
export const kneelHip = (kneeX, hipX) => {
  const dx = hipX - kneeX
  const dy = Math.sqrt(LEN.thigh * LEN.thigh - dx * dx)
  return { hip: [hipX, KNEE_Y - dy], leg: [180 + (Math.asin(dx / LEN.thigh) * 180) / Math.PI, 270, 270] }
}
/** hip of a body that leans like a plank over a straight leg: ankle at (ankleX, floor), leg length `reach`, `lean` degrees from vertical */
export const leanHip = (ankleX, lean, reach = 150) => {
  const d = dir(lean)
  return [ankleX + d[0] * reach, ANKLE_Y - d[1] * -reach]
}
/** seated, front view: feet on the floor `dx` px beside the centre line, knees out to the sides */
export const seatedFront = (dx) => ({
  legN: { ik: [X + dx, FLOOR_Y - 8], bend: 'fwd', foot: 90 },
  legF: { ik: [X - dx, FLOOR_Y - 8], bend: 'back', foot: 270 },
})
/** dragon flag on a bench: upper back flat on the bench top (y 301), hands grip the bench end behind the head */
export const benchFlag = (torso, legN, legF) => ({
  torso,
  chest: 270,
  armN: hands(28, 296, 'back'),
  armF: hands(32, 298, 'back'),
  legN,
  legF,
  root: { by: 'hip', at: hipFromShoulder2(72, 286, torso, 270) },
})

// ---- helpers added by builder C (variant patterns) ----
/**
 * face-down straight body with the toes (ankle at `toe`) resting somewhere other than the floor (feet on a bench):
 * the shoulder sits at height `shoulderY`, the torso angle follows from the body length; hands at `hand`
 */
export const plankTo = (toe, shoulderY, hand) => {
  const L = LEN.thigh + LEN.shin + LEN.torso
  const dy = shoulderY - toe[1]
  const dx = -Math.sqrt(L * L - dy * dy)
  const torso = (((Math.atan2(dx, -dy) * 180) / Math.PI) + 360) % 360
  const d = dir(torso)
  const leg = { ik: toe, bend: 'back', foot: 160 }
  return {
    torso,
    armN: hands(hand[0], hand[1]),
    armF: hands(hand[0], hand[1]),
    legN: leg,
    legF: leg,
    root: { by: 'hip', at: [toe[0] + d[0] * (LEN.thigh + LEN.shin), toe[1] + d[1] * (LEN.thigh + LEN.shin)] },
  }
}
