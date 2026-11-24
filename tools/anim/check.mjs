// Numeric checks for the exercise animations: every sampled frame of every pattern.
//
//   node tools/anim/check.mjs [pattern ...] [--json]
//
// The rig draws capsules from joint to joint, so most visible mistakes can be found from the
// joint positions alone, without rendering. Checks:
//   floor    a body part sinks into the floor line (more than FLOOR_TOL px)
//   bounds   a body part leaves the 360x360 canvas
//   reach    an IK target is out of reach, so the limb silently stops short of it
//   knee     a knee bends the wrong way, or the knees bend both ways in one pattern
//   elbow    an elbow bends against the way the knees say the figure faces
//   jump     a joint moves much further in one sample step than in the steps around it
//   head     a hand or elbow passes through the head
//   spine    the chest bends further against the lower back than a spine can
// A pattern can accept a finding with `accept: { kind: 'reason' }` in patterns.mjs.

import { HEAD_R, LEN, WIDTH, COMP, FLOOR_Y, dir, joints, sample, scaleLen, shoulderFrom } from './rig.mjs'

const FLOOR_TOL = 5
const MARGIN = 2
/** degrees of over-straightening accepted before a joint counts as bent the wrong way */
const HYPER = { knee: 10, elbow: 12 }
const BENT = 12
const JUMP_MIN = 30

const norm = (a) => ((((a + 180) % 360) + 360) % 360) - 180
const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k]
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Side views are checked for bend direction; front views are not (the rig cannot tell). */
export const isFrontView = (spec) => spec.view === 'front' || /Frontansicht/.test(spec.label ?? '')

function bodyPoints(pose) {
  const j = joints(pose)
  const toeN = add(j.ankleN, dir(pose.legN[2]), LEN.foot)
  const toeF = add(j.ankleF, dir(pose.legF[2]), LEN.foot)
  const head = add(j.shoulder, dir(pose.chest), LEN.neck)
  // radius: half the capsule width around each joint (capsules end w/2 beyond the joint)
  return {
    joints: j,
    head,
    points: [
      ['Kopf', head, HEAD_R],
      ['Hüfte', j.hip, WIDTH.torso / 2],
      ['Schulter', j.shoulder, WIDTH.torso / 2],
      ['Ellbogen vorn', j.elbowN, WIDTH.upperArm / 2],
      ['Ellbogen hinten', j.elbowF, WIDTH.upperArm / 2],
      ['Hand vorn', j.handN, WIDTH.forearm / 2],
      ['Hand hinten', j.handF, WIDTH.forearm / 2],
      ['Knie vorn', j.kneeN, WIDTH.thigh / 2],
      ['Knie hinten', j.kneeF, WIDTH.thigh / 2],
      ['Knöchel vorn', j.ankleN, WIDTH.shin / 2],
      ['Knöchel hinten', j.ankleF, WIDTH.shin / 2],
      ['Zehen vorn', toeN, WIDTH.foot / 2],
      ['Zehen hinten', toeF, WIDTH.foot / 2],
    ],
  }
}

/** shortfall in px when an IK target lies beyond the limb's reach (0 = reachable) */
function reachGap(start, limb, l1, l2) {
  if (!limb || Array.isArray(limb)) return 0
  const d = dist(start, limb.ik)
  return Math.max(0, d - (l1 + l2), Math.abs(l1 - l2) - d)
}

/**
 * Check one pattern. Returns { name, duration, chirality, issues: [{ kind, detail, t, value }] }.
 * Issues are grouped: one entry per kind and body part, with the worst value and its time.
 */
export function checkPattern(name, spec) {
  return scaleLen(spec, () => run(name, spec))
}

function run(name, spec) {
  const { frames, duration } = sample(spec.phases, spec.step ?? 0.1)
  const worst = new Map()
  const note = (kind, detail, t, value) => {
    const key = `${kind}|${detail}`
    const cur = worst.get(key)
    if (!cur || value > cur.value) worst.set(key, { kind, detail, t: Math.round(t * 100) / 100, value: Math.round(value * 10) / 10 })
  }
  const floorOn = spec.floor !== false
  const side = !isFrontView(spec)

  // chirality: +1 when knees bend like a figure facing right, -1 when mirrored, 0 when unknown
  const flex = frames.map(({ pose }) => ({
    kneeN: norm(pose.legN[1] - pose.legN[0]),
    kneeF: norm(pose.legF[1] - pose.legF[0]),
    elbowN: norm(pose.armN[0] - pose.armN[1]),
    elbowF: norm(pose.armF[0] - pose.armF[1]),
    spine: norm(pose.chest - pose.torso),
  }))
  const signal = (keys) => flex.flatMap((f) => keys.map((k) => f[k])).filter((v) => Math.abs(v) > BENT)
  const knees = signal(['kneeN', 'kneeF'])
  const pos = knees.filter((v) => v > 0).length
  const neg = knees.length - pos
  let chirality = pos > neg ? 1 : neg > pos ? -1 : 0
  if (!knees.length) {
    const el = signal(['elbowN', 'elbowF'])
    const ep = el.filter((v) => v > 0).length
    chirality = el.length ? (ep >= el.length - ep ? 1 : -1) : 0
  }

  const prev = []
  const steps = []
  frames.forEach(({ t, pose, raw }, i) => {
    const { joints: j, head, points } = bodyPoints(pose)
    for (const [label, p, r] of points) {
      if (floorOn && p[1] + r > FLOOR_Y + FLOOR_TOL) note('floor', label, t, p[1] + r - FLOOR_Y)
      const out = Math.max(MARGIN - (p[0] - r), p[0] + r - (COMP.w - MARGIN), MARGIN - (p[1] - r), p[1] + r - (COMP.h - MARGIN))
      if (out > 0) note('bounds', label, t, out)
    }
    // reach uses the pose before IK so the clamp in rig.ik() cannot hide a gap
    const hip = raw.root.by === 'hip' ? raw.root.at : j.hip
    const shoulder = shoulderFrom(hip, raw)
    for (const [label, limb, start, l1, l2] of [
      ['Arm vorn', raw.armN, shoulder, LEN.upperArm, LEN.forearm],
      ['Arm hinten', raw.armF, shoulder, LEN.upperArm, LEN.forearm],
      ['Bein vorn', raw.legN, hip, LEN.thigh, LEN.shin],
      ['Bein hinten', raw.legF, hip, LEN.thigh, LEN.shin],
    ]) {
      const gap = reachGap(start, limb, l1, l2)
      if (gap > 2) note('reach', label, t, gap)
    }
    if (side && chirality) {
      const f = flex[i]
      for (const [k, label] of [['kneeN', 'Knie vorn'], ['kneeF', 'Knie hinten']]) {
        const v = f[k] * chirality
        if (v < -HYPER.knee) note('knee', label, t, -v)
        if (v > 165) note('knee', `${label} überbeugt`, t, v)
      }
      // rounding the back turns the chest towards the front; arching turns it back
      const sp = f.spine * chirality
      if (sp > 70) note('spine', 'Rücken zu rund', t, sp)
      if (sp < -40) note('spine', 'Rücken zu hohl', t, -sp)
      for (const [k, label] of [['elbowN', 'Ellbogen vorn'], ['elbowF', 'Ellbogen hinten']]) {
        const v = f[k] * chirality
        if (v < -HYPER.elbow) note('elbow', label, t, -v)
        if (v > 160) note('elbow', `${label} überbeugt`, t, v)
      }
    }
    for (const [label, p] of [['Hand vorn', j.handN], ['Ellbogen vorn', j.elbowN], ['Hand hinten', j.handF], ['Ellbogen hinten', j.elbowF]]) {
      const inside = HEAD_R + 2 - dist(p, head)
      if (inside > 0) note('head', label, t, inside)
    }
    const cur = Object.entries(j)
    if (prev.length) steps.push(cur.map(([k, p], n) => [k, dist(p, prev[n][1]), t]))
    prev.splice(0, prev.length, ...cur)
  })
  if (side && knees.length && Math.min(pos, neg) > 2) note('knee', 'Knie knicken in beide Richtungen', 0, Math.min(pos, neg))

  // a joint that travels far in one step while the neighbouring steps are calm is a pop
  for (let s = 0; s < steps.length; s++) {
    for (let n = 0; n < steps[s].length; n++) {
      const [k, d, t] = steps[s][n]
      const around = Math.max(steps[s - 1]?.[n][1] ?? 0, steps[s + 1]?.[n][1] ?? 0, 4)
      if (d > JUMP_MIN && d > 3 * around) note('jump', k, t, d)
    }
  }

  const accepted = spec.accept ?? {}
  const issues = [...worst.values()].filter((x) => !(x.kind in accepted)).sort((a, b) => a.kind.localeCompare(b.kind) || b.value - a.value)
  return { name, label: spec.label, duration: Math.round(duration * 100) / 100, chirality, issues, accepted: Object.keys(accepted) }
}

export function checkAll(patterns, only = []) {
  const names = only.length ? only : Object.keys(patterns)
  return names.map((n) => {
    if (!patterns[n]) throw new Error(`unknown pattern ${n}`)
    return checkPattern(n, patterns[n])
  })
}

// CLI
if (import.meta.url === `file://${process.argv[1]}`) {
  const { PATTERNS } = await import('./patterns.mjs')
  const args = process.argv.slice(2)
  const results = checkAll(PATTERNS, args.filter((a) => !a.startsWith('--')))
  if (args.includes('--json')) {
    console.log(JSON.stringify(results, null, 1))
  } else {
    const bad = results.filter((r) => r.issues.length)
    for (const r of bad) {
      console.log(`\n${r.name} (${r.label}, ${r.duration} s, Blick ${r.chirality === 1 ? 'rechts' : r.chirality === -1 ? 'gespiegelt' : '?'})`)
      for (const x of r.issues) console.log(`  ${x.kind.padEnd(6)} ${x.detail.padEnd(32)} ${String(x.value).padStart(6)}  bei ${x.t} s`)
    }
    console.log(`\n${bad.length} von ${results.length} Mustern mit Befund`)
    process.exitCode = bad.length ? 1 : 0
  }
}
