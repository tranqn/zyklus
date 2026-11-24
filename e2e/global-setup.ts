import { rmSync } from 'node:fs'
import { RAW_DIR } from './ux.ts'

/** A new run starts with no raw UX findings; the teardown folds what the run measured into findings.json. */
export default function globalSetup() {
  rmSync(RAW_DIR, { recursive: true, force: true })
}
