import { MESSAGES } from '../i18n/messages'
import { LANGS, LOCALE } from '../i18n/lang'
import { program } from '../i18n/ns/program'

function flatten(node: unknown, prefix = ''): [string, string][] {
  if (typeof node === 'string') return [[prefix, node]]
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => flatten(v, prefix ? `${prefix}.${k}` : k))
}

/** Keys built at runtime in the web app (`{*}` is the variable part), so the native apps know which families must stay complete. */
const DYNAMIC_KEYS = [
  'account.apiError.{code}',
  'account.page.status.{idle|pending|syncing|ok|offline|error}',
  'labels.equipment.{equipment}',
  'labels.muscle.{muscle}',
  'labels.slot.{slot}',
  'more.knowledge.{topic}',
  'more.knowledge.{topic}T',
  'motivation.a.{achievement}.name',
  'motivation.a.{achievement}.desc',
  'nutrition.adjust.{need_data|on_track|increase|decrease}',
  'nutrition.meal.{fruehstueck|mittag|abend|snack}',
  'nutrition.micro.name.{microId}',
  'nutrition.supplements.preset.{preset}',
  'onboarding.activity.{level}.t / .d',
  'onboarding.goal.{goal}.t / .d',
  'onboarding.level.{level}.t / .d',
  'planner.{key}',
  'planner.cat.{shopCategory}',
  'planner.cuisine.{cuisine}',
  'planner.dietOpt.{diet}',
  'program.day.{dayKey}.name / .focus',
  'program.note.{noteKey}',
  'program.split.{splitKey}',
  'progress.body.level.{level}',
  'progress.body.state.{state}',
  'progress.site.{measureSite}',
  'social.ch.status.{running|done|failed|over|out}',
  'social.err.{code}',
]

const SEMANTICS = `# i18n semantics

Files: \`de.json\`, \`en.json\`, \`vi.json\` hold every UI text as flat keys (\`namespace.path.leaf\`).
German is the source; en and vi have exactly the same keys (a missing key is a compile error in the
web app). \`legacy.json\` maps German names in older data to keys (see below).

## Lookup and fallback

\`translate(lang, key, vars)\`: the text of \`lang\`, else the German text, else the key itself.
\`tk(key, vars, fallback)\` (keys built at runtime): when neither language has the key, return
\`fallback\` instead of the key. Content data (exercises, foods, routines) carries its own
\`{ de, en, vi }\` objects: use \`text[lang]\`, else \`text.de\`.

## Interpolation

\`{name}\` is replaced by the variable \`name\`. A placeholder without a variable stays as it is
(\`{name}\` remains in the text). Numbers are inserted with \`String(n)\`, not locale-formatted;
format them first where the UI shows formatted numbers.

## Plural

\`[[n|one|other]]\` picks \`one\` when \`Number(vars.n) === 1\`, otherwise \`other\` (0 and 2 both take
\`other\`). Only German and English use it; Vietnamese has no plural forms. Plural markers are
resolved before placeholders, so \`[[n|{n} Satz|{n} Sätze]]\` works.

## Dynamic keys

The web app builds these keys at runtime; every value of the variable part must exist:

${DYNAMIC_KEYS.map((k) => `- \`${k}\``).join('\n')}

## Legacy display (src/i18n/display.ts)

Older data, and data synced from devices on an older version, has German text only:

- a plan day without \`key\`: look its German \`name\` up in \`legacy.json\` \`dayByGermanName\`; with a
  key, show \`program.day.<key>.name\` / \`.focus\`, otherwise the stored text as it is
- a cycle without \`splitKey\`: \`splitByGermanName\` -> \`program.split.<key>\`
- a session exercise note without \`noteKey\`: \`noteByGermanText\` -> \`program.note.<key>\` (only notes
  without placeholders can be recognised; others are shown as stored)
- a finished session: \`dayKey\` / \`dayName\` like a plan day

Stored text is never rewritten: the lookup happens at display time only.

## Language choice and switching

- Default: the language stored on the device (web: localStorage \`zyklus-lang\`), else the system
  language: \`vi*\` -> vi, \`de*\` -> de, anything else -> en.
- Switching in the app (LanguagePicker) does three things: store the language on the device, write
  \`settings.language\` in the synced data (a normal tracked change, so other devices follow), and
  \`POST /api/account/locale { locale }\` (language of e-mails; best effort).
- When synced \`settings.language\` arrives from another device and differs from the current
  language, the app switches to it (and stores it on the device).
- Number and date formatting follow the locale: ${LANGS.map((l) => `${l} = ${LOCALE[l]}`).join(', ')}.
`

/** i18n/{de,en,vi}.json, i18n/legacy.json, i18n/SEMANTICS.md */
export function i18nFiles(): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const lang of LANGS) {
    const flat: Record<string, string> = {}
    for (const [name, ns] of Object.entries(MESSAGES)) for (const [k, v] of flatten(ns[lang], name)) flat[k] = v
    out[`i18n/${lang}.json`] = flat
  }
  out['i18n/legacy.json'] = {
    dayByGermanName: Object.fromEntries(Object.entries(program.de.day).map(([k, v]) => [v.name, k])),
    splitByGermanName: Object.fromEntries(Object.entries(program.de.split).map(([k, v]) => [v, k])),
    noteByGermanText: Object.fromEntries(Object.entries(program.de.note).filter(([, v]) => !v.includes('{')).map(([k, v]) => [v, k])),
  }
  out['i18n/SEMANTICS.md'] = SEMANTICS
  return out
}
