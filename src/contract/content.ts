import { CARDIO, MOBILITY, routineSeconds } from '../domain/activities'
import { ANIMATION, CARDIO_ANIMATION, MOBILITY_ANIMATION } from '../domain/animations'
import { ANIM_VERSION } from '../domain/animVersions'
import { CLIP_VERSION } from '../domain/clipVersions'
import { EQUIPMENT_LABEL, EXERCISES, GYM_EQUIPMENT, HOME_EQUIPMENT_CHOICES, MUSCLE_LABEL, SLOT_LABEL } from '../domain/exercises'
import { FOODS } from '../domain/foods'
import { CATEGORY_OF, DISHES, SHOP_ORDER, dishDiet } from '../domain/meals'
import { MICROS_PER_100G } from '../domain/micronutrient-data'
import { MICRO_IDS, MICRO_UNIT, MICRO_UPPER } from '../domain/micronutrients'
import { mesoWeeks, splitFor } from '../domain/planner'
import { LADDER, REPS, winterArcDays } from '../domain/presets'
import { DISH_TEXT, EXTRA_TEXT } from '../i18n/content/dishes'
import { EXERCISE_TEXT } from '../i18n/content/exercises'
import { LEGAL_DOCS, NATIVE_PRIVACY, OPERATOR } from '../i18n/content/legal'
import { LANGS } from '../i18n/lang'

/** Built-in content, keyed the way the synced data refers to it (exercise, food, dish, routine ids). */
export function contentFiles(): Record<string, unknown> {
  const exercises = {
    note: 'German is the source text; en and vi come from src/i18n/content/exercises.ts. Ids are stored in plans and sessions and never change.',
    muscles: Object.keys(MUSCLE_LABEL),
    equipment: Object.keys(EQUIPMENT_LABEL),
    gymEquipment: GYM_EQUIPMENT,
    homeEquipmentChoices: HOME_EQUIPMENT_CHOICES,
    slots: Object.keys(SLOT_LABEL),
    exercises: EXERCISES.map((e) => ({
      id: e.id,
      slot: e.slot,
      primary: e.primary,
      secondary: e.secondary,
      equipment: e.equipment,
      loadType: e.loadType,
      compound: e.compound,
      increment: e.increment,
      minLevel: e.minLevel,
      name: { de: e.name, en: EXERCISE_TEXT.en[e.id][0], vi: EXERCISE_TEXT.vi[e.id][0] },
      cues: { de: e.cues, en: EXERCISE_TEXT.en[e.id][1], vi: EXERCISE_TEXT.vi[e.id][1] },
    })),
  }

  const foods = {
    note: 'Macros per 100 g. Micronutrients of built-in foods are not stored in synced entries; a missing key means no data, not zero. portion: grams of one typical portion, labelled per language; viPortion overrides it in Vietnamese.',
    micronutrients: { ids: MICRO_IDS, units: MICRO_UNIT, upperLimits: MICRO_UPPER },
    foods: FOODS.map((f) => ({ ...f, micros: MICROS_PER_100G[f.id] })),
  }

  const dishes = {
    note: 'Meal planner dishes. items: [foodId, grams] for one portion (factor 1). Names and steps per language. category: shopping list section of each food.',
    shopOrder: SHOP_ORDER,
    category: CATEGORY_OF,
    extras: EXTRA_TEXT,
    dishes: DISHES.map((d) => ({ ...d, diet: dishDiet(d), text: Object.fromEntries(LANGS.map((l) => [l, { name: DISH_TEXT[d.id][l][0], steps: DISH_TEXT[d.id][l][1] }])) })),
  }

  const presets = {
    note: 'Training programs. auto: the split depends on the training days (splitFor). winter_arc: each move is a ladder, the first rung the user can do is chosen (see golden/planner.json for the resulting plans).',
    mesoWeeks: { anfaenger: mesoWeeks('anfaenger'), fortgeschritten: mesoWeeks('fortgeschritten'), profi: mesoWeeks('profi') },
    autoSplits: Object.fromEntries([2, 3, 4, 5, 6].map((d) => [d, splitFor(d)])),
    winterArc: { ladders: LADDER, repOverrides: REPS, days: Object.fromEntries([2, 3, 4, 5, 6].map((d) => [d, winterArcDays(d)])) },
  }

  const mobility = {
    note: 'Guided routines. seconds per move (per side when sides is true). totalSeconds as the app shows it (routineSeconds).',
    routines: MOBILITY.map((r) => ({ ...r, totalSeconds: routineSeconds(r) })),
  }

  const cardio = {
    note: 'met: MET for intensity 1 (light), 2 (moderate), 3 (vigorous). kcal = round(met * weightKg * minutes / 60).',
    activities: CARDIO,
  }

  // the Lottie files the app requests (animVersions.ts, written by tools/anim/build.mjs); public/anim/index.json is a catalog, not one
  const assets = new Set(Object.keys(ANIM_VERSION))
  const animations = {
    note: 'Movement patterns. 2D: Lottie files in public/anim (tools/anim/build.mjs); "assets" lists the patterns that have one. 3D: Blender clips in public/anim3d (tools/anim3d); "clips" maps every pattern that has one to its content hash. Each clip is <pattern>-<light|dark>.mp4 (H.264), <pattern>-<light|dark>.hevc.mp4 (HEVC) and <pattern>-<light|dark>.jpg (poster), requested as anim3d/<file>?v=<hash>. A pattern with a clip plays the clip, else its Lottie file; some patterns exist only as clips. Mobility moves are keyed by their German name, cardio activities by id. A missing mapping means: show the written cues only.',
    assets: [...assets].sort(),
    clips: CLIP_VERSION,
    exercise: ANIMATION,
    mobilityMove: MOBILITY_ANIMATION,
    cardio: CARDIO_ANIMATION,
  }

  const legal = {
    note: 'Imprint and privacy notice. web: as shown on the website. nativePrivacy: the privacy notice of the iOS/Android apps (keychain/keystore, app file, camera permission). The German version is binding.',
    operator: OPERATOR,
    web: LEGAL_DOCS,
    nativePrivacy: NATIVE_PRIVACY,
  }

  return {
    'content/exercises.json': exercises,
    'content/foods.json': foods,
    'content/dishes.json': dishes,
    'content/presets.json': presets,
    'content/mobility.json': mobility,
    'content/cardio.json': cardio,
    'content/animations.json': animations,
    'content/legal.json': legal,
  }
}
