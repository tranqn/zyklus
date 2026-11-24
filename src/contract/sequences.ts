import { vi } from 'vitest'
import { EXERCISES } from '../domain/exercises'
import { buildSession } from '../domain/progression'
import type { State } from '../store'
import { asideUids, CLOCK, resetUids, setClock, wire } from './harness'
import { profile } from './golden'

/*
 * Store action sequences replayed with the real store and the real tracker subscription
 * (sync/engine.ts startSync), and the wire document the device would upload after each step.
 * A native app runs the same actions through its own store and must produce the same documents.
 * The clock is set per step; uid() counts from 1 across the whole sequence.
 */

type Store = State & Record<string, unknown>
/** Arguments: literal, or computed from the current state when the sequence is exported. */
export type Args = unknown[] | ((s: Store) => unknown[])

interface StepDef {
  now: string
  action: string
  args: Args
  note?: string
}
interface SequenceDef {
  description: string
  /** state the device already has (not tracked: it is the starting point) */
  start?: Partial<State>
  steps: StepDef[]
}

export interface Step {
  now: string
  action: string
  args: unknown[]
  note?: string
  /** what the device would upload after this step: { v: 2, state, stamps, tombstones } */
  wire?: unknown
}
export interface Sequence {
  description: string
  startNow: string
  start?: Partial<State>
  steps: Step[]
}

const at = (minutes: number) => new Date(Date.parse(CLOCK) + minutes * 60_000).toISOString()
const per100 = { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 }
const lunch = (name: string, grams = 150, date = '2026-11-02') => ({ date, meal: 'mittag', name, grams, per100 })

class MemStorage {
  private m = new Map<string, string>()
  getItem = (k: string) => this.m.get(k) ?? null
  setItem = (k: string, v: string) => void this.m.set(k, String(v))
  removeItem = (k: string) => void this.m.delete(k)
  clear = () => this.m.clear()
  key = (i: number) => [...this.m.keys()][i] ?? null
  get length() {
    return this.m.size
  }
}

/** A fresh store and engine with the tracker running; returns the store and a stop function. */
async function freshDevice() {
  vi.resetModules()
  vi.stubGlobal('localStorage', new MemStorage())
  vi.stubGlobal('location', { origin: 'https://mci.quocnamtran.com' })
  vi.stubGlobal('document', { visibilityState: 'hidden', addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('window', { setTimeout, clearTimeout, setInterval, clearInterval, addEventListener() {}, removeEventListener() {} })
  const { useStore, DATA_KEYS } = await import('../store')
  const { startSync } = await import('../sync/engine')
  return { useStore, DATA_KEYS, startSync }
}

/** Replay a sequence; with argument builders (export) or literal arguments (round trip). */
export async function replay(def: { startNow: string; start?: Partial<State>; steps: { now: string; action: string; args: Args }[] }): Promise<{ args: unknown[]; wire: unknown }[]> {
  const { useStore, DATA_KEYS, startSync } = await freshDevice()
  setClock(def.startNow)
  resetUids()
  if (def.start) useStore.setState(def.start)
  const stop = startSync()
  const out: { args: unknown[]; wire: unknown }[] = []
  try {
    for (const step of def.steps) {
      setClock(step.now)
      const s = useStore.getState() as unknown as Store
      const build = step.args
      const args = wire(typeof build === 'function' ? asideUids(() => build(s)) : build)
      const action = s[step.action]
      if (typeof action !== 'function') throw new Error(`no store action ${step.action}`)
      ;(action as (...a: unknown[]) => unknown)(...args)
      const after = useStore.getState()
      const state: Record<string, unknown> = {}
      for (const k of DATA_KEYS) state[k] = after[k]
      out.push({ args, wire: wire({ v: 2, state, stamps: after.syncMeta.stamps, tombstones: after.syncMeta.tombstones }) })
    }
  } finally {
    // the stubs stay: unstubbing would also remove the counted crypto.randomUUID
    stop()
  }
  return out
}

const LIB = new Map(EXERCISES.map((e) => [e.id, e]))

function definitions(): Record<string, SequenceDef> {
  return {
    workout: {
      description: 'Onboarding, a workout with a test set, finishing it (active becomes undefined: the key disappears from the wire, its stamp moves on), deleting a session.',
      steps: [
        { now: at(0), action: 'completeOnboarding', args: [profile()] },
        { now: at(5), action: 'startSession', args: (s) => [buildSession({ meso: s.meso!, day: s.meso!.days[0], week: 0, level: 'fortgeschritten', library: LIB, history: s.sessions, warmupSets: true })] },
        {
          now: at(10),
          action: 'updateSet',
          note: 'the test set of the first exercise: 60 kg x 10 @ RIR 2 (the store then sets the remaining work sets, applyTestResult)',
          args: (s) => {
            const ex = s.active!.exercises[0]
            return [ex.key, ex.sets.findIndex((x) => x.kind !== 'aufwaermen'), { weight: 60, reps: 10, rir: 2, done: true }]
          },
        },
        { now: at(14), action: 'updateSet', args: (s) => [s.active!.exercises[0].key, s.active!.exercises[0].sets.findIndex((x) => x.kind === 'arbeit'), { weight: 62.5, reps: 9, rir: 2, done: true }] },
        { now: at(16), action: 'addSet', args: (s) => [s.active!.exercises[0].key] },
        { now: at(17), action: 'removeSet', args: (s) => [s.active!.exercises[0].key, s.active!.exercises[0].sets.length - 1] },
        { now: at(60), action: 'finishSession', args: [4, 'Gut gelaufen'] },
        { now: at(65), action: 'startSession', args: (s) => [buildSession({ meso: s.meso!, day: s.meso!.days[1], week: 0, level: 'fortgeschritten', library: LIB, history: s.sessions, warmupSets: false })] },
        { now: at(66), action: 'discardSession', args: [] },
        { now: at(70), action: 'deleteSession', args: (s) => [s.sessions[0].id] },
      ],
    },
    deletes: {
      description: 'Deletes leave tombstones (collection:id) at max(now, item stamp + 1); re-adding a date-keyed entry stamps it above its tombstone.',
      steps: [
        { now: at(0), action: 'addFood', args: [lunch('Reis')] },
        { now: at(1), action: 'addFood', args: [lunch('Brokkoli', 100)] },
        { now: at(2), action: 'removeFood', args: (s) => [s.foods[0].id] },
        { now: at(3), action: 'logWeight', args: [80.4, '2026-11-01'] },
        { now: at(4), action: 'logWeight', args: [80.1, '2026-11-02'] },
        { now: at(5), action: 'removeWeight', args: ['2026-11-02'] },
        { now: at(6), action: 'logWeight', args: [79.9, '2026-11-02'] },
        { now: at(7), action: 'addCardio', args: [{ date: '2026-11-02', activityId: 'laufen', minutes: 30, intensity: 2, kcal: 392 }] },
        { now: at(8), action: 'removeCardio', args: (s) => [s.cardio[0].id] },
        { now: at(9), action: 'saveRecipe', args: [{ id: 'r1', name: 'Porridge', servings: 2, items: [{ name: 'Hafer', grams: 100, per100 }] }] },
        { now: at(10), action: 'removeRecipe', args: ['r1'] },
        { now: at(11), action: 'logMeasurement', args: [{ date: '2026-11-02', values: { taille: 82 } }] },
        { now: at(12), action: 'removeMeasurement', args: ['2026-11-02'] },
      ],
    },
    'meal-booking': {
      description: 'A planned meal is booked as a unit: entries get ids mp:<slot>:<booking>:<n> and planSlot/booking, the plan item the booking. Booking again replaces the entries; "eat again" and copies are ordinary entries.',
      steps: [
        { now: at(0), action: 'setMealPlan', args: [['2026-11-02'], [{ id: '2026-11-02|mittag|0', date: '2026-11-02', meal: 'mittag', dishId: 'pho-ga', factor: 1 }]] },
        { now: at(1), action: 'logPlannedMeal', args: ['2026-11-02|mittag|0', [lunch('Reisnudeln', 100), lunch('Hähnchenbrust', 110)]] },
        { now: at(2), action: 'updatePlannedMeal', note: 'swapping the dish keeps the booking', args: ['2026-11-02|mittag|0', { dishId: 'com-ga' }] },
        { now: at(3), action: 'logPlannedMeal', note: 'booking again replaces the entries of the slot', args: ['2026-11-02|mittag|0', [lunch('Reis', 110), lunch('Hähnchenschenkel', 130)]] },
        { now: at(4), action: 'addFood', note: 'eat again: an ordinary entry, planSlot and booking are dropped', args: (s) => [{ ...s.foods[0], date: '2026-11-03' }] },
        { now: at(5), action: 'copyMeal', args: ['2026-11-02', '2026-11-04', 'mittag'] },
        { now: at(6), action: 'toggleShopping', args: ['2026-11-02:reis-roh'] },
      ],
    },
    restore: {
      description: 'Restoring a backup file replaces the data it contains, keeps keys it lacks, never takes syncMeta from the file, and stamps the restored values as a local change (tombstones stay).',
      steps: [
        { now: at(0), action: 'addFood', args: [lunch('Im Backup')] },
        { now: at(1), action: 'saveCheckIn', args: [{ date: '2026-11-02', sleep: 4, energy: 4, stress: 2, soreness: {} }] },
        { now: at(2), action: 'addFood', args: [lunch('Danach')] },
        { now: at(3), action: 'removeFood', args: (s) => [s.foods.find((f) => f.name === 'Danach')!.id] },
        { now: at(4), action: 'removeFood', args: (s) => [s.foods.find((f) => f.name === 'Im Backup')!.id] },
        {
          now: at(5),
          action: 'importData',
          note: 'a backup taken after the first two steps (first-release format, no mealPlan key)',
          args: (s) => {
            const { syncMeta: _m, owner: _o, rev: _r, mealPlan: _p, shoppingChecked: _c, recipes: _rc, supplements: _sp, supplementLog: _sl, measurements: _me, ...rest } = s as unknown as Record<string, unknown>
            const data = Object.fromEntries(Object.entries(rest).filter(([, v]) => typeof v !== 'function'))
            return [JSON.stringify({ ...data, foods: [{ id: 'f-backup', ...lunch('Im Backup') }], checkIns: [{ date: '2026-11-02', sleep: 4, energy: 4, stress: 2, soreness: {} }], syncMeta: { stamps: { ignored: 1 }, tombstones: {} } })]
          },
        },
      ],
    },
    'legacy-plan': {
      description: 'Data from an older version: German plan names without keys, a German split name, a session with dayName and a German note. Edits elsewhere leave these fields untouched; display maps them (i18n/legacy.json).',
      start: {
        profile: profile(),
        meso: {
          id: 'm-alt',
          number: 1,
          startDate: '2026-10-01T10:00:00.000Z',
          weeks: 5,
          split: 'Ganzkörper (3x)',
          completed: false,
          days: [
            { id: 'd1', name: 'Ganzkörper A', focus: 'Ganzer Körper', slots: [{ key: 'k1', slot: 'brust_compound', exerciseId: 'bankdruecken-lh', sets: 3, repMin: 8, repMax: 12, restSec: 120 }] },
          ],
        },
        sessions: [
          {
            id: 's-alt',
            mesoId: 'm-alt',
            planDayId: 'd1',
            dayName: 'Ganzkörper A',
            date: '2026-10-02',
            startedAt: '2026-10-02T16:00:00.000Z',
            finishedAt: '2026-10-02T17:00:00.000Z',
            week: 0,
            exercises: [{ key: 'k1', exerciseId: 'bankdruecken-lh', slot: 'brust_compound', repMin: 8, repMax: 12, restSec: 120, note: 'Testsatz: finde dein Gewicht für 12 saubere Wiederholungen', sets: [{ kind: 'arbeit', targetReps: 10, targetRir: 2, weight: 60, reps: 10, rir: 2, done: true }] }],
          } as never,
        ],
        syncMeta: { stamps: {}, tombstones: {} },
      },
      steps: [
        { now: at(0), action: 'addFood', args: [lunch('Reis')] },
        { now: at(1), action: 'editPlanSlot', args: ['d1', 'k1', { sets: 4 }] },
        { now: at(2), action: 'setKcalAdjustment', args: [-100] },
      ],
    },
    collections: {
      description: 'Every collection and the scalar keys, each through its store action.',
      steps: [
        { now: at(0), action: 'completeOnboarding', args: [profile({ daysPerWeek: 2 })] },
        { now: at(0.5), action: 'startSession', args: (s) => [buildSession({ meso: s.meso!, day: s.meso!.days[0], week: 0, level: 'fortgeschritten', library: LIB, history: [], warmupSets: false })] },
        { now: at(0.75), action: 'updateSet', args: (s) => [s.active!.exercises[0].key, 0, { weight: 50, reps: 12, rir: 2, done: true }] },
        { now: at(0.9), action: 'finishSession', args: [] },
        { now: at(1), action: 'addFood', args: [lunch('Reis')] },
        { now: at(2), action: 'addFoods', args: [[lunch('Ei', 55), lunch('Apfel', 180)]] },
        { now: at(3), action: 'updateFood', args: (s) => [s.foods[0].id, { grams: 175 }] },
        { now: at(4), action: 'addCardio', args: [{ date: '2026-11-02', activityId: 'gehen', minutes: 30, intensity: 1, kcal: 112 }] },
        { now: at(5), action: 'addMobility', args: [{ date: '2026-11-02', routineId: 'morgen', minutes: 8 }] },
        { now: at(6), action: 'saveCheckIn', args: [{ date: '2026-11-02', sleep: 3, energy: 4, stress: 2, soreness: { brust: 1 } }] },
        { now: at(7), action: 'logWeight', args: [79.6] },
        { now: at(8), action: 'logMeasurement', args: [{ date: '2026-11-02', values: { taille: 81.5, brust: 101 } }] },
        { now: at(9), action: 'saveRecipe', args: [{ id: 'r1', name: 'Porridge', servings: 2, items: [{ name: 'Hafer', grams: 100, per100 }] }] },
        { now: at(10), action: 'logRecipe', args: (s) => [s.recipes[0], 1, '2026-11-02', 'fruehstueck'] },
        { now: at(11), action: 'addSupplement', args: [{ name: 'Kreatin', dose: '5 g' }] },
        { now: at(12), action: 'toggleSupplement', args: (s) => [s.supplements[0].id] },
        { now: at(13), action: 'saveCustomFood', args: [{ id: 'cf1', name: 'Mein Müsli', per100: { kcal: 380, protein: 12, carbs: 60, fat: 9 }, custom: true }] },
        { now: at(14), action: 'addCustomExercise', args: [{ ...EXERCISES[0], id: 'custom-1', name: 'Meine Übung', custom: true }] },
        { now: at(15), action: 'setMealPlan', args: [['2026-11-03'], [{ id: '2026-11-03|abend|0', date: '2026-11-03', meal: 'abend', dishId: 'bibimbap', factor: 1 }]] },
        { now: at(16), action: 'toggleShopping', args: ['2026-11-02:reis-roh'] },
        { now: at(17), action: 'updateSettings', args: [{ warmupSets: false, language: 'en' }] },
        { now: at(18), action: 'setWeeklyGoal', args: [4] },
        { now: at(19), action: 'setMode', args: ['urlaub'] },
        { now: at(7 * 24 * 60 + 20), action: 'setMode', note: 'back a week later: the vacation days become frozen days', args: ['normal'] },
        { now: at(7 * 24 * 60 + 21), action: 'updateProfile', args: [{ weightKg: 79 }] },
        { now: at(7 * 24 * 60 + 22), action: 'startNextMeso', args: [1] },
      ],
    },
  }
}

/** fixtures/sequences/*.json */
export async function sequenceFiles(): Promise<Record<string, Sequence>> {
  const out: Record<string, Sequence> = {}
  for (const [name, def] of Object.entries(definitions())) {
    const startNow = def.steps[0].now
    const result = await replay({ startNow, start: def.start, steps: def.steps })
    out[`fixtures/sequences/${name}.json`] = {
      description: def.description,
      startNow,
      start: def.start && wire(def.start),
      steps: def.steps.map((s, i) => ({ now: s.now, action: s.action, args: result[i].args, ...(s.note ? { note: s.note } : {}), wire: result[i].wire })),
    }
  }
  return out
}
