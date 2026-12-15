// Strength exercise patterns (see poses.mjs for the helpers, check.mjs for the checks).
// Angles: 0 = up, 90 = forward (figure faces right), 180 = down, 270 = back.
/* eslint-disable no-unused-vars */
import { dir, FLOOR_Y, LEN } from './rig.mjs'
import { ANKLE_Y, X, hangArms, feet, hands, plank, stand, hipFromShoulder, flag, seatedLegs, KNEE_Y, kneel, quad, frontLegs, toePlank, hipFromShoulder2, seatedFront, benchFlag, plankTo } from './poses.mjs'

/** hip of a body that hangs from fixed shoulders when the figure is drawn at `scale` (see spec.scale) */
const SC = 0.82
const hang = (sx, sy, torso, chest = torso) => hipFromShoulder2(sx, sy, torso, chest, LEN.torso * SC)

/**
 * inverted row at scale 0.85: heels fixed on the floor, straight body, hands on the bar; torso = angle from
 * the ankle to the shoulder. The legs are angle arrays (not IK) so they stay straight on the way up.
 */
const invRow = (torso) => {
  const k = 0.85
  const ankle = [293, 313]
  const d = dir(torso)
  const hip = [ankle[0] + d[0] * (LEN.thigh + LEN.shin) * k, ankle[1] + d[1] * (LEN.thigh + LEN.shin) * k]
  const leg = torso + 180
  return { torso, armN: hands(140, 194, 'back'), armF: hands(143, 196, 'back'), legN: [leg, leg, torso + 105], legF: [leg + 1, leg + 1, torso + 105], root: { by: 'hip', at: hip } }
}

/** standing overhead press at scale SC (the figure would hit the canvas edge at full size): hip and shoulder height, torso upright */
const OHP_HIP_Y = ANKLE_Y - (LEN.thigh + LEN.shin) * SC + 1
const OHP_SH_Y = OHP_HIP_Y - LEN.torso * SC
const OHP_X = 176
const ohp = (armN, armF, over = {}) => ({ torso: 0, armN, armF, legN: feet(), legF: feet(), root: { by: 'hip', at: [OHP_X, OHP_HIP_Y] }, ...over })

/** hack squat machine: the lower back stays on the pad that slides down the rail (rail direction = 25 deg back from vertical) */
const HACK = (s) => ({ torso: 335, armN: [178, 176], armF: [176, 174], legN: { ik: [226, ANKLE_Y], bend: 'fwd', foot: 90 }, legF: { ik: [222, ANKLE_Y], bend: 'fwd', foot: 90 }, root: { by: 'hip', at: [190 + s * 0.4226, 172 + s * 0.906] } })

/** calf raise on a step (top y 308): heel dropped, flat, raised; the hip height follows the ankle (leg 149 px) */
const CALF_X = 180
const calf = (ankleY, foot, hipY) => ({ leg: { ik: [CALF_X, ankleY], bend: 'fwd', foot }, hipY })
const CALF_DOWN = calf(316, 57, 167)
const CALF_UP = calf(286, 128, 137)
const calfPose = ({ leg, hipY }, over = {}) => stand({ legN: leg, legF: leg, root: { by: 'hip', at: [X - 4, hipY] }, ...over })
const CALF_STEP = { type: 'block', x: 212, y: 320, w: 80, h: 24 }

export const STRENGTH = {
  squat: {
    label: 'Kniebeuge',
    props: [{ type: 'backbar' }],
    // Langhantel im Nacken: die Arme greifen die Stange breit, die Ellbogen zeigen nach hinten unten
    accept: { elbow: 'Arme greifen die Stange abgespreizt, der Ellbogen wirkt in der Seitenansicht scheinbar falsch geknickt' },
    phases: [
      { pose: stand({ torso: 6, armN: [235, 38], armF: [230, 34] }), hold: 0.3, move: 1.1 },
      { pose: stand({ torso: 38, armN: [265, 30], armF: [260, 28], root: { by: 'hip', at: [X - 52, ANKLE_Y - 78] } }), hold: 0.15, move: 1.1 },
    ],
  },
  squat_goblet: {
    label: 'Goblet Squat',
    props: [{ type: 'dumbbells' }],
    phases: [
      { pose: stand({ torso: 4, armN: [150, 20], armF: [148, 18] }), hold: 0.3, move: 1.1 },
      { pose: stand({ torso: 22, armN: [168, 40], armF: [166, 38], root: { by: 'hip', at: [X - 40, ANKLE_Y - 72] } }), hold: 0.15, move: 1.1 },
    ],
  },
  hinge: {
    label: 'Hüftbeugen (Rumänisches Kreuzheben)',
    props: [{ type: 'plate' }],
    phases: [
      { pose: stand({ torso: 2, armN: [182, 182], armF: [182, 182] }), hold: 0.3, move: 1.2 },
      { pose: stand({ torso: 78, armN: [178, 180], armF: [178, 180], root: { by: 'hip', at: [X - 46, ANKLE_Y - 138] } }), hold: 0.15, move: 1.0 },
    ],
  },
  bench_press: {
    label: 'Bankdrücken',
    props: [{ type: 'bench', x: 168, y: 240, w: 190 }, { type: 'plate' }],
    phases: [
      {
        pose: { torso: 270, armN: { ik: [118, 113], bend: 'back' }, armF: { ik: [118, 113], bend: 'back' }, legN: feet(258), legF: feet(250), root: { by: 'hip', at: [208, 220] } },
        hold: 0.3,
        move: 1.2,
      },
      // bar on the lower chest, forearms vertical, elbows drop beside the bench
      {
        pose: { torso: 270, armN: { ik: [150, 212], bend: 'back' }, armF: { ik: [150, 212], bend: 'back' }, legN: feet(258), legF: feet(250), root: { by: 'hip', at: [208, 220] } },
        hold: 0.1,
        move: 0.9,
      },
    ],
  },
  // body pivots around the toes (318, ankle); hands stay planted, elbows point to the feet
  push_up: {
    label: 'Liegestütz',
    phases: [
      { pose: toePlank(288), hold: 0.25, move: 1.0 },
      { pose: toePlank(277), hold: 0.1, move: 0.9 },
    ],
  },
  curl: {
    label: 'Bizepscurl',
    props: [{ type: 'dumbbells' }],
    phases: [
      { pose: stand({ armN: [178, 178], armF: [176, 176] }), hold: 0.25, move: 1.0 },
      { pose: stand({ armN: [172, 25], armF: [170, 20] }), hold: 0.15, move: 1.1 },
    ],
  },
  squat_bw: {
    label: 'Kniebeuge (Körpergewicht)',
    phases: [
      { pose: stand({ torso: 4, armN: [150, 140], armF: [148, 138] }), hold: 0.3, move: 1.1 },
      { pose: stand({ torso: 30, armN: [95, 92], armF: [93, 90], root: { by: 'hip', at: [X - 48, ANKLE_Y - 76] } }), hold: 0.15, move: 1.1 },
    ],
  },
  deadlift: {
    label: 'Kreuzheben',
    props: [{ type: 'plate' }],
    // gerade Arme: die Stange hängt immer senkrecht unter der Schulter
    phases: [
      { pose: stand({ torso: 52, armN: [184, 184], armF: [184, 184], root: { by: 'hip', at: [128, 244] } }), hold: 0.3, move: 1.2 },
      { pose: stand({ torso: 2, armN: [180, 180], armF: [180, 180] }), hold: 0.3, move: 1.1 },
    ],
  },
  kb_swing: {
    label: 'Kettlebell Swing',
    props: [{ type: 'plate', d: 34 }],
    phases: [
      { pose: stand({ torso: 68, armN: [205, 210], armF: [203, 208], root: { by: 'hip', at: [X - 44, ANKLE_Y - 132] } }), move: 0.55 },
      { pose: stand({ torso: 0, armN: [92, 90], armF: [90, 88] }), hold: 0.12, move: 0.6 },
    ],
  },
  hip_thrust: {
    label: 'Hip Thrust',
    props: [{ type: 'bench', x: 58, y: 250, w: 84 }, { type: 'hipbar' }],
    phases: [
      { pose: { torso: 304, armN: hands(150, 272, 'back'), armF: hands(150, 272, 'back'), legN: feet(234), legF: feet(228), root: { by: 'hip', at: [150, 282] } }, hold: 0.2, move: 0.9 },
      { pose: { torso: 268, armN: hands(170, 222, 'back'), armF: hands(170, 222, 'back'), legN: feet(234), legF: feet(228), root: { by: 'hip', at: [170, 228] } }, hold: 0.35, move: 0.9 },
    ],
  },
  // Schulterblätter bleiben am Boden (Brustwirbelsäule flach), nur die Lendenwirbelsäule hebt das Becken
  glute_bridge: {
    label: 'Glute Bridge',
    phases: [
      { pose: { torso: 270, chest: 270, armN: [92, 90], armF: [92, 90], legN: feet(244), legF: feet(240), root: { by: 'hip', at: hipFromShoulder2(86, 304, 270, 270) } }, hold: 0.2, move: 0.8 },
      { pose: { torso: 233, chest: 255, armN: [92, 90], armF: [92, 90], legN: feet(244), legF: feet(240), root: { by: 'hip', at: hipFromShoulder2(86, 304, 233, 255) } }, hold: 0.4, move: 0.8 },
    ],
  },
  lunge: {
    label: 'Ausfallschritt / Split Squat',
    props: [{ type: 'dumbbells' }],
    phases: [
      { pose: { torso: 3, armN: hangArms, armF: hangArms, legN: feet(222), legF: { ik: [118, ANKLE_Y - 24], bend: 'fwd', foot: 150 }, root: { by: 'hip', at: [170, ANKLE_Y - 142] } }, hold: 0.25, move: 1.1 },
      { pose: { torso: 5, armN: hangArms, armF: hangArms, legN: feet(222), legF: { ik: [118, ANKLE_Y - 24], bend: 'fwd', foot: 150 }, root: { by: 'hip', at: [162, ANKLE_Y - 84] } }, hold: 0.1, move: 1.0 },
    ],
  },
  bulgarian: {
    label: 'Bulgarische Split Squats',
    props: [{ type: 'bench', x: 70, y: 262, w: 70 }, { type: 'dumbbells' }],
    phases: [
      { pose: { torso: 4, armN: hangArms, armF: hangArms, legN: feet(222), legF: { ik: [88, 248], bend: 'fwd', foot: 250 }, root: { by: 'hip', at: [174, ANKLE_Y - 144] } }, hold: 0.25, move: 1.1 },
      { pose: { torso: 10, armN: hangArms, armF: hangArms, legN: feet(222), legF: { ik: [88, 248], bend: 'fwd', foot: 250 }, root: { by: 'hip', at: [158, ANKLE_Y - 86] } }, hold: 0.1, move: 1.0 },
    ],
  },
  // Rückenlage auf der Gleitschiene: die Füße bleiben fest an der Platte, das Becken rutscht zu und weg
  leg_press: {
    label: 'Beinpresse',
    props: [{ type: 'bench', x: 150, y: 250, w: 230 }, { type: 'block', x: 312, y: 200, w: 14, h: 150 }],
    phases: [
      { pose: { torso: 270, armN: [92, 90], armF: [92, 90], legN: { ik: [298, 232], bend: 'fwd', foot: 0 }, legF: { ik: [295, 232], bend: 'fwd', foot: 0 }, root: { by: 'hip', at: [228, 230] } }, hold: 0.15, move: 1.1 },
      { pose: { torso: 270, armN: [92, 90], armF: [92, 90], legN: { ik: [298, 232], bend: 'fwd', foot: 0 }, legF: { ik: [295, 232], bend: 'fwd', foot: 0 }, root: { by: 'hip', at: [152, 230] } }, hold: 0.25, move: 1.0 },
    ],
  },
  incline_press: {
    label: 'Schrägbankdrücken',
    // Rückenlehne als dünne Linie hinter dem Rücken, Sitzfläche als Bank
    props: [{ type: 'cable', at: [187, 261], to: [73, 195] }, { type: 'bench', x: 196, y: 262, w: 70 }, { type: 'plate' }],
    phases: [
      { pose: { torso: 300, armN: hands(122, 96, 'back'), armF: hands(122, 96, 'back'), legN: feet(262), legF: feet(256), root: { by: 'hip', at: [196, 244] } }, hold: 0.3, move: 1.2 },
      { pose: { torso: 300, armN: hands(150, 208, 'back'), armF: hands(150, 208, 'back'), legN: feet(262), legF: feet(256), root: { by: 'hip', at: [196, 244] } }, hold: 0.1, move: 0.9 },
    ],
  },
  dips: {
    label: 'Dips',
    floor: false,
    scale: SC,
    props: [{ type: 'bar', x: 192, y: 170 }],
    phases: [
      { pose: { torso: 8, armN: hands(190, 172, 'back'), armF: hands(190, 172, 'back'), legN: [178, 248, 190], legF: [182, 252, 194], root: { by: 'hip', at: hang(186, 86, 8) } }, hold: 0.25, move: 1.0 },
      { pose: { torso: 18, armN: hands(190, 172, 'back'), armF: hands(190, 172, 'back'), legN: [178, 248, 190], legF: [182, 252, 194], root: { by: 'hip', at: hang(180, 126, 18) } }, hold: 0.1, move: 0.9 },
    ],
  },
  shoulder_press: {
    label: 'Schulterdrücken (sitzend)',
    props: [{ type: 'bench', x: 168, y: 268, w: 70 }, { type: 'dumbbells' }],
    phases: [
      { pose: { torso: 356, armN: hands(190, 164, 'back'), armF: hands(186, 166, 'back'), ...seatedLegs(168), root: { by: 'hip', at: [168, 254] } }, hold: 0.2, move: 1.0 },
      { pose: { torso: 356, armN: hands(176, 56, 'back'), armF: hands(172, 58, 'back'), ...seatedLegs(168), root: { by: 'hip', at: [168, 254] } }, hold: 0.25, move: 1.1 },
    ],
  },
  row_bent: {
    label: 'Vorgebeugtes Rudern',
    props: [{ type: 'plate', d: 44 }],
    phases: [
      { pose: stand({ torso: 70, armN: hands(226, 250, 'back'), armF: hands(226, 250, 'back'), root: { by: 'hip', at: [140, 178] } }), hold: 0.2, move: 0.9 },
      { pose: stand({ torso: 70, armN: hands(184, 186, 'back'), armF: hands(184, 186, 'back'), root: { by: 'hip', at: [140, 178] } }), hold: 0.3, move: 1.0 },
    ],
  },
  row_seated: {
    label: 'Rudern sitzend (Kabel)',
    props: [{ type: 'block', x: 132, y: 300, w: 64, h: 16 }, { type: 'block', x: 340, y: 252, w: 14, h: 140 }, { type: 'cable', at: [336, 232], to: 'handN' }, { type: 'handle' }],
    phases: [
      { pose: { torso: 12, armN: hands(236, 210, 'back'), armF: hands(236, 212, 'back'), legN: { ik: [270, 282], bend: 'fwd', foot: 0 }, legF: { ik: [266, 284], bend: 'fwd', foot: 0 }, root: { by: 'hip', at: [132, 284] } }, hold: 0.15, move: 1.0 },
      { pose: { torso: 352, armN: hands(156, 222, 'back'), armF: hands(154, 224, 'back'), legN: { ik: [270, 282], bend: 'fwd', foot: 0 }, legF: { ik: [266, 284], bend: 'fwd', foot: 0 }, root: { by: 'hip', at: [132, 284] } }, hold: 0.3, move: 1.0 },
    ],
  },
  pullup: {
    label: 'Klimmzug',
    floor: false,
    scale: SC,
    props: [{ type: 'bar', x: 182, y: 30 }],
    phases: [
      { pose: { torso: 0, armN: hands(182, 32, 'back'), armF: hands(182, 32, 'back'), legN: [178, 200, 170], legF: [182, 206, 174], root: { by: 'hip', at: hang(182, 120, 0) } }, hold: 0.25, move: 1.1 },
      { pose: { torso: 350, armN: hands(182, 32, 'back'), armF: hands(182, 32, 'back'), legN: [172, 196, 166], legF: [176, 202, 170], root: { by: 'hip', at: hang(162, 36, 350) } }, hold: 0.2, move: 1.1 },
    ],
  },
  lat_pulldown: {
    label: 'Latzug',
    props: [{ type: 'block', x: 176, y: 14, w: 90, h: 14 }, { type: 'cable', at: [172, 20], to: 'handN' }, { type: 'block', x: 160, y: 274, w: 60, h: 14 }, { type: 'handle' }],
    phases: [
      { pose: { torso: 354, armN: hands(170, 62, 'back'), armF: hands(166, 64, 'back'), ...seatedLegs(160), root: { by: 'hip', at: [160, 258] } }, hold: 0.15, move: 1.0 },
      { pose: { torso: 346, armN: hands(176, 166, 'back'), armF: hands(172, 168, 'back'), ...seatedLegs(160), root: { by: 'hip', at: [160, 258] } }, hold: 0.3, move: 1.1 },
    ],
  },
  lateral_raise: {
    label: 'Seitheben (Frontansicht)',
    props: [{ type: 'dumbbells' }],
    phases: [
      { pose: stand({ armN: [170, 172], armF: [190, 188], legN: feet(196), legF: feet(164) }), hold: 0.2, move: 1.0 },
      { pose: stand({ armN: [96, 100], armF: [264, 260], legN: feet(196), legF: feet(164) }), hold: 0.25, move: 1.1 },
    ],
  },
  triceps_pushdown: {
    label: 'Trizepsdrücken',
    props: [{ type: 'cable', at: [226, 20], to: 'handN' }, { type: 'handle' }],
    phases: [
      { pose: stand({ torso: 10, armN: [176, 70], armF: [174, 68] }), hold: 0.15, move: 0.9 },
      { pose: stand({ torso: 10, armN: [176, 174], armF: [174, 172] }), hold: 0.3, move: 1.0 },
    ],
  },
  triceps_overhead: {
    label: 'Überkopf-Trizepsstrecken',
    props: [{ type: 'bench', x: 168, y: 268, w: 70 }, { type: 'dumbbells' }],
    phases: [
      { pose: { torso: 358, armN: [352, 196], armF: [350, 194], ...seatedLegs(168), root: { by: 'hip', at: [168, 254] } }, hold: 0.15, move: 1.0 },
      { pose: { torso: 358, armN: [352, 354], armF: [350, 352], ...seatedLegs(168), root: { by: 'hip', at: [168, 254] } }, hold: 0.3, move: 1.0 },
    ],
  },
  skullcrusher: {
    label: 'Stirndrücken',
    props: [{ type: 'bench', x: 168, y: 240, w: 190 }, { type: 'plate', d: 40 }],
    phases: [
      { pose: { torso: 270, armN: [352, 352], armF: [352, 352], legN: feet(258), legF: feet(250), root: { by: 'hip', at: [208, 220] } }, hold: 0.25, move: 1.0 },
      { pose: { torso: 270, armN: [345, 230], armF: [345, 230], legN: feet(258), legF: feet(250), root: { by: 'hip', at: [208, 220] } }, hold: 0.1, move: 0.9 },
    ],
  },
  leg_extension: {
    label: 'Beinstrecker',
    props: [{ type: 'block', x: 150, y: 250, w: 64, h: 14 }, { type: 'block', x: 118, y: 196, w: 14, h: 100 }, { type: 'anklepad' }],
    phases: [
      { pose: { torso: 352, armN: [170, 110], armF: [170, 110], legN: [92, 178, 92], legF: [92, 180, 94], root: { by: 'hip', at: [140, 234] } }, hold: 0.15, move: 1.0 },
      { pose: { torso: 352, armN: [170, 110], armF: [170, 110], legN: [92, 96, 10], legF: [92, 98, 12], root: { by: 'hip', at: [140, 234] } }, hold: 0.35, move: 1.0 },
    ],
  },
  leg_curl_lying: {
    label: 'Beinbeuger liegend',
    props: [{ type: 'bench', x: 168, y: 244, w: 210 }, { type: 'anklepad' }],
    phases: [
      { pose: { torso: 270, armN: [200, 270], armF: [200, 270], legN: [90, 92, 180], legF: [90, 94, 182], root: { by: 'hip', at: [190, 228] } }, hold: 0.15, move: 1.0 },
      { pose: { torso: 270, armN: [200, 270], armF: [200, 270], legN: [90, 345, 70], legF: [90, 347, 72], root: { by: 'hip', at: [190, 228] } }, hold: 0.3, move: 1.0 },
    ],
  },
  calf_raise: {
    label: 'Wadenheben',
    phases: [
      { pose: stand(), hold: 0.2, move: 0.7 },
      { pose: stand({ legN: { ik: [180, ANKLE_Y - 16], bend: 'fwd', foot: 128 }, legF: { ik: [180, ANKLE_Y - 16], bend: 'fwd', foot: 128 }, root: { by: 'hip', at: [X - 4, ANKLE_Y - 166] } }), hold: 0.4, move: 0.8 },
    ],
  },
  // unterer Rücken bleibt am Boden, nur der obere Rücken rollt ein
  crunch: {
    label: 'Crunch',
    phases: [
      { pose: { torso: 270, chest: 270, armN: [92, 90], armF: [92, 90], legN: feet(262), legF: feet(258), root: { by: 'hip', at: [196, 304] } }, hold: 0.15, move: 0.8 },
      { pose: { torso: 270, chest: 305, armN: [78, 76], armF: [80, 78], legN: feet(262), legF: feet(258), root: { by: 'hip', at: [196, 304] } }, hold: 0.3, move: 0.8 },
    ],
  },
  leg_raise_hanging: {
    label: 'Hängendes Beinheben',
    floor: false,
    scale: SC,
    props: [{ type: 'bar', x: 150, y: 28 }],
    phases: [
      { pose: { torso: 0, armN: hands(150, 30, 'back'), armF: hands(150, 30, 'back'), legN: [180, 180, 170], legF: [181, 181, 172], root: { by: 'hip', at: hang(150, 118, 0) } }, hold: 0.2, move: 1.0 },
      // Becken einrollen: der untere Rücken kippt nach hinten, die Beine kommen gestreckt auf Hüfthöhe
      { pose: { torso: 338, chest: 0, armN: hands(150, 30, 'back'), armF: hands(150, 30, 'back'), legN: [88, 88, 62], legF: [90, 90, 64], root: { by: 'hip', at: hang(150, 118, 338, 0) } }, hold: 0.25, move: 1.1 },
    ],
  },
  leg_raise_lying: {
    label: 'Beinheben liegend',
    phases: [
      // Hände unter dem Gesäß, gestreckte Beine knapp über dem Boden
      { pose: { torso: 270, armN: [91, 90], armF: [92, 91], legN: [90, 90, 0], legF: [91, 91, 2], root: { by: 'hip', at: [190, 304] } }, hold: 0.15, move: 1.0 },
      { pose: { torso: 270, armN: [91, 90], armF: [92, 91], legN: [4, 6, 96], legF: [6, 8, 98], root: { by: 'hip', at: [190, 304] } }, hold: 0.25, move: 1.1 },
    ],
  },
  // ---- added 2026-10-25: remaining exercises ----
  fly_front: {
    label: 'Fliegende / Crossover (Frontansicht)',
    props: [{ type: 'dumbbells' }],
    phases: [
      { pose: stand({ armN: [95, 92], armF: [265, 268], legN: feet(196), legF: feet(164) }), hold: 0.2, move: 1.1 },
      { pose: stand({ armN: [160, 205], armF: [200, 155], legN: feet(196), legF: feet(164) }), hold: 0.3, move: 1.1 },
    ],
  },
  // Seilzug von einem hohen Anker vorne: Arme gestreckt zum Anker, dann das Seil mit hohen Ellbogen zum Gesicht ziehen
  face_pull: {
    label: 'Face Pulls',
    props: [{ type: 'block', x: 338, y: 90, w: 16, h: 160 }, { type: 'cable', at: [330, 50], to: 'handN' }, { type: 'handle' }],
    phases: [
      { pose: stand({ torso: 356, armN: [80, 78], armF: [78, 76] }), hold: 0.15, move: 0.9 },
      { pose: stand({ torso: 356, armN: [95, 350], armF: [92, 348] }), hold: 0.35, move: 1.0 },
    ],
  },
  // Körper gerade unter der Stange, Fersen am Boden; oben berührt die Brust die Stange, die Ellbogen ziehen nach hinten unten
  inverted_row: {
    label: 'Umgekehrtes Rudern',
    floor: true,
    scale: 0.85,
    props: [{ type: 'block', x: 236, y: 262, w: 10, h: 136 }, { type: 'bar', x: 172, y: 194 }],
    phases: [
      { pose: invRow(282), hold: 0.2, move: 1.0 },
      { pose: invRow(300), hold: 0.3, move: 1.0 },
    ],
  },
  pike: {
    label: 'Pike-Liegestütz',
    phases: [
      { pose: { torso: 233, armN: hands(112, 318, 'fwd'), armF: hands(112, 318, 'fwd'), legN: { ik: [258, ANKLE_Y], bend: 'back', foot: 268 }, legF: { ik: [258, ANKLE_Y], bend: 'back', foot: 268 }, root: { by: 'hip', at: [200, 178] } }, hold: 0.2, move: 1.0 },
      { pose: { torso: 218, armN: hands(112, 318, 'fwd'), armF: hands(112, 318, 'fwd'), legN: { ik: [258, ANKLE_Y], bend: 'back', foot: 268 }, legF: { ik: [258, ANKLE_Y], bend: 'back', foot: 268 }, root: { by: 'hip', at: [192, 198] } }, hold: 0.1, move: 0.9 },
    ],
  },
  bench_dips: {
    label: 'Bankdips',
    props: [{ type: 'bench', x: 100, y: 238, w: 80 }],
    phases: [
      { pose: { torso: 358, armN: hands(134, 226, 'back'), armF: hands(134, 226, 'back'), legN: { ik: [268, 314], bend: 'fwd', foot: 30 }, legF: { ik: [264, 314], bend: 'fwd', foot: 30 }, root: { by: 'hip', at: [148, 222] } }, hold: 0.2, move: 1.0 },
      { pose: { torso: 2, armN: hands(134, 226, 'back'), armF: hands(134, 226, 'back'), legN: { ik: [268, 314], bend: 'fwd', foot: 30 }, legF: { ik: [264, 314], bend: 'fwd', foot: 30 }, root: { by: 'hip', at: [152, 270] } }, hold: 0.1, move: 0.9 },
    ],
  },
  sissy_squat: {
    label: 'Sissy Squat',
    props: [{ type: 'block', x: 252, y: 196, w: 8, h: 252 }],
    phases: [
      { pose: stand({ armN: hands(246, 150, 'back'), armF: hands(246, 152, 'back'), root: { by: 'hip', at: [180, 166] } }), hold: 0.25, move: 1.3 },
      { pose: stand({ torso: 330, armN: hands(246, 150, 'back'), armF: hands(246, 152, 'back'), legN: { ik: [186, 296], bend: 'fwd', foot: 130 }, legF: { ik: [182, 296], bend: 'fwd', foot: 130 }, root: { by: 'hip', at: [191, 196] } }), hold: 0.15, move: 1.0 },
    ],
  },
  // Band an einem Pfosten vor dem Körper, die Schlaufe liegt hinter den Knien: man setzt sich gegen das Band zurück, die Schienbeine bleiben senkrecht
  spanish_squat: {
    label: 'Spanish Squat',
    props: [{ type: 'block', x: 322, y: 242, w: 12, h: 160 }, { type: 'band', at: [316, 244], to: 'kneeN' }],
    phases: [
      { pose: stand({ armN: [120, 100], armF: [118, 98], legN: feet(190), legF: feet(186) }), hold: 0.25, move: 1.2 },
      { pose: stand({ torso: 358, armN: [92, 90], armF: [90, 88], legN: feet(190), legF: feet(186), root: { by: 'hip', at: [115, 219] } }), hold: 0.4, move: 1.0 },
    ],
  },
  leg_curl_seated: {
    label: 'Beinbeuger sitzend',
    props: [{ type: 'block', x: 150, y: 250, w: 64, h: 14 }, { type: 'block', x: 118, y: 196, w: 14, h: 100 }, { type: 'anklepad' }],
    phases: [
      { pose: { torso: 352, armN: [170, 110], armF: [170, 110], legN: [92, 100, 12], legF: [92, 102, 14], root: { by: 'hip', at: [140, 234] } }, hold: 0.15, move: 1.0 },
      { pose: { torso: 352, armN: [170, 110], armF: [170, 110], legN: [92, 200, 110], legF: [92, 202, 112], root: { by: 'hip', at: [140, 234] } }, hold: 0.35, move: 1.1 },
    ],
  },
  // Knie auf der Matte, Fersen unter dem Polster; der Körper kippt wie ein Brett um das Knie (130 px = Knie bei x 112)
  nordic_curl: {
    label: 'Nordic Curl',
    props: [{ type: 'block', x: 130, y: 316, w: 150, h: 12 }, { type: 'block', x: 66, y: 285, w: 44, h: 10 }],
    phases: [
      { pose: { torso: 0, armN: [178, 178], armF: [176, 176], legN: [180, 270, 270], legF: [180, 270, 270], root: { by: 'hip', at: [122, 222] } }, hold: 0.3, move: 2.2 },
      { pose: { torso: 62, armN: [150, 160], armF: [148, 158], legN: [242, 270, 270], legF: [242, 270, 270], root: { by: 'hip', at: [191, 263] } }, hold: 0.2, move: 0.9 },
    ],
  },
  // Schultern bleiben am Boden (Brustwirbelsäule flach), die Fersen gleiten auf dem Handtuch zum Gesäß
  slider_curl: {
    label: 'Beinbeuger mit Handtuch',
    props: [{ type: 'anklepad' }],
    phases: [
      { pose: { torso: 250, chest: 262, armN: [100, 92], armF: [100, 92], legN: { ik: [318, 312], bend: 'fwd', foot: 20 }, legF: { ik: [318, 312], bend: 'fwd', foot: 20 }, root: { by: 'hip', at: hipFromShoulder2(88, 304, 250, 262) } }, hold: 0.2, move: 1.1 },
      { pose: { torso: 238, chest: 258, armN: [100, 92], armF: [100, 92], legN: { ik: [232, 312], bend: 'fwd', foot: 20 }, legF: { ik: [232, 312], bend: 'fwd', foot: 20 }, root: { by: 'hip', at: hipFromShoulder2(88, 304, 238, 258) } }, hold: 0.3, move: 1.1 },
    ],
  },
  kickback: {
    label: 'Kickbacks am Kabel',
    props: [{ type: 'block', x: 262, y: 196, w: 10, h: 252 }, { type: 'cable', at: [262, 314], to: 'ankleN' }, { type: 'anklepad' }],
    phases: [
      { pose: stand({ torso: 15, armN: hands(254, 118, 'back'), armF: hands(254, 120, 'back'), legN: [184, 184, 90], legF: feet(184) }), hold: 0.15, move: 0.9 },
      { pose: stand({ torso: 18, armN: hands(254, 118, 'back'), armF: hands(254, 120, 'back'), legN: [222, 226, 150], legF: feet(184) }), hold: 0.35, move: 0.9 },
    ],
  },
  seated_calf: {
    label: 'Wadenheben sitzend',
    props: [{ type: 'block', x: 132, y: 256, w: 64, h: 14 }, { type: 'kneepad' }],
    phases: [
      { pose: { torso: 0, armN: [150, 110], armF: [150, 110], legN: feet(218), legF: feet(214), root: { by: 'hip', at: [140, 242] } }, hold: 0.2, move: 0.8 },
      { pose: { torso: 0, armN: [150, 110], armF: [150, 110], legN: { ik: [218, ANKLE_Y - 16], bend: 'fwd', foot: 128 }, legF: { ik: [214, ANKLE_Y - 16], bend: 'fwd', foot: 128 }, root: { by: 'hip', at: [140, 242] } }, hold: 0.4, move: 0.8 },
    ],
  },
  // kniend auf der Matte, das Seil neben dem Kopf; das Becken bleibt stehen, der Rücken rollt mit `chest` ein
  cable_crunch: {
    label: 'Kabel-Crunch',
    props: [{ type: 'block', x: 120, y: 316, w: 150, h: 12 }, { type: 'block', x: 262, y: 34, w: 34, h: 16 }, { type: 'cable', at: [262, 40], to: 'handN' }, { type: 'handle' }],
    phases: [
      { pose: { torso: 4, chest: 4, armN: hands(190, 128, 'back'), armF: hands(186, 134, 'back'), legN: [180, 270, 270], legF: [180, 270, 270], root: { by: 'hip', at: [150, 222] } }, hold: 0.2, move: 1.0 },
      { pose: { torso: 25, chest: 75, armN: hands(235, 198, 'back'), armF: hands(238, 204, 'back'), legN: [180, 270, 270], legF: [180, 270, 270], root: { by: 'hip', at: [150, 222] } }, hold: 0.35, move: 1.0 },
    ],
  },
  pallof: {
    label: 'Pallof Press',
    props: [{ type: 'handle' }],
    phases: [
      { pose: stand({ armN: hands(198, 112, 'back'), armF: hands(196, 114, 'back'), legN: feet(196), legF: feet(162) }), hold: 0.2, move: 0.8 },
      { pose: stand({ armN: hands(278, 106, 'back'), armF: hands(276, 108, 'back'), legN: feet(196), legF: feet(162) }), hold: 0.6, move: 0.8 },
    ],
  },
  // Rückenlage, gegengleich: rechter Arm streckt sich mit dem linken Bein, danach umgekehrt
  dead_bug: {
    label: 'Dead Bug',
    scale: 0.8,
    phases: [
      { pose: { torso: 270, armN: [2, 2], armF: [4, 4], legN: [2, 90, 0], legF: [4, 92, 2], root: { by: 'hip', at: [185, 304] } }, hold: 0.2, move: 0.7 },
      { pose: { torso: 270, armN: [273, 274], armF: [4, 4], legN: [2, 90, 0], legF: [78, 80, 10], root: { by: 'hip', at: [185, 304] } }, hold: 0.25, move: 0.7 },
      { pose: { torso: 270, armN: [2, 2], armF: [4, 4], legN: [2, 90, 0], legF: [4, 92, 2], root: { by: 'hip', at: [185, 304] } }, hold: 0.2, move: 0.7 },
      { pose: { torso: 270, armN: [2, 2], armF: [273, 274], legN: [78, 80, 10], legF: [4, 92, 2], root: { by: 'hip', at: [185, 304] } }, hold: 0.25, move: 0.7 },
    ],
  },
  farmer_hold: {
    label: 'Farmer Hold',
    props: [{ type: 'dumbbells', d: 28 }],
    phases: [
      { pose: stand({ armN: [182, 182], armF: [180, 180], legN: feet(190), legF: feet(170) }), hold: 0.6, move: 0.9 },
      { pose: stand({ torso: 1, armN: [182, 182], armF: [180, 180], legN: feet(190), legF: feet(170), root: { by: 'hip', at: [X - 4, ANKLE_Y - 152] } }), hold: 0.6, move: 0.9 },
    ],
  },
  dead_hang: {
    label: 'Toter Hang',
    floor: false,
    scale: SC,
    props: [{ type: 'bar', x: 182, y: 30 }],
    phases: [
      // gestreckte Arme und Beine, der Körper pendelt nur leicht (das Rig hat keine Schulterblätter,
      // eine Skapula-Aktivierung würde die Ellbogen beugen)
      { pose: { torso: 0, armN: hands(182, 32, 'back'), armF: hands(182, 32, 'back'), legN: [180, 180, 172], legF: [181, 181, 174], root: { by: 'hip', at: hang(182, 120, 0) } }, hold: 0.4, move: 1.2 },
      { pose: { torso: 6, armN: hands(182, 32, 'back'), armF: hands(182, 32, 'back'), legN: [174, 176, 164], legF: [175, 177, 166], root: { by: 'hip', at: hang(182, 120, 6) } }, hold: 0.4, move: 1.2 },
    ],
  },
  wrist_curl: {
    label: 'Handgelenkcurls (sitzend, Unterarme auf den Oberschenkeln)',
    props: [{ type: 'block', x: 132, y: 256, w: 64, h: 14 }, { type: 'wristdb' }],
    phases: [
      { pose: { torso: 28, armN: hands(236, 226, 'back'), armF: hands(232, 228, 'back'), legN: feet(222), legF: feet(218), root: { by: 'hip', at: [140, 242] }, wrist: 55 }, hold: 0.2, move: 0.8 },
      { pose: { torso: 28, armN: hands(236, 226, 'back'), armF: hands(232, 228, 'back'), legN: feet(222), legF: feet(218), root: { by: 'hip', at: [140, 242] }, wrist: -45 }, hold: 0.4, move: 0.8 },
    ],
  },
  rear_fly: {
    label: 'Reverse Butterfly (Frontansicht, sitzend)',
    // Oberschenkel zeigen zur Kamera (stark verkürzt), darum sind die Beine sichtbar kurz: der Mensch sitzt
    len: { thigh: 24 },
    props: [{ type: 'block', x: 180, y: 242, w: 80, h: 14 }, { type: 'block', x: 180, y: 285, w: 14, h: 74 }, { type: 'handle' }],
    phases: [
      { pose: { torso: 0, armN: [150, 222], armF: [210, 138], ...seatedFront(16), root: { by: 'hip', at: [180, 222] } }, hold: 0.2, move: 1.0 },
      { pose: { torso: 0, armN: [90, 94], armF: [270, 266], ...seatedFront(16), root: { by: 'hip', at: [180, 222] } }, hold: 0.35, move: 1.0 },
    ],
  },
  pull_apart: {
    label: 'Band Pull-Aparts (Frontansicht)',
    props: [{ type: 'band', at: 'handN', to: 'handF', front: true }],
    phases: [
      { pose: stand({ armN: [140, 230], armF: [220, 130], legN: [172, 178, 90], legF: [188, 182, 270], root: { by: 'hip', at: [X, ANKLE_Y - 151] } }), hold: 0.2, move: 0.9 },
      { pose: stand({ armN: [90, 92], armF: [270, 268], legN: [172, 178, 90], legF: [188, 182, 270], root: { by: 'hip', at: [X, ANKLE_Y - 151] } }), hold: 0.35, move: 0.9 },
    ],
  },
  rear_raise_bent: {
    label: 'Vorgebeugtes Seitheben (Frontansicht, Oberkörper zur Kamera geneigt)',
    // ~70° Hüftbeuge von vorn: der Rumpf zeigt zur Kamera und erscheint auf gut ein Drittel verkürzt, der Kopf hängt davor
    len: { torso: 32, neck: 8 },
    props: [{ type: 'dumbbells' }],
    phases: [
      { pose: stand({ armN: [176, 180], armF: [184, 180], legN: [170, 178, 90], legF: [190, 182, 270], root: { by: 'hip', at: [X, ANKLE_Y - 150] } }), hold: 0.2, move: 0.9 },
      { pose: stand({ armN: [100, 106], armF: [260, 254], legN: [170, 178, 90], legF: [190, 182, 270], root: { by: 'hip', at: [X, ANKLE_Y - 150] } }), hold: 0.35, move: 0.9 },
    ],
  },
  hip_abduction_seated: {
    label: 'Abduktorenmaschine (Frontansicht, Oberschenkel zeigen zur Kamera)',
    len: { thigh: 40 },
    // Sitz mit Rückenlehne und Sitzsäule; die Füße bleiben am Boden, die Knie wandern nach außen
    props: [{ type: 'block', x: 180, y: 140, w: 70, h: 150 }, { type: 'block', x: 180, y: 234, w: 84, h: 14 }, { type: 'block', x: 180, y: 278, w: 14, h: 88 }],
    phases: [
      { pose: { torso: 0, armN: [168, 176], armF: [192, 184], ...seatedFront(12), root: { by: 'hip', at: [180, 214] } }, hold: 0.2, move: 1.0 },
      { pose: { torso: 0, armN: [168, 176], armF: [192, 184], ...seatedFront(44), root: { by: 'hip', at: [180, 214] } }, hold: 0.35, move: 1.0 },
    ],
  },
  // Seitlage von vorn gesehen: Oberschenkel und Unterschenkel zeigen zur Kamera (verkürzt, Fersen zusammen);
  // das obere Knie klappt nach oben auf, das Band spannt über den Knien
  // Seitlage von vorn gesehen: die Beine zeigen verkürzt zur Kamera (Fersen beinahe zusammen);
  // das obere Knie klappt nach oben auf, das Band spannt über den Knien
  clamshell: {
    label: 'Clamshell (Seitlage, Band über den Knien)',
    len: { thigh: 62, shin: 62 },
    props: [{ type: 'band', at: 'kneeN', to: 'kneeF', front: true }],
    phases: [
      { pose: { torso: 270, armN: [92, 90], armF: [96, 92], legN: { ik: [310, 293], bend: 'fwd', foot: 60 }, legF: { ik: [310, 311], bend: 'fwd', foot: 60 }, root: { by: 'hip', at: [190, 304] } }, hold: 0.2, move: 0.9 },
      { pose: { torso: 270, armN: [92, 90], armF: [96, 92], legN: { ik: [285, 298], bend: 'fwd', foot: 60 }, legF: { ik: [310, 311], bend: 'fwd', foot: 60 }, root: { by: 'hip', at: [190, 304] } }, hold: 0.4, move: 0.9 },
    ],
  },
  // ---- added 2026-10-28: Winter Arc preset ----
  pistol: {
    label: 'Pistol Squat',
    phases: [
      { pose: stand({ torso: 6, armN: [120, 110], armF: [118, 108], legF: [140, 140, 100] }), hold: 0.3, move: 1.6 },
      { pose: stand({ torso: 42, armN: [92, 90], armF: [90, 88], legF: [88, 90, 60], root: { by: 'hip', at: [X - 40, ANKLE_Y - 60] } }), hold: 0.15, move: 1.1 },
    ],
  },
  pistol_box: {
    label: 'Pistol Squat auf Bank oder Stuhl',
    props: [{ type: 'bench', x: 124, y: 262, w: 70 }],
    phases: [
      { pose: stand({ torso: 6, armN: [120, 110], armF: [118, 108], legF: [140, 140, 100] }), hold: 0.3, move: 1.5 },
      { pose: stand({ torso: 34, armN: [92, 90], armF: [90, 88], legF: [96, 98, 64], root: { by: 'hip', at: [X - 46, ANKLE_Y - 64] } }), hold: 0.25, move: 1.1 },
    ],
  },
  // kneeling, feet anchored; the knee stays on the floor at (180, 312) while the hips travel back
  hip_hinge_kneeling: {
    label: 'Hüftbeuge kniend',
    props: [{ type: 'block', x: 100, y: 304, w: 18, h: 16 }],
    phases: [
      { pose: { torso: 0, armN: [178, 178], armF: [176, 176], legN: { ik: [106, 312], bend: 'fwd', foot: 270 }, legF: { ik: [106, 312], bend: 'fwd', foot: 270 }, root: { by: 'hip', at: [180, 234] } }, hold: 0.3, move: 1.3 },
      { pose: { torso: 74, armN: [150, 160], armF: [148, 158], legN: { ik: [106, 312], bend: 'fwd', foot: 270 }, legF: { ik: [106, 312], bend: 'fwd', foot: 270 }, root: { by: 'hip', at: [160, 237] } }, hold: 0.15, move: 0.9 },
    ],
  },
  // Schultern und oberer Rücken liegen flach auf der Bank, die Hände greifen das Bankende hinter dem Kopf
  dragon_flag: {
    label: 'Dragon Flag',
    props: [{ type: 'bench', x: 80, y: 306, w: 116 }],
    phases: [
      { pose: benchFlag(236, [56, 56, 56], [58, 58, 58]), hold: 0.3, move: 2.0 },
      { pose: benchFlag(264, [84, 84, 84], [86, 86, 86]), hold: 0.15, move: 1.0 },
    ],
  },
  dragon_flag_tuck: {
    label: 'Dragon Flag mit angewinkelten Beinen',
    props: [{ type: 'bench', x: 80, y: 306, w: 116 }],
    phases: [
      { pose: benchFlag(232, [52, 142, 142], [54, 144, 144]), hold: 0.3, move: 1.8 },
      { pose: benchFlag(254, [80, 118, 118], [82, 120, 120]), hold: 0.15, move: 1.0 },
    ],
  },
  // ---- variants (builder C): equipment, body position or tempo that the first pattern did not show ----
  // Maschine: Rücken an der Lehne, Griffe auf Brusthöhe, die hebelartigen Griffarme laufen von hinten nach vorn
  chest_press_machine: {
    label: 'Brustpresse (Maschine)',
    props: [{ type: 'block', x: 168, y: 276, w: 74, h: 14 }, { type: 'block', x: 128, y: 190, w: 18, h: 150 }, { type: 'block', x: 128, y: 300, w: 12, h: 52 }, { type: 'cable', at: [108, 226], to: 'handN' }, { type: 'handle' }],
    phases: [
      { pose: { torso: 0, armN: hands(196, 168, 'back'), armF: hands(192, 170, 'back'), ...seatedLegs(168), root: { by: 'hip', at: [168, 262] } }, hold: 0.2, move: 1.0 },
      { pose: { torso: 0, armN: hands(274, 166, 'back'), armF: hands(270, 168, 'back'), ...seatedLegs(168), root: { by: 'hip', at: [168, 262] } }, hold: 0.25, move: 1.1 },
    ],
  },
  // Füße auf einer Bank (Oberkante y 235): der Körper liegt fast waagerecht, unten sinkt der Kopf unter die Füße
  push_up_feet_elevated: {
    label: 'Liegestütze mit erhöhten Füßen',
    props: [{ type: 'bench', x: 318, y: 238, w: 64, legs: false }, { type: 'block', x: 300, y: 281, w: 8, h: 84 }, { type: 'block', x: 336, y: 281, w: 8, h: 84 }],
    phases: [
      { pose: plankTo([334, 207], 212, [94, FLOOR_Y - 4]), hold: 0.25, move: 1.0 },
      { pose: plankTo([334, 207], 268, [94, FLOOR_Y - 4]), hold: 0.1, move: 0.9 },
    ],
  },
  // Füße auf der Bank, Hände auf Griffen (Oberkante y 302): die Brust sinkt unter die Höhe der Hände
  push_up_deficit: {
    label: 'Decline-Defizit-Liegestütze',
    props: [{ type: 'bench', x: 318, y: 238, w: 64, legs: false }, { type: 'block', x: 300, y: 281, w: 8, h: 84 }, { type: 'block', x: 336, y: 281, w: 8, h: 84 }, { type: 'block', x: 94, y: 312, w: 40, h: 20 }],
    phases: [
      { pose: plankTo([334, 207], 196, [94, 298]), hold: 0.25, move: 1.0 },
      { pose: plankTo([334, 207], 274, [94, 298]), hold: 0.25, move: 1.0 },
    ],
  },
  // Brustdips: Oberkörper nach vorn geneigt, die Beine hängen gebeugt hinter dem Körper
  dips_chest: {
    label: 'Dips (Brustfokus)',
    floor: false,
    scale: SC,
    props: [{ type: 'bar', x: 192, y: 170 }],
    phases: [
      { pose: { torso: 24, armN: hands(190, 172, 'back'), armF: hands(190, 172, 'back'), legN: [170, 245, 200], legF: [174, 249, 204], root: { by: 'hip', at: hang(190, 86, 24) } }, hold: 0.25, move: 1.0 },
      { pose: { torso: 40, armN: hands(190, 172, 'back'), armF: hands(190, 172, 'back'), legN: [170, 245, 200], legF: [174, 249, 204], root: { by: 'hip', at: hang(182, 128, 40) } }, hold: 0.1, move: 0.9 },
    ],
  },
  // Trizepsdips: Oberkörper aufrecht, die Ellbogen zeigen nach hinten
  dips_triceps: {
    label: 'Dips (Trizepsfokus)',
    floor: false,
    scale: SC,
    props: [{ type: 'bar', x: 192, y: 170 }],
    phases: [
      { pose: { torso: 2, armN: hands(190, 172, 'back'), armF: hands(190, 172, 'back'), legN: [182, 252, 196], legF: [186, 256, 200], root: { by: 'hip', at: hang(190, 84, 2) } }, hold: 0.25, move: 1.0 },
      { pose: { torso: 0, armN: hands(190, 172, 'back'), armF: hands(190, 172, 'back'), legN: [182, 252, 196], legF: [186, 256, 200], root: { by: 'hip', at: hang(186, 126, 0) } }, hold: 0.1, move: 0.9 },
    ],
  },
  // Negativ: oben starten, in vier Sekunden ablassen, unten kurz hängen, schnell wieder hoch (Sprung)
  pullup_negative: {
    label: 'Negative Klimmzüge',
    floor: false,
    scale: SC,
    props: [{ type: 'bar', x: 182, y: 30 }],
    phases: [
      { pose: { torso: 350, armN: hands(182, 32, 'back'), armF: hands(182, 32, 'back'), legN: [172, 196, 166], legF: [176, 202, 170], root: { by: 'hip', at: hang(162, 36, 350) } }, hold: 0.5, move: 2.0 },
      { pose: { torso: 348, armN: hands(182, 32, 'back'), armF: hands(182, 32, 'back'), legN: [175, 198, 168], legF: [179, 204, 172], root: { by: 'hip', at: hang(164, 70, 348) } }, move: 2.0 },
      { pose: { torso: 0, armN: hands(182, 32, 'back'), armF: hands(182, 32, 'back'), legN: [178, 200, 170], legF: [182, 206, 174], root: { by: 'hip', at: hang(182, 120, 0) } }, hold: 0.4, move: 0.8 },
    ],
  },
  // Klimmzugmaschine: die Knie liegen auf einem Polster, das am Gegengewicht-Seil hängt
  pullup_assisted: {
    label: 'Klimmzüge assistiert (Maschine)',
    floor: false,
    scale: SC,
    props: [{ type: 'bar', x: 182, y: 30 }, { type: 'block', x: 262, y: 200, w: 14, h: 340 }, { type: 'cable', at: [262, 20], to: 'kneeN' }, { type: 'kneepad' }],
    phases: [
      { pose: { torso: 0, armN: hands(182, 32, 'back'), armF: hands(182, 32, 'back'), legN: [182, 268, 270], legF: [184, 270, 270], root: { by: 'hip', at: hang(182, 120, 0) } }, hold: 0.25, move: 1.1 },
      { pose: { torso: 350, armN: hands(182, 32, 'back'), armF: hands(182, 32, 'back'), legN: [180, 266, 270], legF: [182, 268, 270], root: { by: 'hip', at: hang(162, 36, 350) } }, hold: 0.2, move: 1.1 },
    ],
  },
  // Band hoch am Anker befestigt, im Sitzen zur Brust ziehen
  lat_pulldown_band: {
    label: 'Latzug mit Band',
    props: [{ type: 'block', x: 176, y: 14, w: 90, h: 14 }, { type: 'band', at: [172, 20], to: 'handN' }, { type: 'block', x: 160, y: 274, w: 60, h: 14 }, { type: 'handle' }],
    phases: [
      { pose: { torso: 354, armN: hands(170, 62, 'back'), armF: hands(166, 64, 'back'), ...seatedLegs(160), root: { by: 'hip', at: [160, 258] } }, hold: 0.15, move: 1.0 },
      { pose: { torso: 346, armN: hands(176, 166, 'back'), armF: hands(172, 168, 'back'), ...seatedLegs(160), root: { by: 'hip', at: [160, 258] } }, hold: 0.3, move: 1.1 },
    ],
  },
  // Einarmiges Rudern: ein Knie und die Hand der Stützseite auf der Bank, der Rücken fast waagerecht, die Hantel hängt unter der Schulter
  row_one_arm_db: {
    label: 'Einarmiges Kurzhantelrudern (Knie und Hand auf der Bank)',
    props: [{ type: 'bench', x: 170, y: 267, w: 190, legs: false }, { type: 'block', x: 92, y: 297, w: 8, h: 50 }, { type: 'block', x: 248, y: 297, w: 8, h: 50 }, { type: 'plate', d: 26 }],
    phases: [
      { pose: { torso: 77, armN: hands(242, 254, 'back'), armF: hands(228, 258, 'back'), legN: [171, 270, 270], legF: { ik: [128, ANKLE_Y], bend: 'fwd', foot: 90 }, root: { by: 'hip', at: [150, 174] } }, hold: 0.2, move: 0.9 },
      { pose: { torso: 77, armN: hands(198, 196, 'back'), armF: hands(228, 258, 'back'), legN: [171, 270, 270], legF: { ik: [128, ANKLE_Y], bend: 'fwd', foot: 90 }, root: { by: 'hip', at: [150, 174] } }, hold: 0.3, move: 1.0 },
    ],
  },
  // Brust liegt auf der Schrägbank (Polster als Linie vor dem Körper), die Arme hängen nach unten
  row_chest_supported_db: {
    label: 'Brustgestütztes Kurzhantelrudern (Schrägbank)',
    props: [{ type: 'cable', at: [187, 176], to: [242, 121] }, { type: 'cable', at: [190, 179], to: [245, 124] }, { type: 'cable', at: [193, 182], to: [248, 127] }, { type: 'cable', at: [190, 182], to: [200, 322] }, { type: 'dumbbells' }],
    phases: [
      { pose: { torso: 45, armN: hands(217, 216, 'back'), armF: hands(213, 218, 'back'), legN: { ik: [140, ANKLE_Y], bend: 'fwd', foot: 90 }, legF: { ik: [128, ANKLE_Y], bend: 'fwd', foot: 90 }, root: { by: 'hip', at: [150, 178] } }, hold: 0.2, move: 0.9 },
      { pose: { torso: 45, armN: hands(190, 166, 'back'), armF: hands(186, 168, 'back'), legN: { ik: [140, ANKLE_Y], bend: 'fwd', foot: 90 }, legF: { ik: [128, ANKLE_Y], bend: 'fwd', foot: 90 }, root: { by: 'hip', at: [150, 178] } }, hold: 0.35, move: 1.0 },
    ],
  },
  // Maschine: Brust am Polster, die Griffe sitzen an einem Hebel vor der Maschine
  row_machine_chest: {
    label: 'Rudern brustgestützt (Maschine)',
    props: [{ type: 'block', x: 150, y: 276, w: 64, h: 14 }, { type: 'block', x: 178, y: 188, w: 14, h: 96 }, { type: 'block', x: 336, y: 250, w: 14, h: 140 }, { type: 'cable', at: [330, 212], to: 'handN' }, { type: 'handle' }],
    phases: [
      { pose: { torso: 4, armN: hands(262, 176, 'back'), armF: hands(258, 178, 'back'), ...seatedLegs(150), root: { by: 'hip', at: [150, 262] } }, hold: 0.15, move: 1.0 },
      { pose: { torso: 4, armN: hands(190, 190, 'back'), armF: hands(186, 192, 'back'), ...seatedLegs(150), root: { by: 'hip', at: [150, 262] } }, hold: 0.3, move: 1.0 },
    ],
  },
  // Stehend mit der Langhantel: Stange auf den Schlüsselbeinen, am Gesicht vorbei nach oben
  press_standing_barbell: {
    label: 'Schulterdrücken stehend (Langhantel)',
    scale: SC,
    props: [{ type: 'plate', d: 30 }],
    phases: [
      { pose: ohp(hands(OHP_X + 24, OHP_SH_Y - 4, 'back'), hands(OHP_X + 22, OHP_SH_Y - 2, 'back')), hold: 0.25, move: 1.1 },
      { pose: ohp(hands(OHP_X + 10, OHP_SH_Y - 84, 'back'), hands(OHP_X + 8, OHP_SH_Y - 84, 'back')), hold: 0.3, move: 1.2 },
    ],
  },
  // Einarmig: die Kettlebell liegt in der Rack-Position am Schlüsselbein, der andere Arm hängt
  press_kettlebell: {
    label: 'Schulterdrücken (Kettlebell)',
    scale: SC,
    props: [{ type: 'kettlebell', d: 26 }],
    phases: [
      { pose: ohp(hands(OHP_X + 26, OHP_SH_Y - 8, 'back'), [178, 178]), hold: 0.25, move: 1.1 },
      { pose: ohp(hands(OHP_X + 10, OHP_SH_Y - 78, 'back'), [178, 178]), hold: 0.3, move: 1.2 },
    ],
  },
  // Auf dem Band stehen: die Bänder laufen vom Boden unter den Füßen zu den Griffen
  press_band: {
    label: 'Schulterdrücken mit Band',
    scale: SC,
    props: [{ type: 'band', at: [178, 320], to: 'handF' }, { type: 'band', at: [178, 320], to: 'handN' }, { type: 'handle' }],
    phases: [
      { pose: ohp(hands(OHP_X + 24, OHP_SH_Y - 4, 'back'), hands(OHP_X + 22, OHP_SH_Y - 2, 'back')), hold: 0.25, move: 1.0 },
      { pose: ohp(hands(OHP_X + 10, OHP_SH_Y - 82, 'back'), hands(OHP_X + 8, OHP_SH_Y - 82, 'back')), hold: 0.3, move: 1.1 },
    ],
  },
  // Einarmig am unteren Kabel: das Seil kommt von der Gegenseite quer vor dem Körper hoch
  lateral_raise_cable: {
    label: 'Seitheben am Kabel (Frontansicht)',
    props: [{ type: 'block', x: 70, y: 250, w: 14, h: 150 }, { type: 'cable', at: [76, 298], to: 'handN', front: true }, { type: 'handle' }],
    phases: [
      { pose: stand({ armN: [170, 172], armF: [190, 188], legN: feet(196), legF: feet(164) }), hold: 0.2, move: 1.0 },
      { pose: stand({ armN: [96, 100], armF: [190, 188], legN: feet(196), legF: feet(164) }), hold: 0.25, move: 1.1 },
    ],
  },
  // Sitzmaschine: die Polster der Hebel liegen an den Ellbogen, die Arme heben sich bis Schulterhöhe
  lateral_raise_machine: {
    label: 'Seitheben (Maschine, Frontansicht)',
    len: { thigh: 24 },
    props: [{ type: 'block', x: 180, y: 242, w: 80, h: 14 }, { type: 'block', x: 180, y: 285, w: 14, h: 74 }, { type: 'block', x: 180, y: 168, w: 64, h: 130 }, { type: 'cable', at: [300, 128], to: 'elbowN' }, { type: 'cable', at: [60, 128], to: 'elbowF' }],
    phases: [
      { pose: { torso: 0, armN: [172, 176], armF: [188, 184], ...seatedFront(16), root: { by: 'hip', at: [180, 222] } }, hold: 0.2, move: 1.0 },
      { pose: { torso: 0, armN: [98, 102], armF: [262, 258], ...seatedFront(16), root: { by: 'hip', at: [180, 222] } }, hold: 0.25, move: 1.1 },
    ],
  },
  // Auf dem Band stehen: das Band läuft von den Füßen zu den Griffen
  lateral_raise_band: {
    label: 'Seitheben mit Band (Frontansicht)',
    props: [{ type: 'band', at: 'ankleN', to: 'handN' }, { type: 'band', at: 'ankleF', to: 'handF' }, { type: 'handle' }],
    phases: [
      { pose: stand({ armN: [170, 172], armF: [190, 188], legN: feet(196), legF: feet(164) }), hold: 0.2, move: 1.0 },
      { pose: stand({ armN: [96, 100], armF: [264, 260], legN: feet(196), legF: feet(164) }), hold: 0.25, move: 1.1 },
    ],
  },
  // Schrägbank (Rückenlehne als Linien, Sitz als Bank): die Arme hängen hinter dem Körper und beugen sich aus der Dehnung
  curl_incline: {
    label: 'Schrägbank-Curls (Kurzhantel)',
    props: [{ type: 'cable', at: [187, 261], to: [73, 195] }, { type: 'cable', at: [191, 255], to: [77, 189] }, { type: 'bench', x: 196, y: 262, w: 70 }, { type: 'dumbbells' }],
    phases: [
      { pose: { torso: 300, armN: [186, 186], armF: [184, 184], legN: feet(262), legF: feet(256), root: { by: 'hip', at: [196, 244] } }, hold: 0.25, move: 1.0 },
      { pose: { torso: 300, armN: [184, 34], armF: [182, 30], legN: feet(262), legF: feet(256), root: { by: 'hip', at: [196, 244] } }, hold: 0.2, move: 1.1 },
    ],
  },
  // Preacher-Maschine: die Oberarme liegen auf dem schrägen Polster, nur die Unterarme bewegen sich
  curl_machine: {
    label: 'Bizepsmaschine (Preacher-Polster)',
    props: [{ type: 'block', x: 150, y: 280, w: 64, h: 14 }, { type: 'cable', at: [142, 179], to: [204, 230] }, { type: 'cable', at: [145, 183], to: [207, 234] }, { type: 'cable', at: [148, 187], to: [210, 238] }, { type: 'cable', at: [206, 232], to: [212, 322] }, { type: 'handle' }],
    phases: [
      { pose: { torso: 0, armN: [130, 136], armF: [128, 134], ...seatedLegs(150), root: { by: 'hip', at: [150, 262] } }, hold: 0.2, move: 1.0 },
      { pose: { torso: 0, armN: [130, 348], armF: [128, 346], ...seatedLegs(150), root: { by: 'hip', at: [150, 262] } }, hold: 0.25, move: 1.1 },
    ],
  },
  // Kabel von einem tiefen Anker hinter dem Körper, Hände mit dem Seil hinter dem Kopf, Ellbogen zeigen nach oben
  triceps_overhead_cable: {
    label: 'Überkopf-Trizepsstrecken (Kabel)',
    scale: SC,
    props: [{ type: 'block', x: 46, y: 210, w: 14, h: 240 }, { type: 'cable', at: [52, 304], to: 'handN' }, { type: 'handle' }],
    phases: [
      { pose: ohp([2, 216], [0, 214], { torso: 8 }), hold: 0.15, move: 1.0 },
      { pose: ohp([2, 358], [0, 356], { torso: 8 }), hold: 0.3, move: 1.0 },
    ],
  },
  // Hackenschmidt: Rücken am Polster, das auf der Schiene nach unten rutscht, die Füße stehen vorn auf der Plattform
  hack_squat: {
    label: 'Hackenschmidt-Kniebeuge',
    props: [{ type: 'cable', at: [122, 83], to: [215, 282] }, { type: 'cable', at: [126, 81], to: [219, 280] }, { type: 'cable', at: [130, 79], to: [223, 278] }, { type: 'block', x: 252, y: 316, w: 100, h: 14 }],
    phases: [
      { pose: HACK(0), hold: 0.25, move: 1.3 },
      { pose: HACK(80), hold: 0.2, move: 1.1 },
    ],
  },
  // Kettlebell an den Hörnern vor der Brust
  squat_goblet_kb: {
    label: 'Goblet Squat (Kettlebell)',
    // bell held by the horns in front of the chest, elbows down (same arms as the dumbbell goblet)
    props: [{ type: 'kettlebell', d: 30, offset: 2 }],
    phases: [
      { pose: stand({ torso: 4, armN: [150, 20], armF: [148, 18] }), hold: 0.3, move: 1.1 },
      { pose: stand({ torso: 22, armN: [168, 40], armF: [166, 38], root: { by: 'hip', at: [X - 40, ANKLE_Y - 72] } }), hold: 0.15, move: 1.1 },
    ],
  },
  // Kurzhanteln hängen an den Oberschenkeln entlang
  hinge_db: {
    label: 'Hüftbeugen (Rumänisches Kreuzheben, Kurzhantel)',
    props: [{ type: 'dumbbells' }],
    phases: [
      { pose: stand({ torso: 2, armN: [182, 182], armF: [182, 182] }), hold: 0.3, move: 1.2 },
      { pose: stand({ torso: 78, armN: [178, 180], armF: [178, 180], root: { by: 'hip', at: [X - 46, ANKLE_Y - 138] } }), hold: 0.15, move: 1.0 },
    ],
  },
  // ohne Gewicht: die Arme halten das Gleichgewicht
  bulgarian_bw: {
    label: 'Bulgarische Split Squats (Körpergewicht)',
    props: [{ type: 'bench', x: 70, y: 262, w: 70, legs: false }, { type: 'block', x: 44, y: 293, w: 8, h: 58 }, { type: 'block', x: 96, y: 293, w: 8, h: 58 }],
    phases: [
      { pose: { torso: 4, armN: [150, 140], armF: [148, 138], legN: feet(222), legF: { ik: [88, 248], bend: 'fwd', foot: 250 }, root: { by: 'hip', at: [174, ANKLE_Y - 144] } }, hold: 0.25, move: 1.1 },
      { pose: { torso: 10, armN: [95, 92], armF: [93, 90], legN: feet(222), legF: { ik: [88, 248], bend: 'fwd', foot: 250 }, root: { by: 'hip', at: [158, ANKLE_Y - 86] } }, hold: 0.1, move: 1.0 },
    ],
  },
  // Echter Schritt nach vorn: Fuß hebt ab, setzt vorn auf, das hintere Knie sinkt, dann zurückdrücken in den Stand
  lunge_forward: {
    label: 'Ausfallschritte (Kurzhantel)',
    props: [{ type: 'dumbbells' }],
    phases: [
      { pose: { torso: 2, armN: hangArms, armF: hangArms, legN: feet(124), legF: feet(120), root: { by: 'hip', at: [122, ANKLE_Y - 148] } }, hold: 0.25, move: 0.6 },
      { pose: { torso: 3, armN: hangArms, armF: hangArms, legN: { ik: [190, ANKLE_Y - 30], bend: 'fwd', foot: 100 }, legF: feet(120), root: { by: 'hip', at: [138, ANKLE_Y - 140] } }, move: 0.5 },
      { pose: { torso: 3, armN: hangArms, armF: hangArms, legN: feet(222), legF: { ik: [118, ANKLE_Y - 24], bend: 'fwd', foot: 150 }, root: { by: 'hip', at: [164, ANKLE_Y - 84] } }, hold: 0.25, move: 0.6 },
      { pose: { torso: 3, armN: hangArms, armF: hangArms, legN: { ik: [190, ANKLE_Y - 30], bend: 'fwd', foot: 100 }, legF: { ik: [118, ANKLE_Y - 18], bend: 'fwd', foot: 150 }, root: { by: 'hip', at: [138, ANKLE_Y - 136] } }, move: 0.6 },
    ],
  },
  // Schritt zurück: das hintere Bein hebt ab und setzt hinten mit der Fußspitze auf, das vordere Standbein bleibt
  lunge_reverse: {
    label: 'Ausfallschritte rückwärts',
    phases: [
      { pose: { torso: 2, armN: [130, 108], armF: [128, 106], legN: feet(222), legF: feet(218), root: { by: 'hip', at: [216, ANKLE_Y - 148] } }, hold: 0.25, move: 0.6 },
      { pose: { torso: 3, armN: [120, 100], armF: [118, 98], legN: feet(222), legF: { ik: [164, ANKLE_Y - 34], bend: 'fwd', foot: 110 }, root: { by: 'hip', at: [206, ANKLE_Y - 138] } }, move: 0.5 },
      { pose: { torso: 4, armN: [100, 94], armF: [98, 92], legN: feet(222), legF: { ik: [118, ANKLE_Y - 24], bend: 'fwd', foot: 150 }, root: { by: 'hip', at: [164, ANKLE_Y - 84] } }, hold: 0.25, move: 0.6 },
      { pose: { torso: 3, armN: [120, 100], armF: [118, 98], legN: feet(222), legF: { ik: [150, ANKLE_Y - 30], bend: 'fwd', foot: 110 }, root: { by: 'hip', at: [200, ANKLE_Y - 136] } }, move: 0.6 },
    ],
  },
  // Box vor dem Körper: ganzer Fuß auf der Box, über das vordere Bein hochdrücken, das hintere Knie kommt hoch
  step_up: {
    label: 'Step-ups (Kurzhantel)',
    scale: 0.85,
    props: [{ type: 'block', x: 250, y: 302, w: 90, h: 40 }, { type: 'dumbbells' }],
    phases: [
      { pose: { torso: 10, armN: hangArms, armF: hangArms, legN: { ik: [236, 276], bend: 'fwd', foot: 90 }, legF: feet(168), root: { by: 'hip', at: [184, 198] } }, hold: 0.2, move: 0.8 },
      { pose: { torso: 5, armN: hangArms, armF: hangArms, legN: { ik: [236, 276], bend: 'fwd', foot: 90 }, legF: { ik: [198, 252], bend: 'fwd', foot: 100 }, root: { by: 'hip', at: [212, 176] } }, move: 0.5 },
      { pose: { torso: 0, armN: hangArms, armF: hangArms, legN: { ik: [236, 276], bend: 'fwd', foot: 90 }, legF: { ik: [258, 240], bend: 'fwd', foot: 100 }, root: { by: 'hip', at: [236, 150] } }, hold: 0.3, move: 0.5 },
      { pose: { torso: 5, armN: hangArms, armF: hangArms, legN: { ik: [236, 276], bend: 'fwd', foot: 90 }, legF: { ik: [198, 252], bend: 'fwd', foot: 100 }, root: { by: 'hip', at: [212, 176] } }, move: 0.8 },
    ],
  },
  // Bauchlage auf der Matte, das Band läuft vom Pfosten hinter den Füßen zu den Knöcheln
  leg_curl_band: {
    label: 'Beinbeuger mit Band',
    props: [{ type: 'block', x: 350, y: 262, w: 12, h: 120 }, { type: 'band', at: [344, 296], to: 'ankleF' }, { type: 'band', at: [344, 296], to: 'ankleN' }],
    phases: [
      { pose: { torso: 270, armN: [92, 90], armF: [93, 91], legN: [90, 92, 100], legF: [90, 94, 102], root: { by: 'hip', at: [160, 304] } }, hold: 0.15, move: 1.0 },
      { pose: { torso: 270, armN: [92, 90], armF: [93, 91], legN: [90, 345, 70], legF: [90, 347, 72], root: { by: 'hip', at: [160, 304] } }, hold: 0.3, move: 1.0 },
    ],
  },
  // Maschine: Polster auf den Schultern, Füße auf der Plattform, die Ferse sinkt unter die Kante
  calf_raise_machine: {
    label: 'Wadenheben stehend (Maschine)',
    props: [CALF_STEP, { type: 'block', x: 262, y: 190, w: 14, h: 290 }, { type: 'cable', at: [262, 36], to: 'shoulder' }, { type: 'backbar' }],
    phases: [
      { pose: calfPose(CALF_DOWN, { armN: [128, 30], armF: [126, 28] }), hold: 0.3, move: 0.8 },
      { pose: calfPose(CALF_UP, { armN: [128, 30], armF: [126, 28] }), hold: 0.5, move: 0.8 },
    ],
  },
  // Einbeinig auf der Stufe mit Hantel in der Hand, das andere Bein ist abgewinkelt
  calf_raise_db: {
    label: 'Wadenheben einbeinig (Kurzhantel)',
    props: [CALF_STEP, { type: 'plate', d: 24 }],
    phases: [
      { pose: calfPose(CALF_DOWN, { armN: [178, 178], armF: [178, 178], legF: [177, 252, 270] }), hold: 0.3, move: 1.0 },
      { pose: calfPose(CALF_UP, { armN: [178, 178], armF: [178, 178], legF: [177, 252, 270] }), hold: 0.4, move: 1.0 },
    ],
  },
  // Einbeinig auf der Treppenstufe, eine Hand an der Wand zum Balancieren, Ferse tief unter die Kante
  calf_raise_step: {
    label: 'Wadenheben einbeinig (Stufe)',
    props: [CALF_STEP, { type: 'block', x: 262, y: 190, w: 10, h: 260 }],
    phases: [
      { pose: calfPose(CALF_DOWN, { armN: hands(250, 112, 'back'), armF: hands(248, 114, 'back'), legF: [177, 252, 270] }), hold: 0.3, move: 1.0 },
      { pose: calfPose(CALF_UP, { armN: hands(250, 112, 'back'), armF: hands(248, 114, 'back'), legF: [177, 252, 270] }), hold: 0.5, move: 1.0 },
    ],
  },
  // Rückenlage auf der Bank: die Arme öffnen sich in einem Bogen (von der Seite kurz gesehen) und schließen sich über der Brust
  fly_bench_db: {
    label: 'Fliegende (Kurzhantel, Bank)',
    props: [{ type: 'bench', x: 168, y: 240, w: 190, legs: false }, { type: 'block', x: 92, y: 283, w: 8, h: 84 }, { type: 'block', x: 244, y: 283, w: 8, h: 84 }, { type: 'dumbbells' }],
    phases: [
      { pose: { torso: 270, armN: hands(120, 114, 'back'), armF: hands(118, 114, 'back'), legN: feet(258), legF: feet(250), root: { by: 'hip', at: [208, 220] } }, hold: 0.2, move: 1.1 },
      { pose: { torso: 270, armN: hands(192, 262, 'back'), armF: hands(188, 264, 'back'), legN: feet(258), legF: feet(250), root: { by: 'hip', at: [208, 220] } }, hold: 0.3, move: 1.1 },
    ],
  },
  // Pec Deck von vorn: die Arme sind von der Kamera weg geneigt (verkürzt), die Unterarme liegen senkrecht an den Polstern
  pec_deck: {
    label: 'Butterfly-Maschine (Frontansicht, sitzend)',
    len: { thigh: 24, upperArm: 40, forearm: 46 },
    props: [{ type: 'block', x: 180, y: 242, w: 80, h: 14 }, { type: 'block', x: 180, y: 285, w: 14, h: 74 }, { type: 'block', x: 180, y: 170, w: 60, h: 120 }, { type: 'handle' }],
    phases: [
      { pose: { torso: 0, armN: [98, 6], armF: [262, 354], ...seatedFront(16), root: { by: 'hip', at: [180, 222] } }, hold: 0.2, move: 1.0 },
      { pose: { torso: 0, armN: [170, 26], armF: [190, 334], ...seatedFront(16), root: { by: 'hip', at: [180, 222] } }, hold: 0.4, move: 1.0 },
    ],
  },
  // @@VARIANTS@@
}

// ---- equipment variants (12/2026): the motion of an existing pattern with other equipment ----
const variant = (base, label, props, extra = {}) => ({ ...STRENGTH[base], label, props, ...extra })
const BRIDGE_UP = { torso: 233, chest: 255 }
const bridgeSingle = ({ torso, chest }, leg) => ({
  torso, chest, armN: [92, 90], armF: [92, 90], legN: feet(244), legF: [leg, leg, leg - 70],
  root: { by: 'hip', at: hipFromShoulder2(86, 304, torso, chest) },
})
Object.assign(STRENGTH, {
  glute_bridge_single: {
    label: 'Einbeinige Glute Bridge',
    phases: [
      { pose: bridgeSingle({ torso: 270, chest: 270 }, 40), hold: 0.2, move: 0.9 },
      { pose: bridgeSingle(BRIDGE_UP, 52), hold: 0.4, move: 0.9 },
    ],
  },
  curl_barbell: variant('curl', 'Bizepscurl (Langhantel)', [{ type: 'plate', d: 40 }]),
  curl_cable: variant('curl', 'Bizepscurl am Kabel', [{ type: 'block', x: 300, y: 250, w: 14, h: 150 }, { type: 'cable', at: [294, 312], to: 'handN' }, { type: 'handle' }]),
  curl_band: variant('curl', 'Bizepscurl mit Band', [{ type: 'band', at: 'ankleN', to: 'handN' }, { type: 'band', at: 'ankleF', to: 'handF' }, { type: 'handle' }]),
  incline_press_db: variant('incline_press', 'Schrägbankdrücken (Kurzhanteln)', [{ type: 'cable', at: [187, 261], to: [73, 195] }, { type: 'bench', x: 196, y: 262, w: 70 }, { type: 'dumbbells' }]),
  incline_press_machine: variant('incline_press', 'Schrägbank-Brustpresse (Maschine)', [{ type: 'cable', at: [187, 261], to: [73, 195] }, { type: 'bench', x: 196, y: 262, w: 70 }, { type: 'block', x: 64, y: 230, w: 14, h: 160 }, { type: 'cable', at: [70, 170], to: 'handN' }, { type: 'handle' }]),
  shoulder_press_machine: variant('shoulder_press', 'Schulterpresse (Maschine)', [{ type: 'bench', x: 168, y: 268, w: 70 }, { type: 'block', x: 132, y: 200, w: 16, h: 150 }, { type: 'cable', at: [128, 150], to: 'handN' }, { type: 'handle' }]),
  row_seated_band: variant('row_seated', 'Rudern mit Band (sitzend)', [{ type: 'block', x: 132, y: 300, w: 64, h: 16 }, { type: 'band', at: 'ankleN', to: 'handN' }, { type: 'handle' }]),
  triceps_pushdown_band: variant('triceps_pushdown', 'Trizepsdrücken mit Band', [{ type: 'block', x: 226, y: 14, w: 90, h: 14 }, { type: 'band', at: [226, 20], to: 'handN' }, { type: 'handle' }]),
  fly_front_band: variant('fly_front', 'Fliegende mit Band (Frontansicht)', [{ type: 'block', x: 60, y: 230, w: 14, h: 180 }, { type: 'block', x: 300, y: 230, w: 14, h: 180 }, { type: 'band', at: [294, 170], to: 'handN', front: true }, { type: 'band', at: [66, 170], to: 'handF', front: true }, { type: 'handle' }]),
})
