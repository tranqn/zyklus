// Mobility patterns for the routines in src/domain/activities.ts (see poses.mjs, check.mjs).
// Angles: 0 = up, 90 = forward (figure faces right), 180 = down, 270 = back.
/* eslint-disable no-unused-vars */
import { dir, FLOOR_Y, LEN } from './rig.mjs'
import { ANKLE_Y, X, hangArms, feet, hands, plank, stand, hipFromShoulder, flag, seatedLegs, KNEE_Y, kneel, quad, frontLegs, armTo, kneelAt, kneelHip, leanHip } from './poses.mjs'

export const MOBILITY = {
  // ---- added 2026-10-28: mobility routines (domain/activities.ts) ----
  // hands and knees stay put, the spine alone rounds (cat) and sags (cow); arms are a little shorter so they stay straight
  cat_cow: {
    label: 'Katze-Kuh',
    len: { upperArm: 50, forearm: 46 },
    phases: [
      { pose: { torso: 98, chest: 64, armN: hands(236, 313, 'back'), armF: hands(232, 313, 'back'), legN: kneel(), legF: kneel(), root: { by: 'hip', at: [150, KNEE_Y - LEN.thigh] } }, hold: 0.5, move: 1.4 },
      { pose: { torso: 50, chest: 108, armN: hands(236, 313, 'back'), armF: hands(232, 313, 'back'), legN: kneel(), legF: kneel(), root: { by: 'hip', at: [150, KNEE_Y - LEN.thigh] } }, hold: 0.5, move: 1.4 },
    ],
  },

  // sitting on the heels: thigh forward to the knee on the floor, shin flat back, chest on the thighs
  // sitting on the heels (ankle fixed, knee solved by IK), chest on the thighs, arms stretched forward on the floor
  child_pose: {
    label: 'Kindhaltung',
    phases: [
      { pose: { torso: 106, armN: hands(332, FLOOR_Y - 6, 'back'), armF: hands(332, FLOOR_Y - 6, 'back'), legN: kneelAt(131), legF: kneelAt(131), root: { by: 'hip', at: [138, 273] } }, hold: 0.8, move: 1.6 },
      { pose: { torso: 103, armN: hands(329, FLOOR_Y - 6, 'back'), armF: hands(329, FLOOR_Y - 6, 'back'), legN: kneelAt(131), legF: kneelAt(131), root: { by: 'hip', at: [134, 272] } }, hold: 0.8, move: 1.6 },
    ],
  },

  // deep lunge: both hands inside the front foot, then the near arm opens towards the ceiling
  // deep lunge: both hands inside the front foot, then the near arm sweeps forwards and up to the ceiling and back
  worlds_greatest: {
    label: 'Weltbeste Dehnung',
    phases: (() => {
      const legs = { legN: { ik: [234, ANKLE_Y], bend: 'fwd', foot: 90 }, legF: { ik: [24, 296], bend: 'fwd', foot: 150 } }
      const far = hands(212, FLOOR_Y - 8, 'back')
      const low = { torso: 70, armN: armTo([152, 250], 70, 70, [218, FLOOR_Y - 8]), armF: far, ...legs, root: { by: 'hip', at: [152, 250] } }
      const swing = { torso: 66, chest: 60, armN: [128, 112], armF: far, ...legs, root: { by: 'hip', at: [152, 252] } }
      const open = { torso: 70, chest: 50, armN: [8, 4], armF: far, ...legs, root: { by: 'hip', at: [152, 256] } }
      return [
        { pose: low, hold: 0.5, move: 0.8 },
        { pose: swing, move: 0.7 },
        { pose: open, hold: 0.8, move: 0.7 },
        { pose: swing, move: 0.8 },
      ]
    })(),
  },
  // hips high, hands and feet fixed; the knees bend alternately (the other leg stays straight)
  down_dog: {
    label: 'Herabschauender Hund',
    phases: (() => {
      const dog = (legN, legF) => ({ torso: 131, chest: 140, armN: hands(292, FLOOR_Y - 6, 'back'), armF: hands(288, FLOOR_Y - 6, 'back'), legN, legF, root: { by: 'hip', at: [140, 192] } })
      const straightN = { ik: [60, ANKLE_Y], bend: 'fwd', foot: 90 }
      const straightF = { ik: [56, ANKLE_Y], bend: 'fwd', foot: 90 }
      const bentN = { ik: [86, ANKLE_Y - 20], bend: 'fwd', foot: 140 }
      const bentF = { ik: [82, ANKLE_Y - 20], bend: 'fwd', foot: 140 }
      return [
        { pose: dog(straightN, straightF), hold: 0.3, move: 0.9 },
        { pose: dog(bentN, straightF), hold: 0.3, move: 0.9 },
        { pose: dog(straightN, straightF), hold: 0.3, move: 0.9 },
        { pose: dog(straightN, bentF), hold: 0.3, move: 0.9 },
      ]
    })(),
  },
  // heels down, palms together in front of the chest, elbows inside the knees
  deep_squat_hold: {
    label: 'Tiefe Hocke',
    phases: [
      { pose: stand({ torso: 26, armN: [165, 40], armF: [168, 44], root: { by: 'hip', at: [X - 34, ANKLE_Y - 52] } }), hold: 0.6, move: 1.4 },
      { pose: stand({ torso: 20, armN: [160, 36], armF: [163, 40], root: { by: 'hip', at: [X - 32, ANKLE_Y - 58] } }), hold: 0.6, move: 1.4 },
    ],
  },
  // 16 steps per circle keep the speed even; one circle forwards, one backwards (figure scaled so the raised arms fit)
  arm_circles: {
    label: 'Armkreisen',
    scale: 0.8,
    step: 0.035,
    phases: (() => {
      const at = (a) => stand({ armN: [a, a], armF: [a, a], root: { by: 'hip', at: [X - 4, ANKLE_Y - 150 * 0.8] } })
      const n = 16
      const forward = Array.from({ length: n }, (_, i) => (180 - (360 / n) * i + 360) % 360)
      const backward = Array.from({ length: n }, (_, i) => (180 + (360 / n) * i) % 360)
      return [...forward, ...backward].map((a) => ({ pose: at(a), move: 0.14 }))
    })(),
  },
  // half kneeling: the back knee stays on the floor, the pelvis glides forward over the front foot
  hip_flexor_kneel: {
    label: 'Hüftbeuger-Dehnung kniend',
    phases: (() => {
      const a = kneelHip(146, 178)
      const b = kneelHip(146, 192)
      const front = { ik: [248, ANKLE_Y], bend: 'fwd', foot: 90 }
      return [
        { pose: { torso: 0, armN: [172, 168], armF: [170, 166], legN: front, legF: a.leg, root: { by: 'hip', at: a.hip } }, hold: 0.5, move: 1.4 },
        { pose: { torso: 354, armN: [168, 164], armF: [166, 162], legN: front, legF: b.leg, root: { by: 'hip', at: b.hip } }, hold: 0.8, move: 1.4 },
      ]
    })(),
  },
  // front leg folded across, back leg stretched behind; the chest sinks forward until the forearms rest on the floor
  // front leg folded across (shin foreshortened to the floor), back leg stretched behind; the chest sinks forward onto the forearms
  pigeon: {
    label: 'Taube',
    phases: [
      { pose: { torso: 30, chest: 15, armN: hands(226, FLOOR_Y - 8, 'back'), armF: hands(220, FLOOR_Y - 8, 'back'), legN: [98, 262, 270], legF: [261, 261, 270], root: { by: 'hip', at: [190, 293] } }, hold: 0.5, move: 1.8 },
      { pose: { torso: 60, chest: 76, armN: hands(340, FLOOR_Y - 9, 'back'), armF: hands(334, FLOOR_Y - 9, 'back'), legN: [98, 262, 270], legF: [261, 261, 270], root: { by: 'hip', at: [190, 293] } }, hold: 0.9, move: 1.6 },
    ],
  },
  // knees wide (not visible from the side), hips glide back over the heels while the arms stay stretched forward
  // knees wide (not visible from the side), hips glide back over the heels while the arms stay stretched forward
  frog: {
    label: 'Froschdehnung (Knie weit auseinander)',
    phases: (() => {
      const leg = { ik: [86, KNEE_Y - 3], bend: 'fwd', foot: 270 }
      return [
        { pose: { torso: 80, armN: hands(296, FLOOR_Y - 6, 'back'), armF: hands(292, FLOOR_Y - 6, 'back'), legN: leg, legF: leg, root: { by: 'hip', at: [160, KNEE_Y - 3 - LEN.thigh] } }, hold: 0.4, move: 1.5 },
        { pose: { torso: 100, chest: 104, armN: hands(296, FLOOR_Y - 6, 'back'), armF: hands(292, FLOOR_Y - 6, 'back'), legN: leg, legF: leg, root: { by: 'hip', at: [110, 250] } }, hold: 0.6, move: 1.5 },
      ]
    })(),
  },
  cossack: {
    label: 'Cossack Squat (Frontansicht)',
    phases: [
      { pose: { torso: 0, armN: [168, 172], armF: [192, 188], legN: { ik: [280, ANKLE_Y], bend: 'fwd', foot: 0 }, legF: { ik: [80, ANKLE_Y], bend: 'back', foot: 270 }, root: { by: 'hip', at: [130, 285] } }, hold: 0.4, move: 0.9 },
      { pose: { torso: 0, armN: [168, 172], armF: [192, 188], legN: { ik: [280, ANKLE_Y], bend: 'fwd', foot: 90 }, legF: { ik: [80, ANKLE_Y], bend: 'back', foot: 270 }, root: { by: 'hip', at: [180, 240] } }, move: 0.9 },
      { pose: { torso: 0, armN: [168, 172], armF: [192, 188], legN: { ik: [280, ANKLE_Y], bend: 'fwd', foot: 90 }, legF: { ik: [80, ANKLE_Y], bend: 'back', foot: 0 }, root: { by: 'hip', at: [230, 285] } }, hold: 0.4, move: 0.9 },
      { pose: { torso: 0, armN: [168, 172], armF: [192, 188], legN: { ik: [280, ANKLE_Y], bend: 'fwd', foot: 90 }, legF: { ik: [80, ANKLE_Y], bend: 'back', foot: 270 }, root: { by: 'hip', at: [180, 240] } }, move: 0.9 },
    ],
  },
  // supporting arm stays planted, the near arm opens to the ceiling and then threads under the chest
  thread_needle: {
    label: 'Thread the Needle',
    phases: (() => {
      const hip = [150, KNEE_Y - LEN.thigh]
      const base = { legN: kneel(), legF: kneel(), armF: hands(236, FLOOR_Y - 9, 'back'), root: { by: 'hip', at: hip } }
      return [
        { pose: { ...base, torso: 76, chest: 68, armN: [356, 358] }, hold: 0.4, move: 1.5 },
        { pose: { ...base, torso: 96, chest: 104, armN: armTo(hip, 96, 104, [172, FLOOR_Y - 9]) }, hold: 0.6, move: 1.4 },
      ]
    })(),
  },
  // front view, back against the wall (drawn as a panel); arms slide from goalpost to a Y
  wall_angels: {
    label: 'Wandengel (Frontansicht)',
    scale: 0.8,
    props: [{ type: 'block', x: X, y: 168, w: 150, h: 300 }],
    phases: [
      { pose: stand({ armN: [118, 12], armF: [242, 348], ...frontLegs, root: { by: 'hip', at: [X, ANKLE_Y - 151 * 0.8] } }), hold: 0.3, move: 1.3 },
      { pose: stand({ armN: [34, 22], armF: [326, 338], ...frontLegs, root: { by: 'hip', at: [X, ANKLE_Y - 151 * 0.8] } }), hold: 0.3, move: 1.3 },
    ],
  },
  // forearm against the frame, the body steps through so the arm ends up behind the chest
  doorway_chest: {
    label: 'Brustdehnung im Türrahmen',
    accept: { elbow: 'Arm seitlich zum Türrahmen abgespreizt, der Ellbogen zeigt in der Seitenansicht scheinbar falsch herum' },
    props: [{ type: 'block', x: 124, y: 172, w: 10, h: 300 }],
    phases: [
      { pose: stand({ armN: hands(134, 30, 'fwd'), armF: [176, 176], legN: feet(212), legF: feet(156), root: { by: 'hip', at: [180, ANKLE_Y - 148] } }), hold: 0.5, move: 1.4 },
      { pose: stand({ torso: 6, armN: hands(134, 30, 'fwd'), armF: [172, 172], legN: feet(212), legF: feet(156), root: { by: 'hip', at: [192, ANKLE_Y - 146] } }), hold: 0.9, move: 1.4 },
    ],
  },

  // wide grip, straight arms from the thighs over the head to behind the hips (figure scaled so the raised arms fit)
  band_dislocates: {
    label: 'Schulter-Dislocates mit Band',
    scale: 0.8,
    props: [{ type: 'band', at: 'handN', to: 'handF', front: true }],
    phases: (() => {
      const at = (a) => stand({ armN: [a, a], armF: [a + 28, a + 28], root: { by: 'hip', at: [X - 4, ANKLE_Y - 150 * 0.8] } })
      return [
        { pose: at(160), hold: 0.2, move: 0.7 },
        { pose: at(60), move: 0.7 },
        { pose: at(320), move: 0.7 },
        { pose: at(212), hold: 0.2, move: 0.7 },
        { pose: at(320), move: 0.7 },
        { pose: at(60), move: 0.7 },
      ]
    })(),
  },
  // lying on the back, hands around the shins, the pelvis rocks a little
  knees_chest: {
    label: 'Knie zur Brust',
    phases: (() => {
      const lie = (torso, hip, kneeN, kneeF, hand) => ({ torso, armN: hands(hand[0], hand[1], 'back'), armF: hands(hand[0] - 4, hand[1] + 2, 'back'), legN: kneeN, legF: kneeF, root: { by: 'hip', at: hip } })
      return [
        { pose: lie(272, [200, ANKLE_Y - 8], [335, 125, 90], [337, 127, 92], [181, 247]), hold: 0.4, move: 1.2 },
        { pose: lie(274, [196, ANKLE_Y - 8], [318, 115, 80], [320, 117, 82], [166, 250]), hold: 0.4, move: 1.2 },
      ]
    })(),
  },
  // opposite arm and leg stretch out; figure scaled so the stretched body fits the canvas
  bird_dog: {
    label: 'Bird Dog',
    scale: 0.85,
    phases: (() => {
      const S = 0.85
      const base = { torso: 73, legN: kneel(), legF: kneel(), armN: [180, 180], armF: [180, 180], root: { by: 'hip', at: [156, KNEE_Y - 78 * S] } }
      const reachN = { ...base, armN: [86, 86], legF: [272, 272, 200] }
      const reachF = { ...base, armF: [86, 86], legN: [272, 272, 200] }
      return [
        { pose: base, hold: 0.2, move: 1.1 },
        { pose: reachN, hold: 0.7, move: 1.1 },
        { pose: base, hold: 0.2, move: 1.1 },
        { pose: reachF, hold: 0.7, move: 1.1 },
      ]
    })(),
  },

  hamstring_stretch: {
    label: 'Beinbeuger-Dehnung',
    props: [{ type: 'block', x: 300, y: 262, w: 44, h: 20 }],
    phases: [
      { pose: stand({ torso: 6, armN: [140, 130], armF: [138, 128], legN: [121, 121, 10], legF: [180, 180, 90], root: { by: 'hip', at: [174, ANKLE_Y - 152] } }), hold: 0.4, move: 1.5 },
      { pose: stand({ torso: 52, armN: [118, 114], armF: [116, 112], legN: [121, 121, 10], legF: [180, 180, 90], root: { by: 'hip', at: [170, ANKLE_Y - 152] } }), hold: 1.0, move: 1.4 },
    ],
  },
  // standing on one leg, heel to the buttock (knee about 150 degrees), the hand holds the foot
  quad_stretch: {
    label: 'Quadrizeps-Dehnung',
    phases: [
      { pose: stand({ armN: hands(134, 170, 'back'), armF: [100, 96], legN: [188, 338, 300], legF: [180, 180, 90], root: { by: 'hip', at: [176, ANKLE_Y - 152] } }), hold: 0.6, move: 1.4 },
      { pose: stand({ torso: 2, armN: hands(134, 170, 'back'), armF: [104, 98], legN: [196, 346, 300], legF: [180, 180, 90], root: { by: 'hip', at: [176, ANKLE_Y - 152] } }), hold: 0.9, move: 1.4 },
    ],
  },
  lat_stretch: {
    label: 'Latissimus-Dehnung',
    props: [{ type: 'block', x: 332, y: 190, w: 10, h: 264 }],
    phases: [
      { pose: stand({ torso: 80, armN: hands(324, 158, 'back'), armF: hands(322, 160, 'back'), legN: feet(166), legF: feet(160), root: { by: 'hip', at: [148, ANKLE_Y - 150] } }), hold: 0.4, move: 1.4 },
      { pose: stand({ torso: 94, armN: hands(324, 158, 'back'), armF: hands(322, 160, 'back'), legN: feet(166), legF: feet(160), root: { by: 'hip', at: [128, ANKLE_Y - 140] } }), hold: 0.9, move: 1.4 },
    ],
  },
  // back leg straight with the heel down, body leaning onto the wall like a plank, front knee bent
  calf_wall: {
    label: 'Waden-Dehnung an der Wand',
    props: [{ type: 'block', x: 324, y: 190, w: 10, h: 264 }],
    phases: [
      { pose: stand({ torso: 30, armN: hands(316, 116, 'back'), armF: hands(314, 120, 'back'), legN: { ik: [112, ANKLE_Y], bend: 'fwd', foot: 90 }, legF: feet(240), root: { by: 'hip', at: leanHip(112, 30) } }), hold: 0.5, move: 1.4 },
      { pose: stand({ torso: 34, armN: hands(316, 116, 'back'), armF: hands(314, 120, 'back'), legN: { ik: [112, ANKLE_Y], bend: 'fwd', foot: 90 }, legF: feet(240), root: { by: 'hip', at: leanHip(112, 34) } }), hold: 0.9, move: 1.4 },
    ],
  },
  standing_hip_flexor: {
    label: 'Stehende Hüftbeuger-Dehnung',
    phases: [
      { pose: stand({ armN: hands(186, 170, 'back'), armF: hands(182, 172, 'back'), legN: feet(240), legF: { ik: [108, ANKLE_Y - 18], bend: 'fwd', foot: 140 }, root: { by: 'hip', at: [176, ANKLE_Y - 138] } }), hold: 0.5, move: 1.4 },
      { pose: stand({ torso: 352, armN: hands(198, 176, 'back'), armF: hands(194, 178, 'back'), legN: feet(240), legF: { ik: [108, ANKLE_Y - 18], bend: 'fwd', foot: 140 }, root: { by: 'hip', at: [190, ANKLE_Y - 132] } }), hold: 0.9, move: 1.4 },
    ],
  },
  // knees soft, torso rounds and hangs in front of the legs, the hands rest on the floor
  // knees soft, torso rounds and hangs in front of the legs, the hands rest on the floor
  forward_fold: {
    label: 'Vorbeuge hängen lassen',
    phases: [
      { pose: stand({ torso: 118, chest: 146, armN: hands(232, FLOOR_Y - 8, 'back'), armF: hands(228, FLOOR_Y - 8, 'back'), legN: feet(160), legF: feet(156), root: { by: 'hip', at: [148, ANKLE_Y - 150] } }), hold: 0.5, move: 1.6 },
      { pose: stand({ torso: 128, chest: 158, armN: hands(232, FLOOR_Y - 8, 'back'), armF: hands(228, FLOOR_Y - 8, 'back'), legN: feet(160), legF: feet(156), root: { by: 'hip', at: [146, ANKLE_Y - 148] } }), hold: 0.8, move: 1.6 },
    ],
  },
  chest_opener: {
    label: 'Brustöffner (Hände hinter dem Rücken)',
    phases: [
      { pose: stand({ armN: [200, 190], armF: [198, 188] }), hold: 0.4, move: 1.2 },
      { pose: stand({ torso: 354, armN: [228, 214], armF: [226, 212] }), hold: 0.9, move: 1.2 },
    ],
  },
  // front foot flat, the knee glides over the toes to the wall; the back knee stays on the floor
  knee_to_wall: {
    label: 'Knie zur Wand',
    props: [{ type: 'block', x: 306, y: 190, w: 10, h: 264 }],
    phases: (() => {
      const a = kneelHip(162, 190)
      const b = kneelHip(162, 212)
      const front = { ik: [262, ANKLE_Y], bend: 'fwd', foot: 90 }
      return [
        { pose: { torso: 4, armN: hands(294, 150, 'back'), armF: hands(292, 154, 'back'), legN: front, legF: a.leg, root: { by: 'hip', at: a.hip } }, hold: 0.4, move: 1.2 },
        { pose: { torso: 12, armN: hands(294, 150, 'back'), armF: hands(292, 154, 'back'), legN: front, legF: b.leg, root: { by: 'hip', at: b.hip } }, hold: 0.6, move: 1.2 },
      ]
    })(),
  },
  tibialis_raise: {
    label: 'Tibialis heben (Rücken an der Wand)',
    props: [{ type: 'block', x: 124, y: 190, w: 10, h: 264 }],
    phases: [
      { pose: { torso: 350, armN: [182, 182], armF: [180, 180], legN: { ik: [210, ANKLE_Y], bend: 'fwd', foot: 90 }, legF: { ik: [206, ANKLE_Y], bend: 'fwd', foot: 90 }, root: { by: 'hip', at: [152, 176] } }, hold: 0.3, move: 0.7 },
      { pose: { torso: 350, armN: [182, 182], armF: [180, 180], legN: { ik: [210, ANKLE_Y], bend: 'fwd', foot: 48 }, legF: { ik: [206, ANKLE_Y], bend: 'fwd', foot: 48 }, root: { by: 'hip', at: [152, 176] } }, hold: 0.4, move: 0.7 },
    ],
  },

  // ---- hold / tempo variants of strength moves (added in the mobility pass) ----
  // lie down, rise once, hold the top with a small squeeze, lower slowly (the shoulders stay on the floor)
  glute_bridge_hold: {
    label: 'Glute Bridge halten',
    phases: (() => {
      const legs = { legN: feet(232), legF: feet(228) }
      const arms = { armN: [90, 90], armF: [90, 90] }
      return [
        { pose: { torso: 270, chest: 270, ...arms, ...legs, root: { by: 'hip', at: [178, 306] } }, hold: 0.5, move: 1.8 },
        { pose: { torso: 228, chest: 266, ...arms, ...legs, root: { by: 'hip', at: [166, 271] } }, hold: 1.2, move: 0.5 },
        { pose: { torso: 220, chest: 266, ...arms, ...legs, root: { by: 'hip', at: [161.5, 266.6] } }, hold: 1.2, move: 1.8 },
      ]
    })(),
  },
  // band behind the knees to a post in front: shins stay vertical while the hips sit back, then a long isometric hold
  spanish_squat_hold: {
    label: 'Spanish Squat halten',
    props: [{ type: 'block', x: 322, y: 242, w: 12, h: 160 }, { type: 'band', at: [316, 240], to: 'kneeN' }],
    phases: [
      { pose: stand({ torso: 0, armN: [90, 88], armF: [88, 86], legN: feet(186), legF: feet(182), root: { by: 'hip', at: [180, ANKLE_Y - 150] } }), hold: 0.5, move: 1.6 },
      { pose: stand({ torso: 350, armN: [90, 88], armF: [88, 86], legN: feet(186), legF: feet(182), root: { by: 'hip', at: [108, 244] } }), hold: 3.0, move: 1.4 },
    ],
  },
  // 3 s up, 3 s down
  calf_raise_slow: {
    label: 'Wadenheben langsam',
    phases: [
      { pose: stand(), hold: 0.4, move: 3.0 },
      { pose: stand({ legN: { ik: [180, ANKLE_Y - 16], bend: 'fwd', foot: 128 }, legF: { ik: [180, ANKLE_Y - 16], bend: 'fwd', foot: 128 }, root: { by: 'hip', at: [X - 4, ANKLE_Y - 166] } }), hold: 0.8, move: 3.0 },
    ],
  },
  // front view: in the deep squat the hips shift from one foot to the other, palms together in front of the chest
  deep_squat_shift: {
    label: 'Tiefe Hocke mit Gewichtsverlagerung (Frontansicht)',
    view: 'front',
    phases: (() => {
      const at = (x) => ({ torso: 0, armN: hands(x, 262 - 62, 'fwd'), armF: hands(x, 262 - 62, 'back'), legN: { ik: [244, ANKLE_Y], bend: 'fwd', foot: 90 }, legF: { ik: [116, ANKLE_Y], bend: 'back', foot: 270 }, root: { by: 'hip', at: [x, 262] } })
      return [
        { pose: at(146), hold: 0.6, move: 1.8 },
        { pose: at(214), hold: 0.6, move: 1.8 },
      ]
    })(),
  },
}
