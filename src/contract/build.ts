import { bodymapFile } from './bodymap'
import { contentFiles } from './content'
import { defaultsFile } from './defaults'
import { goldenFiles } from './golden'
import { i18nFiles } from './i18n'
import { clipFiles } from './anim3d'
import { CLOCK, CONTRACT_VERSION, jsonFile, TIME_ZONE } from './harness'
import { sequenceFiles } from './sequences'
import { socialFiles } from './social'
import { wireFiles } from './wire'
import { testIdsFile } from './testids'
import { DATA_KEYS } from '../store'

/** One file of the contract: path relative to the contract root, and its text. */
export type Files = Map<string, string>

export interface BuildOptions {
  /** git commit the contract was exported from */
  source: string
}

/**
 * The whole contract in memory. The export test writes it to disk; the round-trip test reads it
 * back and checks the golden and fixture files against the TypeScript code again.
 */
export async function buildContract(opts: BuildOptions): Promise<Files> {
  const files: Files = new Map()
  const add = (path: string, content: unknown) => files.set(path, typeof content === 'string' ? content : jsonFile(content))
  add('VERSION', CONTRACT_VERSION + '\n')
  add('README.md', overview())
  add('SOURCE', opts.source + '\n')
  for (const [path, v] of Object.entries(await wireFiles(DATA_KEYS))) add(path, v)
  for (const [path, v] of Object.entries(contentFiles())) add(path, v)
  add('content/defaults.json', defaultsFile())
  for (const [path, v] of Object.entries(i18nFiles())) add(path, v)
  add('bodymap.json', bodymapFile())
  for (const [path, v] of Object.entries(goldenFiles())) add(path, v)
  for (const [path, v] of Object.entries(await sequenceFiles())) add(path, v)
  for (const [path, v] of Object.entries(await socialFiles())) add(path, v)
  add('testids.json', testIdsFile())
  return files
}

/**
 * The binary part of the contract: contract path -> source file. The 3D clips (anim3d/) are far
 * too large and not text, so the export copies these files instead of carrying them in `Files`.
 */
export function buildContractBinaries(): Map<string, string> {
  return clipFiles()
}

function overview(): string {
  return `# Zyklus contract ${CONTRACT_VERSION}

Shared contract between the web app and the native iOS/Android apps, exported from the web code
with \`pnpm contract\` (commit in \`SOURCE\`). Version: semver in \`VERSION\`; a major version
changes the wire format or a rule.

| Path | Contents |
|---|---|
| \`wire/\` | the sync document, local backup and account export: rules (README.md) and real examples |
| \`content/\` | built-in exercises, foods, dishes, programs, mobility, cardio, animation mapping (Lottie + 3D clip versions), legal texts, fresh-account defaults (defaults.json) |
| \`i18n/\` | every UI text in de/en/vi (flat keys), legacy name mapping, SEMANTICS.md |
| \`bodymap.json\` | body map geometry with one region per muscle and view |
| \`golden/\` | input and output of the real functions (planner, progression, nutrition, meals, flames, sync, days) |
| \`fixtures/sequences/\` | store actions and the wire document after each step (weight, meso-completed with observed values, ...) |
| \`fixtures/read/\` | read cases: a sparse version 1 sync document and the first version 2 document after the TS merge |
| \`fixtures/social/\` | expected friend and challenge views of the server |
| \`anim3d/\` | the 3D clip files, binary: for every pattern in \`clips\` (content/animations.json) and both themes (light, dark) \`<pattern>-<theme>.mp4\` (H.264, Android), \`<pattern>-<theme>.hevc.mp4\` (HEVC, iOS) and \`<pattern>-<theme>.jpg\` (poster), copied byte for byte from public/anim3d |
| \`testids.json\` | accessibility ids shared by Playwright, the native apps and Maestro |

## Reproducing the golden files and fixtures

- Time zone ${TIME_ZONE}. Each golden case runs at its \`now\` (default ${CLOCK}); sequence steps
  and social requests carry their own clock.
- \`uid()\` counts: \`00000000-0000-4000-8000-000000000001\`, \`…002\`, …, restarting with every
  golden case and every sequence. Values prepared outside a sequence (recorded step arguments) use
  \`00000000-0000-4000-9000-…\` instead.
- Compare after JSON: members that are undefined do not exist. Numbers are IEEE doubles exactly as
  JavaScript computes them (no rounding unless the function rounds).
- Built-in content (content/) is implied: \`exerciseId\` and food ids refer to it.
`
}
