/*
 * The shared vocabulary of accessibility ids: data-testid in the web app (Playwright), accessibility
 * identifiers in the native apps (XCUITest, Espresso) and Maestro flows. `<x>` is a variable part;
 * "repeated" ids occur once per row, select them by index in document order. "native" ids exist only in the
 * native apps (the web app has no such element); every other id also exists in the web app (roundtrip.test.ts).
 */

export interface TestId {
  id: string
  screen: string
  what: string
  repeated?: boolean
  native?: boolean
}

const t = (screen: string, list: [id: string, what: string, repeated?: boolean][]): TestId[] => list.map(([id, what, repeated]) => ({ id, screen, what, ...(repeated ? { repeated } : {}) }))

/** Ids that only the native apps have. */
const n = (screen: string, list: [id: string, what: string, repeated?: boolean][]): TestId[] => t(screen, list).map((x) => ({ ...x, native: true }))

export const TEST_IDS: TestId[] = [
  ...t('shell', [
    ['tab.today', 'tab bar: today'],
    ['tab.plan', 'tab bar: plan'],
    ['tab.nutrition', 'tab bar: nutrition'],
    ['tab.progress', 'tab bar: progress'],
    ['tab.more', 'tab bar: more'],
    ['sheet', 'any bottom sheet without its own id (its root)'],
    ['sheet.close', 'close button of a bottom sheet'],
    ['language', 'language switch (segmented); options language.de, language.en, language.vi'],
    ['language.<lang>', 'one language option: de, en, vi'],
  ]),
  ...t('auth', [
    ['auth.mode', 'sign in / register switch (segmented)'],
    ['auth.mode.<mode>', 'option: login, register'],
    ['auth.email', 'e-mail field'],
    ['auth.password', 'password field'],
    ['auth.consent', 'consent checkbox (register)'],
    ['auth.submit', 'sign in / create account'],
    ['auth.resend', 'send the confirmation mail again'],
    ['auth.forgot', 'forgot password'],
    ['auth.forgot.sheet', 'forgot-password sheet'],
    ['auth.forgot.email', 'e-mail field in the forgot-password sheet'],
    ['auth.forgot.submit', 'send the reset link'],
    ['auth.forgot.done', 'close after the link was sent'],
    ['auth.check.back', '"check your inbox" screen: back to sign in'],
    ['auth.verify.continue', 'confirmation link page: to the app'],
    ['auth.verify.account', 'confirmation link failed: to the account page'],
    ['auth.reset.password', 'new password'],
    ['auth.reset.repeat', 'new password, again'],
    ['auth.reset.submit', 'save the new password'],
  ]),
  ...t('onboarding', [
    ['onboarding.step.<step>', 'root of the current step: start, ziel, level, ort, tage, dauer, koerper, alltag, fertig'],
    ['onboarding.back', 'previous step'],
    ['onboarding.next', 'next step ("create plan" on the first step)'],
    ['onboarding.finish', 'last step: start with the plan'],
    ['onboarding.name', 'name field'],
    ['onboarding.goal.<goal>', 'goal: muskelaufbau, fettabbau, rekomposition, kraft'],
    ['onboarding.level.<level>', 'level: anfaenger, fortgeschritten, profi'],
    ['onboarding.place', 'gym / home (segmented); options onboarding.place.studio, .zuhause'],
    ['onboarding.days.<n>', 'training days per week: 2 to 6'],
    ['onboarding.weekday.<i>', 'weekday chip, 0 = Monday ... 6 = Sunday'],
    ['onboarding.duration.<minutes>', 'session length: 30, 45, 60, 75, 90'],
    ['onboarding.sex', 'sex (segmented); options onboarding.sex.m, .w'],
    ['onboarding.age', 'age stepper field; buttons onboarding.age.decrease / .increase'],
    ['onboarding.height', 'height stepper (same pattern)'],
    ['onboarding.weight', 'weight stepper (same pattern)'],
    ['onboarding.activity.<level>', 'everyday activity'],
  ]),
  ...t('today', [
    ['today.start', 'start today\'s workout (opens the check-in)'],
    ['today.ball', 'crystal ball with the 3D clip of the next exercise, looping; a toggle button (aria-pressed while paused): a tap pauses or plays the clip and starts nothing, also in vacation/sick mode and with a running session; reduced motion starts paused'],
    ['today.plan.toggle', 'open / close the plan box (aria-expanded); the state is remembered on the device'],
    ['today.kcal.toggle', 'open / close the calorie box (aria-expanded); the state is remembered on the device'],
    ['checkin', 'check-in sheet'],
    ['checkin.start', 'save the check-in and start'],
    ['checkin.skip', 'start without check-in'],
  ]),
  ...t('plan', [
    ['plan.day.icons', 'the row of exercise icon boxes of a closed day card (one box per slot, each named by the exercise); repeated', true],
    ['plan.rirInfo.toggle', 'open / close the RIR explanation in the weeks card of the plan (aria-expanded); remembered on the device'],
    ['plan.day.toggle', 'open / close a day card of the plan (aria-expanded); one per day, remembered on the device', true],
  ]),
  ...t('workout', [
    ['workout.finish', 'finish (opens the finish sheet)'],
    ['workout.discard', 'discard the workout'],
    ['workout.exercise', 'one exercise card', true],
    ['workout.exercise.info', 'exercise name: opens the exercise sheet', true],
    ['workout.exercise.sheet', 'exercise sheet (cues, animation)'],
    ['workout.exercise.swap', 'swap the exercise', true],
    ['workout.swap.sheet', 'swap sheet'],
    ['workout.set', 'one set row (data-set-kind: aufwaermen, arbeit, test)', true],
    ['workout.set.remove', 'set number: remove the set', true],
    ['workout.set.weight', 'weight field of a set', true],
    ['workout.set.reps', 'reps field of a set', true],
    ['workout.set.rir', 'RIR select of a set', true],
    ['workout.set.done', 'mark the set done', true],
    ['workout.set.add', 'add a set to the exercise', true],
    ['workout.mainTimer', 'the running time of the workout (on the page, and in focus mode)'],
    ['workout.focus.start', 'start focus mode'],
    ['workout.focus.exit', 'leave focus mode'],
    ['workout.focus.prev', 'focus mode: back to the previous exercise (or superset pair)'],
    ['workout.focus.next', 'focus mode: on to the next exercise (or superset pair)'],
    ['workout.focus.counter', 'focus mode: "Exercise n of m"'],
    ['workout.announce', 'the polite live region of the workout (rest start and end)'],
    ['workout.focus', 'the focus mode dialog'],
    ['workout.focus.stage', 'focus mode: the current group (a superset pair or one exercise)'],
    ['workout.exercise.icon', 'the exercise icon in the header of an exercise card', true],
    ['workout.timer', 'rest timer bar'],
    ['workout.timer.minus15', 'rest timer: 15 s less'],
    ['workout.timer.plus15', 'rest timer: 15 s more'],
    ['workout.timer.skip', 'rest timer: skip'],
    ['workout.finish.sheet', 'finish sheet'],
    ['workout.finish.rating.<n>', 'rating 1 to 5'],
    ['workout.finish.notes', 'notes'],
    ['workout.finish.save', 'save the workout'],
  ]),
  ...t('nutrition', [
    ['nutrition.view', 'diary / planner (segmented); options nutrition.view.tagebuch, .planer'],
    ['nutrition.day.prev', 'previous day'],
    ['nutrition.day.next', 'next day'],
    ['nutrition.meal.<meal>.add', 'add to a meal: fruehstueck, mittag, abend, snack'],
    ['nutrition.meal.<meal>.toggle', 'open / close a meal tile (aria-expanded); an open meal shows its entries; remembered on the device'],
    ['nutrition.entry', 'one diary entry', true],
    ['nutrition.entry.sheet', 'entry sheet'],
    ['nutrition.entry.grams', 'grams of the entry'],
    ['nutrition.entry.save', 'save the entry'],
    ['nutrition.entry.delete', 'delete the entry'],
    ['nutrition.entry.again', 'eat again today'],
    ['nutrition.add', 'add sheet'],
    ['nutrition.add.mode', 'search / text / scan (segmented); options nutrition.add.mode.suche, .text, .scan'],
    ['nutrition.add.search', 'search field'],
    ['nutrition.add.online', 'search Open Food Facts'],
    ['nutrition.add.result', 'one search result or recent food', true],
    ['nutrition.add.grams', 'grams of the picked food'],
    ['nutrition.add.confirm', 'log the picked food'],
    ['nutrition.add.cancel', 'back to the list'],
    ['nutrition.add.text', 'free-text field'],
    ['nutrition.add.text.confirm', 'log the recognised foods'],
    ['nutrition.add.scan.start', 'start the camera scanner'],
    ['nutrition.add.scan.stop', 'stop the scanner'],
    ['nutrition.add.barcode', 'barcode digits field'],
    ['nutrition.add.barcode.submit', 'look the barcode up'],
  ]),
  ...n('today', [
    ['home.name', 'greeting with the name (native apps)'],
    ['today.branch', 'today card: the plan branch text (native apps)'],
    ['today.sessions', 'tile: finished sessions (native apps)'],
    ['today.weight', 'tile: current weight; a button that opens the weight sheet (native apps)'],
    ['today.sync', 'sync status line (native apps)'],
    ['today.notice', 'confirmation text, for example after saving the weight (native apps)'],
    ['today.error', 'error text of the today screen (native apps)'],
  ]),
  ...n('weight', [
    ['weight.title', 'weight sheet: title (native apps)'],
    ['weight.input', 'weight sheet: weight field in kg (native apps)'],
    ['weight.decrease', 'weight sheet: 0.1 kg less (native apps)'],
    ['weight.increase', 'weight sheet: 0.1 kg more (native apps)'],
    ['weight.error', 'weight sheet: error text (native apps)'],
    ['weight.save', 'weight sheet: save (native apps)'],
    ['weight.cancel', 'weight sheet: cancel (native apps)'],
    ['weight.keyboard.done', 'weight sheet: close the keyboard (iOS toolbar)'],
  ]),
  ...n('clip', [
    ['clip.player', 'exercise clip player (native apps)'],
    ['clip.poster', 'still frame until the first video frame (Android)'],
    ['clip.unavailable', 'shown when the clip cannot be played (native apps)'],
    ['clip.demo.open', 'open the clip demo, available without an account (native apps)'],
    ['clip.demo.close', 'close the clip demo (native apps)'],
    ['clip.file', 'clip demo: file name (native apps)'],
    ['clip.timing', 'clip demo: time to the first frame (native apps)'],
  ]),
  ...n('vault', [
    ['vault.locked', 'the vault is locked: message instead of the app (native apps)'],
  ]),
  ...t('more', [
    ['more.menu.<route>', 'menu entry: konto, erfolge, freunde, mobility, cardio, einstellungen, modus, wissen'],
  ]),
  ...t('settings', [
    ['settings.goal', 'goal select'],
    ['settings.level', 'level select'],
    ['settings.weekday.<i>', 'training weekday chip, 0 = Monday'],
    ['settings.duration', 'session length stepper (.decrease / .increase)'],
    ['settings.place', 'gym / home (segmented)'],
    ['settings.age', 'age stepper'],
    ['settings.height', 'height stepper'],
    ['settings.activity', 'activity select'],
    ['settings.kcal', 'own kcal target'],
    ['settings.warmups', 'warm-up sets switch'],
    ['settings.sound', 'rest timer sound switch'],
    ['settings.vibrate', 'rest timer vibration switch'],
    ['settings.theme', 'appearance (segmented); options settings.theme.auto, .light, .dark'],
    ['settings.backup', 'download backup'],
    ['settings.restore', 'restore backup'],
    ['settings.stash.restore', 'restore previous device data', true],
    ['settings.stash.discard', 'discard previous device data', true],
    ['settings.wipe', 'delete all data'],
  ]),
  ...t('account', [
    ['account.sync', 'sync now'],
    ['account.password', 'change password'],
    ['account.export', 'export account data'],
    ['account.logout', 'sign out (opens the choice)'],
    ['account.logout.clear', 'sign out and remove the data from the device'],
    ['account.logout.keep', 'sign out, keep the data'],
    ['account.delete', 'delete the account'],
  ]),
  ...n('auth', [
    ['auth.error', 'error text under the form (native apps)'],
  ]),
  ...n('settings', [
    ['settings.stash.discard.confirm', 'confirm discarding previous device data (native apps)'],
    ['settings.stash.discard.cancel', 'keep the previous device data (native apps, Android dialog)'],
  ]),
  ...n('account', [
    ['account.logout.cancel', 'close the sign-out choice (native apps, Android dialog)'],
    ['account.logout.confirm', 'confirm removing the data from the device (native apps, Android dialog)'],
    ['account.logout.confirm.cancel', 'cancel removing the data (native apps, Android dialog)'],
  ]),
]

/** testids.json */
export function testIdsFile() {
  return {
    note: 'One vocabulary for Playwright (data-testid), the native apps (accessibility identifiers) and Maestro. <x> marks a variable part; repeated ids appear once per row, select them by index in document order. Segmented controls: <id>.<option value>; steppers: <id> is the field, <id>.decrease / <id>.increase the buttons.',
    ids: TEST_IDS,
  }
}
