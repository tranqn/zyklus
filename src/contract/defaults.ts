import { canon } from '../sync/merge'
import { DATA_KEYS, emptyState } from '../store'

/**
 * content/defaults.json: the state a fresh account starts with (TS emptyState()), limited to the
 * data keys and encoded the way the wire carries it (undefined keys dropped). Native apps load it
 * instead of porting the defaults, so web and apps cannot drift apart.
 */
export function defaultsFile() {
  const all = emptyState() as unknown as Record<string, unknown>
  const state: Record<string, unknown> = {}
  for (const k of DATA_KEYS) state[k] = all[k]
  const wire = JSON.parse(JSON.stringify(state)) as Record<string, unknown>
  return {
    note: 'State of a fresh account (TS emptyState()), data keys only, undefined keys dropped as on the wire. canon is canon(state).',
    dataKeys: [...DATA_KEYS],
    state: wire,
    canon: canon(wire),
  }
}
