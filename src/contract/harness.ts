import { vi } from 'vitest'

/*
 * Determinism for the contract export: the native apps compare against these files byte for byte,
 * so every value must come out the same on every run. The time zone is Europe/Berlin (set by the
 * test files before anything else runs), the clock is pinned per case, and uid() returns a counted
 * sequence that restarts with every case.
 */

/** Semantic version of the contract. Major: a breaking change of the wire format or a rule. */
export const CONTRACT_VERSION = '1.1.0'
export const TIME_ZONE = 'Europe/Berlin'
/** The default clock: Monday 2026-11-02, 12:00 in Berlin. */
export const CLOCK = '2026-11-02T11:00:00.000Z'

/*
 * Kept on globalThis: the sequences reset the module registry (a fresh store per run), and every
 * copy of this module must count with the same counter the stubbed crypto.randomUUID uses.
 */
const shared = ((globalThis as { __zyklusContract?: { counter: number; aside: number; asideOn: boolean; installed: boolean } }).__zyklusContract ??= { counter: 0, aside: 0, asideOn: false, installed: false })

/**
 * uid() as the contract sees it: 00000000-0000-4000-8000-000000000001, ...002, ... While values
 * are prepared outside the sequence under test (asideUids), they come from 00000000-0000-4000-9000-…
 * instead, so preparing an argument never shifts the ids the store itself creates.
 */
export const nextUid = () =>
  shared.asideOn ? `00000000-0000-4000-9000-${(++shared.aside).toString(16).padStart(12, '0')}` : `00000000-0000-4000-8000-${(++shared.counter).toString(16).padStart(12, '0')}`

/** Run `fn` with uids from the side sequence (see nextUid). */
export function asideUids<T>(fn: () => T): T {
  const before = shared.asideOn
  shared.asideOn = true
  try {
    return fn()
  } finally {
    shared.asideOn = before
  }
}

/** Fake Date and a counted crypto.randomUUID for the rest of this test file. */
export function installDeterminism() {
  if (process.env.TZ !== TIME_ZONE) throw new Error(`the contract is computed in ${TIME_ZONE}, set TZ before anything runs`)
  if (shared.installed) return
  shared.installed = true
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(CLOCK) })
  const real = globalThis.crypto
  vi.stubGlobal('crypto', { randomUUID: nextUid, getRandomValues: real.getRandomValues.bind(real), subtle: real.subtle })
}

/** Set the clock without restarting the uid sequence (steps of one sequence). */
export function setClock(now: string) {
  vi.setSystemTime(new Date(now))
}

/** Restart the uid sequence. */
export function resetUids() {
  shared.counter = 0
  shared.aside = 0
  shared.asideOn = false
}

/** Run `fn` at `now` (default CLOCK) with the uid sequence started afresh. */
export function pinned<T>(fn: () => T, now: string = CLOCK): T {
  vi.setSystemTime(new Date(now))
  resetUids()
  return fn()
}

/** What survives the wire: JSON drops undefined members and functions. */
export const wire = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T))

/** Stable pretty JSON for every file of the contract. */
export const jsonFile = (v: unknown) => JSON.stringify(v, null, 2) + '\n'
