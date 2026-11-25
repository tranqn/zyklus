import { activityLog, achievementLevel, computeFlames, dayNum, dayStr, pausedDays, type FlameOptions } from '../../server/src/shared/flames'
import { EXERCISES, GYM_EQUIPMENT } from '../domain/exercises'
import { FOODS } from '../domain/foods'
import { DEFAULT_MEAL_PREFS, hashSeed, planDays, rng, shoppingList, suggestDishes, type MealPrefs, type PlannedMeal } from '../domain/meals'
import { goalRate, parseMealText, suggestAdjustment, targets, totals, weightTrend, weeklyRate } from '../domain/nutrition'
import { generateMesocycle, type GenerateOptions } from '../domain/planner'
import { applyTestResult, buildSession, cyclePosition, e1rm, nextTarget, warmups, type BuildArgs } from '../domain/progression'
import type { CheckIn, Equipment, Goal, Level, Location, Macros, Mesocycle, Profile, Program, SessionExercise, WorkoutSession } from '../domain/types'
import { addDays, daysBetween, startOfWeek, today, weekdayIndex } from '../domain/util'
import { canon, merge, normalize, track, type MergeOptions, type Stamps, type SyncDoc } from '../sync/merge'
import { CLOCK, pinned, wire } from './harness'

/*
 * Golden files: input and output of the real TypeScript functions. A native implementation feeds
 * `input` to its own function and must produce `output` exactly (after JSON: no undefined members).
 * Every case runs at `now` (default: CLOCK) in Europe/Berlin, with uid() counting from 1.
 */

export interface GoldenCase {
  fn: string
  name: string
  now?: string
  input: unknown
  output?: unknown
}
/**
 * What a `track` call stamped, for a native `track` that cannot compare object references:
 * scalar keys whose `s:<key>` stamp moved and, per collection, the ids whose `i:<collection>:<id>`
 * stamp moved. Derived from the real TypeScript output (see changeSet); ids that vanished are not
 * listed, they are the tombstones.
 */
export interface ChangeSet {
  scalars: string[]
  items: Record<string, string[]>
}
export interface GoldenFile {
  description: string
  cases: GoldenCase[]
}

const EX = new Map(EXERCISES.map((e) => [e.id, e]))
const FOOD_MAP = new Map(FOODS.map((f) => [f.id, f]))
const exercise = (id: string) => {
  const e = EX.get(id)
  if (!e) throw new Error(`unknown exercise ${id}`)
  return e
}

/** each function takes its own input shape; `never` lets them all share one table */
type Fn = (input: never) => unknown

/** Name -> function, as the golden files refer to them. Built-in content (exercises, foods) is implied. */
export const FNS: Record<string, Fn> = {
  generateMesocycle: (i: { profile: Profile; options?: GenerateOptions }) => generateMesocycle(i.profile, i.options),
  nextTarget: (i: { exerciseId: string; slot: { repMin: number; repMax: number }; last?: SessionExercise; rir: number; deload: boolean }) =>
    nextTarget(exercise(i.exerciseId), i.slot, i.last, i.rir, i.deload),
  buildSession: (i: Omit<BuildArgs, 'library' | 'day'> & { dayIndex: number }) => buildSession({ ...i, day: i.meso.days[i.dayIndex], library: EX }),
  cyclePosition: (i: { meso: Mesocycle; history: WorkoutSession[] }) => cyclePosition(i.meso, i.history),
  warmups: (i: { weight: number; increment: number }) => warmups(i.weight, i.increment),
  applyTestResult: (i: { exercise: SessionExercise; increment: number }) => applyTestResult(i.exercise, i.increment),
  e1rm: (i: { weight: number; reps: number; rir?: number }) => e1rm(i.weight, i.reps, i.rir),
  targets: (i: { profile: Profile; override?: number; adjustment?: number }) => targets(i.profile, i.override, i.adjustment),
  goalRate: (i: { profile: Profile }) => goalRate(i.profile),
  suggestAdjustment: (i: { profile: Profile; weights: { date: string; kg: number }[] }) => suggestAdjustment(i.profile, i.weights),
  weightTrend: (i: { weights: { date: string; kg: number }[] }) => weightTrend(i.weights),
  weeklyRate: (i: { weights: { date: string; kg: number }[]; days?: number }) => weeklyRate(i.weights, i.days),
  parseMealText: (i: { text: string; lang: 'de' | 'en' | 'vi' }) => parseMealText(i.text, FOODS, i.lang),
  totals: (i: { entries: { grams: number; per100: Macros }[] }) => totals(i.entries),
  rng: (i: { seed: number; count: number }) => {
    const r = rng(i.seed)
    return Array.from({ length: i.count }, () => r())
  },
  hashSeed: (i: { text: string }) => hashSeed(i.text),
  planDays: (i: { dates: string[]; target: Macros; prefs: MealPrefs; seed: number; before?: PlannedMeal[] }) => planDays(i.dates, i.target, i.prefs, FOOD_MAP, { seed: i.seed, before: i.before }),
  suggestDishes: (i: { remaining: Macros; prefs: MealPrefs; n?: number }) => suggestDishes(i.remaining, i.prefs, FOOD_MAP, i.n),
  shoppingList: (i: { planned: PlannedMeal[]; prefs: MealPrefs }) => shoppingList(i.planned, i.prefs),
  flames: (i: { activity: Parameters<typeof activityLog>[0]; options: FlameOptions }) => computeFlames(activityLog(i.activity), i.options),
  activityLog: (i: { activity: Parameters<typeof activityLog>[0] }) => activityLog(i.activity),
  pausedDays: (i: { frozen?: string[]; mode?: string; modeSince?: string; today: string }) => pausedDays(i.frozen, i.mode, i.modeSince, i.today),
  achievementLevel: (i: { id: Parameters<typeof achievementLevel>[0]; value: number }) => achievementLevel(i.id, i.value),
  merge: (i: { local: SyncDoc; remote: SyncDoc; options?: MergeOptions }) => merge(i.local, i.remote, i.options),
  track: (i: { prev: Record<string, unknown>; next: Record<string, unknown>; meta: { stamps: Stamps; tombstones: Stamps }; now: number; skip?: string[]; changes?: ChangeSet }) => track(i.prev, i.next, i.meta, i.now, i.skip),
  canon: (i: { raw: string }) => canon(JSON.parse(i.raw)),
  normalize: (i: { state: Record<string, unknown>; stamps?: Stamps }) => normalize(i.state, i.stamps),
  day: () => ({ today: today(), weekday: weekdayIndex(today()), weekStart: startOfWeek(today()), localHour: new Date().getHours(), utcDay: dayStr(Math.floor(Date.now() / 86_400_000)) }),
  addDays: (i: { date: string; n: number }) => addDays(i.date, i.n),
  daysBetween: (i: { a: string; b: string }) => daysBetween(i.a, i.b),
  startOfWeek: (i: { date: string }) => startOfWeek(i.date),
  dayNum: (i: { date: string }) => dayNum(i.date),
}

/** Compute one case: pinned clock, fresh uid sequence, JSON as on the wire. */
export function run(c: GoldenCase): unknown {
  const fn = FNS[c.fn]
  if (!fn) throw new Error(`unknown golden function ${c.fn}`)
  return pinned(() => wire(fn(c.input as never)), c.now ?? CLOCK) ?? null
}

/** The change set of one `track` result: the stamps that differ between the input meta and the output. */
export function changeSet(meta: { stamps: Stamps }, out: { stamps: Stamps } | null): ChangeSet {
  const set: ChangeSet = { scalars: [], items: {} }
  for (const [k, v] of Object.entries(out?.stamps ?? {})) {
    if (meta.stamps[k] === v) continue
    if (k.startsWith('s:')) set.scalars.push(k.slice(2))
    else if (k.startsWith('i:')) {
      // `i:<collection>:<id>`: collection names have no colon, ids may
      const cut = k.indexOf(':', 2)
      ;(set.items[k.slice(2, cut)] ??= []).push(k.slice(cut + 1))
    }
  }
  set.scalars.sort()
  return { scalars: set.scalars, items: Object.fromEntries(Object.keys(set.items).sort().map((c) => [c, set.items[c].sort()])) }
}

const TRAINING_DAYS: Record<number, number[]> = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5] }
const HOME: Equipment[] = ['kurzhantel', 'bank', 'klimmzugstange', 'baender']
export const profile = (p: Partial<Profile> = {}): Profile => ({
  name: 'Testi',
  sex: 'm',
  age: 30,
  heightCm: 180,
  weightKg: 80,
  activity: 1.4,
  goal: 'muskelaufbau',
  level: 'fortgeschritten',
  location: 'studio',
  equipment: GYM_EQUIPMENT,
  daysPerWeek: 3,
  sessionMinutes: 60,
  trainingDays: TRAINING_DAYS[p.daysPerWeek ?? 3],
  createdAt: '2026-11-02',
  ...p,
})

/** A finished copy of a built session: every set done as planned (test sets at 60 kg x 10). */
export function finished(s: WorkoutSession, finishedAt: string, over = 0): WorkoutSession {
  return {
    ...s,
    finishedAt,
    exercises: s.exercises.map((e) => ({
      ...e,
      sets: e.sets
        .filter((x) => x.kind !== 'aufwaermen')
        .map((x) => ({ ...x, done: true, weight: x.targetWeight ?? (exercise(e.exerciseId).loadType === 'gewicht' ? 60 : undefined), reps: x.targetReps + over, rir: x.targetRir })),
    })),
  }
}

function plannerCases(): GoldenCase[] {
  const cases: GoldenCase[] = []
  const goals: Goal[] = ['muskelaufbau', 'fettabbau', 'rekomposition', 'kraft']
  const levels: Level[] = ['anfaenger', 'fortgeschritten', 'profi']
  const places: [Location, Equipment[]][] = [
    ['studio', GYM_EQUIPMENT],
    ['zuhause', HOME],
  ]
  const programs: Program[] = ['auto', 'winter_arc']
  for (const program of programs)
    for (const goal of goals)
      for (const level of levels)
        for (const [location, equipment] of places)
          for (const days of [2, 3, 4, 5, 6])
            cases.push({ fn: 'generateMesocycle', name: `${program} ${goal} ${level} ${location} ${days}d`, input: { profile: profile({ goal, level, location, equipment, daysPerWeek: days, program }) } })
  const base = pinned(() => generateMesocycle(profile()))
  cases.push({ fn: 'generateMesocycle', name: 'second cycle keeps the exercises, one bonus set', input: { profile: profile(), options: { mesoNumber: 2, previous: base, volumeBonus: 1 } } })
  cases.push({ fn: 'generateMesocycle', name: 'excluded exercises', input: { profile: profile(), options: { excluded: ['bankdruecken-lh', 'kniebeuge-lh'] } } })
  cases.push({ fn: 'generateMesocycle', name: '45 minutes per session', input: { profile: profile({ sessionMinutes: 45 }) } })
  cases.push({ fn: 'generateMesocycle', name: '90 minutes per session', input: { profile: profile({ sessionMinutes: 90, daysPerWeek: 4 }) } })
  return cases
}

function progressionCases(): GoldenCase[] {
  const meso = pinned(() => generateMesocycle(profile()))
  const level: Level = 'fortgeschritten'
  const first = pinned(() => buildSession({ meso, day: meso.days[0], week: 0, level, library: EX, history: [], warmupSets: true }))
  const done1 = finished(first, '2026-11-02T12:00:00.000Z')
  const done2 = finished(pinned(() => buildSession({ meso, day: meso.days[0], week: 1, level, library: EX, history: [done1], warmupSets: true }), '2026-11-09T11:00:00.000Z'), '2026-11-09T12:00:00.000Z', 3)
  const tired: CheckIn = { date: '2026-11-16', sleep: 2, energy: 2, stress: 4, soreness: { brust: 3 } }
  const weighted = first.exercises.find((e) => exercise(e.exerciseId).loadType === 'gewicht')!
  const bw = EXERCISES.find((e) => e.loadType === 'koerpergewicht')!
  const set = (weight: number | undefined, reps: number, kind: 'arbeit' | 'test' = 'arbeit') => ({ kind, targetReps: reps, targetRir: 2, weight, reps, rir: 2, done: true })
  const last = (sets: ReturnType<typeof set>[]): SessionExercise => ({ ...weighted, sets })
  const slot = { repMin: 8, repMax: 12 }
  const testSe: SessionExercise = {
    ...weighted,
    sets: [
      { kind: 'test', targetReps: 10, targetRir: 2, weight: 60, reps: 10, rir: 2, done: true },
      { kind: 'arbeit', targetReps: 10, targetRir: 2, done: false },
      { kind: 'arbeit', targetReps: 8, targetRir: 1, done: false },
    ],
  }
  return [
    ...[20, 30, 60, 80, 100, 142.5].map((weight) => ({ fn: 'warmups', name: `${weight} kg`, input: { weight, increment: 2.5 } })),
    { fn: 'warmups', name: 'increment 0 falls back to 2.5', input: { weight: 90, increment: 0 } },
    { fn: 'e1rm', name: '100 x 5 @ RIR 2', input: { weight: 100, reps: 5, rir: 2 } },
    { fn: 'nextTarget', name: 'no history: test set', input: { exerciseId: weighted.exerciseId, slot, rir: 2, deload: false } },
    { fn: 'nextTarget', name: 'top of the range on every set: more weight', input: { exerciseId: weighted.exerciseId, slot, last: last([set(60, 12), set(60, 12)]), rir: 2, deload: false } },
    { fn: 'nextTarget', name: 'inside the range: one more rep', input: { exerciseId: weighted.exerciseId, slot, last: last([set(60, 10), set(60, 9)]), rir: 2, deload: false } },
    { fn: 'nextTarget', name: 'clearly below the range: recalculated from e1RM', input: { exerciseId: weighted.exerciseId, slot, last: last([set(80, 5), set(80, 4)]), rir: 2, deload: false } },
    { fn: 'nextTarget', name: 'deload week', input: { exerciseId: weighted.exerciseId, slot, last: last([set(60, 10)]), rir: 4, deload: true } },
    { fn: 'nextTarget', name: 'bodyweight, no history', input: { exerciseId: bw.id, slot, rir: 2, deload: false } },
    { fn: 'nextTarget', name: 'bodyweight: one more rep', input: { exerciseId: bw.id, slot, last: { ...weighted, exerciseId: bw.id, sets: [set(undefined, 12), set(undefined, 10)] }, rir: 2, deload: false } },
    { fn: 'nextTarget', name: 'bodyweight deload', input: { exerciseId: bw.id, slot, last: { ...weighted, exerciseId: bw.id, sets: [set(undefined, 12)] }, rir: 4, deload: true } },
    { fn: 'buildSession', name: 'first session of the cycle (test sets, warm-ups)', input: { meso, dayIndex: 0, week: 0, level, history: [], warmupSets: true } },
    { fn: 'buildSession', name: 'week 2 after a finished session', now: '2026-11-09T11:00:00.000Z', input: { meso, dayIndex: 0, week: 1, level, history: [done1], warmupSets: true } },
    { fn: 'buildSession', name: 'week 3, reps above range last time, no warm-ups', now: '2026-11-16T11:00:00.000Z', input: { meso, dayIndex: 0, week: 2, level, history: [done1, done2], warmupSets: false } },
    { fn: 'buildSession', name: 'tired check-in', now: '2026-11-16T11:00:00.000Z', input: { meso, dayIndex: 1, week: 2, level, history: [done1, done2], warmupSets: true, checkIn: tired } },
    { fn: 'buildSession', name: 'deload week', now: '2026-11-30T11:00:00.000Z', input: { meso, dayIndex: 0, week: meso.weeks - 1, level, history: [done1, done2], warmupSets: true } },
    { fn: 'buildSession', name: 're-entry after a break', now: '2026-11-16T11:00:00.000Z', input: { meso, dayIndex: 0, week: 2, level, history: [done1, done2], warmupSets: true, reentry: true } },
    { fn: 'cyclePosition', name: 'nothing done', input: { meso, history: [] } },
    { fn: 'cyclePosition', name: 'two done', input: { meso, history: [done1, done2] } },
    { fn: 'cyclePosition', name: 'unfinished sessions do not count', input: { meso, history: [done1, { ...done2, finishedAt: undefined }] } },
    { fn: 'cyclePosition', name: 'whole cycle done', input: { meso, history: Array.from({ length: meso.days.length * meso.weeks }, (_, i) => ({ ...done1, id: `s${i}` })) } },
    { fn: 'applyTestResult', name: 'test set 60 x 10 sets the remaining work sets', input: { exercise: testSe, increment: 2.5 } },
    { fn: 'applyTestResult', name: 'test set not done yet: unchanged', input: { exercise: { ...testSe, sets: testSe.sets.map((s) => ({ ...s, done: false })) }, increment: 2.5 } },
  ]
}

function nutritionCases(): GoldenCase[] {
  const weights = (start: string, kg: number[], everyDays = 2) => kg.map((k, i) => ({ date: addDays(start, i * everyDays), kg: k }))
  const lose = weights('2026-10-05', [84, 83.8, 83.5, 83.3, 83.1, 82.8, 82.6, 82.4, 82.1, 81.9, 81.7, 81.4, 81.2, 81])
  const flat = weights('2026-10-05', [80, 80.2, 79.9, 80.1, 80, 80.1, 79.9, 80, 80.2, 80, 80.1, 79.9, 80, 80.1])
  const gain = weights('2026-10-05', [70, 70.2, 70.5, 70.7, 71, 71.3, 71.5, 71.8, 72, 72.3, 72.6, 72.8, 73.1, 73.4])
  // 60 daily entries losing exactly the goal rate of an 81 kg person (0.6 % a week)
  const onTrack = Array.from({ length: 60 }, (_, i) => ({ date: addDays('2026-09-03', i), kg: Math.round((84 - (i * 0.486) / 7) * 100) / 100 }))
  const texts: [string, 'de' | 'en' | 'vi'][] = [
    ['200g Reis, 2 Eier und ein Apfel', 'de'],
    ['150 g Hähnchenbrust mit Brokkoli', 'de'],
    ['Haferflocken 80g, Banane, 1 Glas Milch', 'de'],
    ['2 eggs and a banana, 200g rice', 'en'],
    ['chicken breast 150 g, broccoli', 'en'],
    ['1 chén cơm, 2 quả trứng', 'vi'],
    ['phở gà, cà phê sữa đá', 'vi'],
    ['banh mi, sua dau nanh', 'vi'],
  ]
  const p = profile()
  return [
    ...(['muskelaufbau', 'fettabbau', 'rekomposition', 'kraft'] as Goal[]).map((goal) => ({ fn: 'targets', name: goal, input: { profile: profile({ goal }) } })),
    { fn: 'targets', name: 'woman, 55, light activity', input: { profile: profile({ sex: 'w', age: 55, weightKg: 62, heightCm: 165, activity: 1.3 }) } },
    { fn: 'targets', name: 'kcal override', input: { profile: p, override: 2400 } },
    { fn: 'targets', name: 'adjustment -150', input: { profile: profile({ goal: 'fettabbau' }), adjustment: -150 } },
    ...(['muskelaufbau', 'fettabbau', 'rekomposition', 'kraft'] as Goal[]).map((goal) => ({ fn: 'goalRate', name: goal, input: { profile: profile({ goal }) } })),
    { fn: 'suggestAdjustment', name: 'too little data', input: { profile: p, weights: lose.slice(0, 3) } },
    { fn: 'suggestAdjustment', name: 'fat loss on track', input: { profile: profile({ goal: 'fettabbau', weightKg: 81 }), weights: onTrack } },
    { fn: 'suggestAdjustment', name: 'fat loss faster than planned: more kcal', input: { profile: profile({ goal: 'fettabbau', weightKg: 81 }), weights: lose } },
    { fn: 'suggestAdjustment', name: 'muscle gain, weight flat: increase', input: { profile: profile({ weightKg: 80 }), weights: flat } },
    { fn: 'suggestAdjustment', name: 'muscle gain too fast: decrease', input: { profile: profile({ weightKg: 73.4 }), weights: gain } },
    { fn: 'weightTrend', name: 'falling', input: { weights: lose } },
    { fn: 'weightTrend', name: 'single entry', input: { weights: lose.slice(0, 1) } },
    { fn: 'weeklyRate', name: 'falling, 21 days', input: { weights: lose } },
    { fn: 'weeklyRate', name: 'too short', input: { weights: lose.slice(0, 2) } },
    ...texts.map(([text, lang]) => ({ fn: 'parseMealText', name: `${lang}: ${text}`, input: { text, lang } })),
    { fn: 'totals', name: 'two entries', input: { entries: [{ grams: 200, per100: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 } }, { grams: 55, per100: { kcal: 155, protein: 13, carbs: 1.1, fat: 11 } }] } },
  ]
}

function mealCases(): GoldenCase[] {
  const week = Array.from({ length: 7 }, (_, i) => addDays('2026-11-02', i))
  const target = targets(profile(), undefined, 0)
  const prefs: [string, MealPrefs][] = [
    ['default', DEFAULT_MEAL_PREFS],
    ['vegan', { ...DEFAULT_MEAL_PREFS, diet: 'vegan' }],
    ['vegetarian, lactose-free, no nuts', { ...DEFAULT_MEAL_PREFS, diet: 'vegetarisch', lactoseFree: true, noNuts: true }],
    ['quick, meal prep, no pork', { ...DEFAULT_MEAL_PREFS, quick: true, mealPrep: true, noPork: true }],
  ]
  const planned = pinned(() => planDays(week, target, DEFAULT_MEAL_PREFS, FOOD_MAP, { seed: 7 }))
  return [
    ...[0, 1, 42, 2026, 4294967295].map((seed) => ({ fn: 'rng', name: `mulberry32 seed ${seed}`, input: { seed, count: 8 } })),
    ...['2026-11-02', 'Zyklus', 'phở'].map((text) => ({ fn: 'hashSeed', name: text, input: { text } })),
    ...prefs.flatMap(([name, p]) => [1, 12345].map((seed) => ({ fn: 'planDays', name: `week, ${name}, seed ${seed}`, input: { dates: week, target, prefs: p, seed } }))),
    { fn: 'planDays', name: 'next week after a planned one (variety, meal prep)', input: { dates: week.map((d) => addDays(d, 7)), target, prefs: { ...DEFAULT_MEAL_PREFS, mealPrep: true }, seed: 3, before: planned } },
    { fn: 'suggestDishes', name: 'what fits the rest of the day', input: { remaining: { kcal: 800, protein: 50, carbs: 80, fat: 25 }, prefs: DEFAULT_MEAL_PREFS, n: 3 } },
    { fn: 'shoppingList', name: 'the planned week', input: { planned, prefs: DEFAULT_MEAL_PREFS } },
    { fn: 'shoppingList', name: 'the planned week, lactose-free', input: { planned, prefs: { ...DEFAULT_MEAL_PREFS, lactoseFree: true } } },
  ]
}

function flameCases(): GoldenCase[] {
  const MON = '2026-10-05'
  const d = (i: number) => addDays(MON, i)
  const cardio = (...days: number[]) => days.map((i, n) => ({ id: `c${n}`, date: d(i), minutes: 20 }))
  const opts = (todayIdx: number, more: Partial<FlameOptions> = {}): FlameOptions => ({ today: d(todayIdx), defaultGoal: 3, ...more })
  return [
    { fn: 'activityLog', name: 'sessions, cardio and mobility per day', input: { activity: { sessions: [{ date: d(0), startedAt: `${d(0)}T17:00:00.000Z`, finishedAt: `${d(0)}T18:05:00.000Z`, exercises: [{ sets: [{ done: true }] }] }, { date: d(1), startedAt: `${d(1)}T17:00:00.000Z`, finishedAt: `${d(1)}T17:30:00.000Z`, exercises: [{ sets: [{ done: false }] }] }], cardio: [{ date: d(0), minutes: 5 }, { date: d(1), minutes: 7 }], mobility: [{ date: d(1), minutes: 4 }, { date: d(2), minutes: 9 }] } } },
    { fn: 'flames', name: 'three days in a row, active today', input: { activity: { cardio: cardio(0, 1, 2) }, options: opts(2) } },
    { fn: 'flames', name: 'yesterday active, today still open (at risk)', input: { activity: { cardio: cardio(0, 1) }, options: opts(2) } },
    { fn: 'flames', name: 'a missed day costs a shield', input: { activity: { cardio: cardio(0, 1, 2, 4, 5) }, options: opts(5) } },
    { fn: 'flames', name: 'weekly goal reached three weeks running', input: { activity: { cardio: cardio(0, 2, 4, 7, 9, 11, 14, 16, 18) }, options: opts(18) } },
    { fn: 'flames', name: 'vacation days neither count nor break', input: { activity: { cardio: cardio(0, 1, 2, 6, 7) }, options: opts(7, { paused: [d(3), d(4), d(5)] }) } },
    { fn: 'flames', name: 'weekly goal changed from 3 to 5', input: { activity: { cardio: cardio(0, 1, 2, 7, 8, 9) }, options: opts(10, { goals: [{ from: d(7), days: 5 }] }) } },
    { fn: 'flames', name: 'comeback after more than a week', input: { activity: { cardio: cardio(0, 1, 12, 13) }, options: opts(13) } },
    { fn: 'flames', name: 'mobility under 10 minutes is no active day', input: { activity: { mobility: [{ date: d(0), minutes: 9 }], cardio: cardio(1) }, options: opts(1) } },
    { fn: 'pausedDays', name: 'frozen days plus a running vacation', input: { frozen: [d(0), d(1)], mode: 'urlaub', modeSince: d(5), today: d(7) } },
    { fn: 'pausedDays', name: 'normal mode', input: { frozen: [d(0)], mode: 'normal', today: d(7) } },
    ...([['daily', 2], ['daily', 7], ['days', 100], ['minutes', 999], ['weekly', 4], ['comeback', 1], ['friends', 3]] as const).map(([id, value]) => ({ fn: 'achievementLevel', name: `${id} ${value}`, input: { id, value } })),
  ]
}

function syncCases(): GoldenCase[] {
  const doc = (state: Record<string, unknown>, stamps: Stamps = {}, tombstones: Stamps = {}, v: 1 | 2 = 2): SyncDoc => ({ v, state, stamps, tombstones })
  const food = (id: string, grams = 100, extra: Record<string, unknown> = {}) => ({ id, date: '2026-11-02', meal: 'mittag', name: id, grams, per100: { kcal: 100, protein: 10, carbs: 10, fat: 1 }, ...extra })
  const T = Date.parse(CLOCK)
  const slot = (booking?: string) => ({ id: '2026-11-02|mittag|0', date: '2026-11-02', meal: 'mittag', dishId: 'pho-ga', factor: 1, logged: !!booking, booking })
  const entry = (id: string, booking: string) => food(id, 100, { planSlot: '2026-11-02|mittag|0', booking })
  return [
    { fn: 'merge', name: 'items from two devices: remote order first, then local-only', input: { local: doc({ foods: [food('a')] }, { 'i:foods:a': 1 }), remote: doc({ foods: [food('b')] }, { 'i:foods:b': 2 }) } },
    { fn: 'merge', name: 'newer edit of the same item wins', input: { local: doc({ foods: [food('a', 100)] }, { 'i:foods:a': 5 }), remote: doc({ foods: [food('a', 250)] }, { 'i:foods:a': 9 }) } },
    { fn: 'merge', name: 'tombstone beats an older item', input: { local: doc({ foods: [food('a')] }, { 'i:foods:a': 1 }), remote: doc({ foods: [] }, { 'i:foods:a': 1 }, { 'foods:a': 5 }) } },
    { fn: 'merge', name: 're-added date item beats an older tombstone', input: { local: doc({ weights: [] }, {}, { 'weights:2026-11-02': 5 }), remote: doc({ weights: [{ date: '2026-11-02', kg: 80 }] }, { 'i:weights:2026-11-02': 10 }) } },
    { fn: 'merge', name: 'equal stamps: the larger canonical JSON wins', input: { local: doc({ profile: { name: 'A', age: 30 } }, { 's:profile': 7 }), remote: doc({ profile: { age: 30, name: 'B' } }, { 's:profile': 7 }) } },
    { fn: 'merge', name: 'unstamped: a defined value beats undefined', input: { local: doc({ kcalAdjustment: 0 }), remote: doc({ kcalAdjustment: 100, profile: { name: 'Konto' } }) } },
    { fn: 'merge', name: 'first sync: unstamped account values win (preferRemote)', input: { local: doc({ settings: { warmupSets: true } }), remote: doc({ settings: { warmupSets: false } }), options: { preferRemote: true } } },
    { fn: 'merge', name: 'first sync: a stamped local edit still wins', input: { local: doc({ kcalAdjustment: 200 }, { 's:kcalAdjustment': 10 }), remote: doc({ kcalAdjustment: 50 }, { 's:kcalAdjustment': 5 }), options: { preferRemote: true } } },
    { fn: 'merge', name: 'a newer clear (undefined) beats an older value', input: { local: doc({ active: { id: 's1' } }, { 's:active': 1 }), remote: doc({}, { 's:active': 2 }) } },
    { fn: 'merge', name: 'sorted collections stay sorted, ties by id', input: { local: doc({ sessions: [{ id: 'b', startedAt: '2026-11-02T10:00' }, { id: 'a', startedAt: '2026-11-02T10:00' }] }, { 'i:sessions:a': 1, 'i:sessions:b': 1 }), remote: doc({ sessions: [{ id: 'c', startedAt: '2026-11-01T09:00' }] }, { 'i:sessions:c': 1 }) } },
    { fn: 'merge', name: 'unknown fields inside items survive', input: { local: doc({ foods: [food('a', 100, { futureField: { x: 1 } })] }, { 'i:foods:a': 3 }), remote: doc({ foods: [] }) } },
    { fn: 'merge', name: 'version 1 and 2 merge into version 2', input: { local: doc({ kcalAdjustment: 1 }, { 's:kcalAdjustment': 1 }, {}, 1), remote: doc({ kcalAdjustment: 2 }, { 's:kcalAdjustment': 2 }) } },
    { fn: 'merge', name: 'two bookings of one slot: the winning plan item decides, losers get tombstones', input: { local: doc({ mealPlan: [slot('b1')], foods: [entry('x1', 'b1')] }, { 'i:mealPlan:2026-11-02|mittag|0': 5, 'i:foods:x1': 5 }), remote: doc({ mealPlan: [slot('b2')], foods: [entry('y1', 'b2')] }, { 'i:mealPlan:2026-11-02|mittag|0': 6, 'i:foods:y1': 6 }) } },
    { fn: 'track', name: 'changed scalar, new item, removed item', input: { prev: { profile: { n: 1 }, foods: [food('a'), food('b')] }, next: { profile: { n: 2 }, foods: [food('a'), food('c')] }, meta: { stamps: {}, tombstones: {} }, now: T } },
    { fn: 'track', name: 'hybrid logical clock: an edit after a newer pulled stamp', input: { prev: { profile: { name: 'Server' } }, next: { profile: { name: 'Gerät' } }, meta: { stamps: { 's:profile': T + 3_600_000 }, tombstones: {} }, now: T } },
    { fn: 'track', name: 'delete with a lagging clock', input: { prev: { foods: [food('a')] }, next: { foods: [] }, meta: { stamps: { 'i:foods:a': T + 3_600_000 }, tombstones: {} }, now: T } },
    { fn: 'track', name: 're-adding a deleted date counts its tombstone', input: { prev: { weights: [] }, next: { weights: [{ date: '2026-11-02', kg: 80 }] }, meta: { stamps: {}, tombstones: { 'weights:2026-11-02': T + 60_000 } }, now: T } },
    { fn: 'track', name: 'nothing changed (same item objects are compared by value here)', input: { prev: { kcalAdjustment: 0 }, next: { kcalAdjustment: 0 }, meta: { stamps: {}, tombstones: {} }, now: T } },
    { fn: 'normalize', name: 'slot with booking keeps its entries only', input: { state: { mealPlan: [slot('b2')], foods: [entry('x1', 'b1'), entry('y1', 'b2'), food('free')] } } },
    { fn: 'normalize', name: 'pruned slot: newest booking wins', input: { state: { mealPlan: [], foods: [entry('x1', 'b1'), entry('y1', 'b2')] }, stamps: { 'i:foods:x1': 9, 'i:foods:y1': 7 } } },
    { fn: 'normalize', name: 'pruned slot, equal stamps: larger booking id wins', input: { state: { mealPlan: [], foods: [entry('x1', 'b1'), entry('y1', 'b2')] }, stamps: { 'i:foods:x1': 5, 'i:foods:y1': 5 } } },
    ...canonCases(),
  ]
}

/** Raw JSON texts, written exactly as a client might store them: the exporter must not normalize them. */
function canonCases(): GoldenCase[] {
  const raw = (name: string, text: string): GoldenCase => ({ fn: 'canon', name, input: { raw: text } })
  return [
    raw('negative zero is written as 0', '-0'),
    raw('negative zero inside a structure', '{"a":-0,"b":[-0,0,-0.0]}'),
    raw('2^53 - 1', '9007199254740991'),
    raw('2^53', '9007199254740992'),
    raw('2^53 + 1 is read as 2^53', '9007199254740993'),
    raw('2^53 + 2', '9007199254740994'),
    raw('shortest decimal of 0.1 + 0.2', '0.30000000000000004'),
    raw('75.0, 75 and 7.5e1 are one value', '[75.0,75,7.5e1,75e0,0.75E2]'),
    raw('smallest subnormal', '5e-324'),
    raw('largest double', '1.7976931348623157e308'),
    raw('1e-6 stays decimal', '1e-6'),
    raw('1e-7 gets an exponent', '1e-7'),
    raw('1.5e-7 gets an exponent', '1.5e-7'),
    raw('1e20 is written out', '1e20'),
    raw('1e21 gets an exponent', '1e21'),
    raw('123456789012345680000 (just below 1e21)', '123456789012345680000'),
    raw('long digits are rounded to the double', '[0.1,1.0000000000000002,100.00000000000001,4.35,0.000001234,12345678901234567890]'),
    raw('numeric-looking keys sort as strings', '{"b":1,"10":2,"2":3,"1":4,"01":5,"-1":6,"a":7}'),
    raw('keys sort by UTF-16 code units, not code points', '{"\\uffff":1,"\\ud83d\\ude00":2,"a":3,"\\ue000":4}'),
    raw('non-BMP key written literally', '{"😀":1,"é":2,"z":3}'),
    raw('non-BMP value', '"a😀b"'),
    raw('lone high surrogate', '"\\ud800"'),
    raw('lone low surrogate', '"x\\udc00y"'),
    raw('surrogate pair is kept, a reversed pair is two lone surrogates', '["\\ud83d\\ude00","\\ude00\\ud83d"]'),
    raw('lone surrogate as a key', '{"\\ud800":1,"a":2}'),
    raw('control characters are escaped', '"\\u0000\\u0001\\b\\t\\n\\u000b\\f\\r\\u001f"'),
    raw('quote, backslash, DEL and line separators', '"\\"\\\\\\u007f\\u2028\\u2029/"'),
    raw('control characters in a key', '{"a\\nb":1,"a\\u0000b":2}'),
    raw('nested arrays with null slots', '[[1,null],[null,[null,{"a":null}]],{"a":[null,null],"b":null}]'),
    raw('empty containers and whitespace', ' { "b" : [ ] , "a" : { } } '),
    raw('literals', '[true,false,null]'),
  ]
}

function dayCases(): GoldenCase[] {
  const at = (name: string, now: string) => ({ fn: 'day', name, now, input: {} })
  return [
    at('Monday 23:59:59.999 in Berlin', '2026-11-02T22:59:59.999Z'),
    at('Tuesday 00:00 in Berlin', '2026-11-02T23:00:00.000Z'),
    at('Sunday 23:59 (still the old week)', '2026-11-08T22:59:59.999Z'),
    at('Monday 00:00 (new week)', '2026-11-08T23:00:00.000Z'),
    at('DST start: 01:59:59 CET', '2026-03-29T00:59:59.000Z'),
    at('DST start: 03:00 CEST', '2026-03-29T01:00:00.000Z'),
    at('DST end: 02:59:59 CEST', '2026-10-25T00:59:59.000Z'),
    at('DST end: 02:00 CET (second time)', '2026-10-25T01:00:00.000Z'),
    at('New Year in Berlin, still 2026 in UTC', '2026-12-31T23:30:00.000Z'),
    ...([['2026-03-28', 1], ['2026-03-29', 1], ['2026-10-24', 1], ['2026-10-25', -1], ['2026-12-31', 1], ['2028-02-28', 1], ['2026-11-02', -35]] as const).map(([date, n]) => ({ fn: 'addDays', name: `${date} ${n > 0 ? '+' : ''}${n}`, input: { date, n } })),
    ...([['2026-03-28', '2026-03-30'], ['2026-10-24', '2026-10-26'], ['2026-11-02', '2026-11-01']] as const).map(([a, b]) => ({ fn: 'daysBetween', name: `${a} -> ${b}`, input: { a, b } })),
    ...['2026-11-08', '2026-11-09', '2026-03-29'].map((date) => ({ fn: 'startOfWeek', name: date, input: { date } })),
    ...['1970-01-01', '2026-11-02', '0001-01-01'].map((date) => ({ fn: 'dayNum', name: `${date} (flames use UTC day numbers)`, input: { date } })),
  ]
}

/** golden/*.json: inputs with their outputs. */
export function goldenFiles(): Record<string, GoldenFile> {
  const files: Record<string, GoldenFile> = {
    'golden/planner.json': { description: 'generateMesocycle over goals × levels × places × training days × program, plus options (second cycle, excluded exercises, session length).', cases: plannerCases() },
    'golden/progression.json': { description: 'warmups, e1rm, nextTarget (double progression), buildSession, cyclePosition, applyTestResult.', cases: progressionCases() },
    'golden/nutrition.json': { description: 'targets, goalRate, suggestAdjustment, weightTrend, weeklyRate, parseMealText (de/en/vi), totals.', cases: nutritionCases() },
    'golden/meals.json': { description: 'Meal planner: rng (mulberry32, 32-bit unsigned arithmetic), hashSeed, planDays, suggestDishes, shoppingList.', cases: mealCases() },
    'golden/flames.json': { description: 'Flames replay (server/src/shared/flames.ts): activityLog, computeFlames, pausedDays, achievementLevel. Day numbers are UTC days.', cases: flameCases() },
    'golden/sync.json': { description: 'merge (deterministic last-writer-wins with tombstones), track (hybrid logical clock; input.changes is the change set: scalar keys and item ids whose stamp moved), normalize (one booking per meal slot), canon (canonical JSON of raw JSON texts: input.raw is parsed with JSON.parse, output is the canonical string).', cases: syncCases() },
    'golden/days.json': { description: 'Day boundaries in Europe/Berlin: local date at midnight, DST changes, week change (weeks start on Monday), date arithmetic.', cases: dayCases() },
  }
  for (const f of Object.values(files))
    for (const c of f.cases) {
      c.output = run(c)
      if (c.fn === 'track') {
        const input = c.input as { meta: { stamps: Stamps }; changes?: ChangeSet }
        input.changes = changeSet(input.meta, c.output as { stamps: Stamps } | null)
      }
    }
  return files
}
