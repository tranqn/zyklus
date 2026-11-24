import { bodymapFile } from './bodymap'
import { contentFiles } from './content'
import { goldenFiles } from './golden'
import { i18nFiles } from './i18n'
import { CONTRACT_VERSION, jsonFile } from './harness'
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
  add('SOURCE', opts.source + '\n')
  for (const [path, v] of Object.entries(await wireFiles(DATA_KEYS))) add(path, v)
  for (const [path, v] of Object.entries(contentFiles())) add(path, v)
  for (const [path, v] of Object.entries(i18nFiles())) add(path, v)
  add('bodymap.json', bodymapFile())
  for (const [path, v] of Object.entries(goldenFiles())) add(path, v)
  for (const [path, v] of Object.entries(await sequenceFiles())) add(path, v)
  for (const [path, v] of Object.entries(await socialFiles())) add(path, v)
  add('testids.json', testIdsFile())
  return files
}
