/**
 * The pure parts of the web-client CLI (scripts/web-client.ts): arguments, documents, the shim, and the
 * oracle commands `expect pull` and `expect <action>`. The network commands are exercised by the
 * native integration tests against a running server (specs/001-walking-skeleton, T041).
 */
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  process.env.TZ = 'Europe/Berlin'
})

import { canon, merge, type SyncDoc } from '../src/sync/merge'
import { assertFresh, docOf, expectAction, expectPull, installShim, loadClient, main, MemoryStorage, parseArgs, parseValue, run, seedSteps, syncOk } from './web-client'

beforeEach(() => {
  // every call needs its own store and engine: both keep module state
  vi.resetModules()
})

const T = Date.parse('2026-11-02T11:00:00.000Z')
const doc = (state: Record<string, unknown>, stamps = {}, tombstones = {}): SyncDoc => ({ v: 2, state, stamps, tombstones })
const profile = { name: 'Testi', weightKg: 80 }

describe('web-client arguments', () => {
  it('splits command, positional arguments and flags', () => {
    expect(parseArgs(['expect', 'logWeight', '80.4', '--base', 'f.json', '--now', '123', '--local', '--dir=x'])).toEqual({
      command: 'expect',
      positional: ['logWeight', '80.4'],
      flags: { base: 'f.json', now: '123', local: true, dir: 'x' },
    })
  })

  it('a switch never takes the next token: --local and --remote are only on or off', () => {
    expect(parseArgs(['apply', 'logWeight', '--local', '80.4', '2026-11-02'])).toEqual({ command: 'apply', positional: ['logWeight', '80.4', '2026-11-02'], flags: { local: true } })
    expect(parseArgs(['dump-canon', '--remote', 'x'])).toEqual({ command: 'dump-canon', positional: ['x'], flags: { remote: true } })
  })

  it('reads action arguments as JSON, else as plain strings', () => {
    expect(['80.4', '"x"', '{"a":[1,null]}', 'null', '2026-11-02', 'abc'].map(parseValue)).toEqual([80.4, 'x', { a: [1, null] }, null, '2026-11-02', 'abc'])
  })

  it('takes a document or the body of GET /state, and refuses anything else', () => {
    const d = doc({ kcalAdjustment: 1 })
    expect(docOf(d)).toEqual(d)
    expect(docOf({ rev: 3, data: d })).toEqual(d)
    expect(docOf({ v: 1, state: {} })).toEqual({ v: 1, state: {}, stamps: {}, tombstones: {} })
    expect(() => docOf({ rev: 0, data: null })).toThrow(/not a sync document/)
    expect(() => docOf({ v: 3, state: {}, stamps: {}, tombstones: {} })).toThrow()
    expect(() => docOf({ v: 2, state: {}, stamps: { a: 'x' }, tombstones: {} })).toThrow()
  })
})

describe('web-client shim', () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'web-client-'))
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('keeps localStorage in a file and reads it back', () => {
    const a = new MemoryStorage(join(dir, 'ls.json'))
    a.setItem('k', 'v')
    a.setItem('gone', '1')
    a.removeItem('gone')
    const b = new MemoryStorage(join(dir, 'ls.json'))
    expect(b.getItem('k')).toBe('v')
    expect(b.getItem('gone')).toBeNull()
    expect(b.length).toBe(1)
  })

  it('fixes the clock and puts every global back', () => {
    const before = { Date: globalThis.Date, fetch: globalThis.fetch }
    const shim = installShim({ now: T })
    expect(Date.now()).toBe(T)
    expect(new Date().toISOString()).toBe('2026-11-02T11:00:00.000Z')
    expect(new Date(5).getTime()).toBe(5)
    expect(location.origin).toBe('http://localhost:4173')
    shim.setNow(T + 1000)
    expect(Date.now()).toBe(T + 1000)
    shim.restore()
    expect(globalThis.Date).toBe(before.Date)
    expect(globalThis.fetch).toBe(before.fetch)
  })

  it('sends relative /api calls to the server with Origin and the cookie, and keeps Set-Cookie', async () => {
    const calls: { url: string; headers: Headers }[] = []
    const real = globalThis.fetch
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, headers: new Headers(init.headers) })
      return new Response('{}', { headers: calls.length === 1 ? { 'set-cookie': 'zyk_session=abc; Max-Age=100; Path=/api; HttpOnly' } : {} })
    }) as typeof fetch
    const shim = installShim({ dir, server: 'http://127.0.0.1:9999/' })
    try {
      await fetch('/api/auth/me')
      await fetch('/api/state')
      expect(calls[0].url).toBe('http://127.0.0.1:9999/api/auth/me')
      expect(calls[0].headers.get('origin')).toBe('http://localhost:4173')
      expect(calls[0].headers.get('cookie')).toBeNull()
      expect(calls[1].headers.get('cookie')).toBe('zyk_session=abc')
      expect(JSON.parse(readFileSync(join(dir, 'cookies.json'), 'utf8'))).toEqual({ zyk_session: 'abc' })
    } finally {
      shim.restore()
      globalThis.fetch = real
    }
  })
})

describe('web-client state directory', () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'web-client-'))
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))
  const mode = (p: string) => statSync(p).mode & 0o777

  it('keeps the session cookie and the data readable by the owner only', async () => {
    const real = globalThis.fetch
    globalThis.fetch = (async () => new Response('{}', { headers: { 'set-cookie': 'zyk_session=abc; Path=/api' } })) as typeof fetch
    const state = join(dir, 'state')
    const shim = installShim({ dir: state, server: 'http://127.0.0.1:9999' })
    try {
      await fetch('/api/auth/me')
      localStorage.setItem('k', 'v')
      expect(mode(state)).toBe(0o700)
      expect(mode(join(state, 'cookies.json'))).toBe(0o600)
      expect(mode(join(state, 'localstorage.json'))).toBe(0o600)
    } finally {
      shim.restore()
      globalThis.fetch = real
    }
  })

  it('belongs to one server: another --server is refused, so its cookie never goes elsewhere', async () => {
    const calls: Headers[] = []
    const real = globalThis.fetch
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      calls.push(new Headers(init.headers))
      return new Response('{}', { headers: { 'set-cookie': 'zyk_session=abc; Path=/api' } })
    }) as typeof fetch
    try {
      const a = installShim({ dir, server: 'http://127.0.0.1:9999/' })
      await fetch('/api/auth/me')
      a.restore()
      expect(() => installShim({ dir, server: 'https://other.example.test' })).toThrow(/belongs to http:\/\/127\.0\.0\.1:9999/)
      expect(calls).toHaveLength(1)
      // the same server again is fine
      installShim({ dir, server: 'http://127.0.0.1:9999' }).restore()
    } finally {
      globalThis.fetch = real
    }
  })

  it('refuses a session or data without server.json: nobody knows which server the cookie came from', () => {
    for (const file of ['cookies.json', 'localstorage.json']) {
      const old = join(dir, file.replace('.json', ''))
      mkdirSync(old, { mode: 0o700 })
      writeFileSync(join(old, file), file === 'cookies.json' ? '{"zyk_session":"abc"}' : '{}')
      expect(() => installShim({ dir: old, server: 'http://127.0.0.1:9999' }), file).toThrow(new RegExp(`holds ${file} but no server.json`))
      expect(statSync(join(old, file)).isFile()).toBe(true)
      // an explicit --bind-existing binds it to this server, from then on like any other
      installShim({ dir: old, server: 'http://127.0.0.1:9999', bindExisting: true }).restore()
      expect(JSON.parse(readFileSync(join(old, 'server.json'), 'utf8'))).toEqual({ server: 'http://127.0.0.1:9999' })
      installShim({ dir: old, server: 'http://127.0.0.1:9999' }).restore()
    }
    expect(parseArgs(['seed', '--bind-existing', 'x']).flags).toEqual({ 'bind-existing': true })
  })

  it('refuses an existing directory that group or others can write to, instead of changing its mode', () => {
    for (const m of [0o770, 0o707, 0o777]) {
      const open = join(dir, `open-${m.toString(8)}`)
      mkdirSync(open)
      chmodSync(open, m)
      expect(() => installShim({ dir: open, server: 'http://127.0.0.1:9999' })).toThrow(/writable by group or others/)
      expect(mode(open)).toBe(m)
    }
    // readable but not writable for others is accepted (its files are 0600 anyway)
    const readable = join(dir, 'readable')
    mkdirSync(readable)
    chmodSync(readable, 0o755)
    expect(() => installShim({ dir: readable, server: 'http://127.0.0.1:9999' }).restore()).not.toThrow()
  })
})

describe('web-client results', () => {
  it('a command that promises a sync succeeds only when the bound account synced', () => {
    expect(syncOk({ status: 'ok', bound: true })).toBe(true)
    expect(syncOk({ status: 'offline', bound: true })).toBe(false)
    expect(syncOk({ status: 'idle', bound: false })).toBe(false)
    expect(syncOk({ status: 'ok', bound: false })).toBe(false)
    expect(syncOk({ status: 'error', bound: true })).toBe(false)
  })

  it('seed refuses an account that already holds data', async () => {
    const shim = installShim({ now: T })
    try {
      const c = await loadClient()
      const fresh = () => assertFresh(c.useStore.getState() as never, c.emptyState() as never, c.DATA_KEYS)
      expect(fresh).not.toThrow()
      c.useStore.getState().addFood({ date: '2026-11-02', meal: 'mittag', name: 'Reis', grams: 100, per100: { kcal: 1, protein: 1, carbs: 1, fat: 1 } })
      expect(fresh).toThrow(/already holds data \(foods\)/)
      c.useStore.getState().reset()
      c.useStore.setState({ profile: profile as never })
      expect(fresh).toThrow(/already holds data \(profile\)/)
      // scalars count too: the seed would overwrite them without a trace
      c.useStore.getState().reset()
      expect(fresh).not.toThrow()
      c.useStore.getState().updateSettings({ language: 'en' })
      expect(fresh).toThrow(/already holds data \(settings\)/)
      c.useStore.getState().reset()
      c.useStore.getState().setKcalAdjustment(-100)
      expect(fresh).toThrow(/already holds data \(kcalAdjustment\)/)
    } finally {
      shim.restore()
    }
  })

  it('main returns only after stdout took the whole line, so process.exit cannot cut it off', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'web-client-'))
    let release: (() => void) | undefined
    const written: string[] = []
    const spy = vi.spyOn(process.stdout, 'write').mockImplementation(((chunk: string, cb?: () => void) => {
      written.push(chunk)
      release = cb
      return false
    }) as never)
    try {
      let done = false
      const p = main(['apply', 'setKcalAdjustment', '100', '--local', '--dir', dir]).then((code) => ((done = true), code))
      await vi.waitFor(() => expect(written).toHaveLength(1))
      await new Promise((r) => setTimeout(r, 20))
      expect(done).toBe(false)
      release!()
      expect(await p).toBe(0)
      expect(JSON.parse(written[0]).ok).toBe(true)
    } finally {
      spy.mockRestore()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('web-client oracle: expect', () => {
  it('expect pull is the first pull of a fresh device: merge(fresh, base, preferRemote)', async () => {
    const base: SyncDoc = { v: 1, state: { profile, kcalAdjustment: -100, settings: { warmupSets: false } }, stamps: { 's:profile': T - 5 }, tombstones: {} }
    const got = await expectPull(base)
    expect(got.doc.v).toBe(2)
    expect(got.doc.state).toMatchObject({ profile, kcalAdjustment: -100, settings: { warmupSets: false }, sessions: [], foods: [] })
    expect(got.canon).toBe(canon(got.doc))
    const shim = installShim({})
    try {
      const c = await loadClient()
      const fresh = { v: 2 as const, state: Object.fromEntries(c.DATA_KEYS.map((k) => [k, c.emptyState()[k]])), stamps: {}, tombstones: {} }
      expect(got.doc).toEqual(JSON.parse(JSON.stringify(merge(fresh, base, { preferRemote: true }))))
    } finally {
      shim.restore()
    }
  })

  it('logWeight on the latest day stamps the entry and profile at now, and updates profile.weightKg', async () => {
    const base = doc({ profile, weights: [{ date: '2026-10-30', kg: 81 }] }, { 's:profile': 5, 'i:weights:2026-10-30': 5 })
    const got = await expectAction('logWeight', [80.4, '2026-11-02'], base, T)
    expect(got.doc.state.weights).toEqual([{ date: '2026-10-30', kg: 81 }, { date: '2026-11-02', kg: 80.4 }])
    expect(got.doc.state.profile).toMatchObject({ name: 'Testi', weightKg: 80.4 })
    expect(got.doc.stamps).toMatchObject({ 's:profile': T, 'i:weights:2026-11-02': T, 'i:weights:2026-10-30': 5 })
    expect(got.doc.tombstones).toEqual({})
  })

  it('logWeight without a date is the local day at --now (Europe/Berlin)', async () => {
    const got = await expectAction('logWeight', [79.9], doc({ profile }), Date.parse('2026-11-02T23:30:00.000Z'))
    expect(got.doc.state.weights).toEqual([{ date: '2026-11-03', kg: 79.9 }])
  })

  it('removeWeight writes a tombstone above the stamp, with a clock that lags (hybrid logical clock)', async () => {
    const base = doc({ profile, weights: [{ date: '2026-11-02', kg: 80 }] }, { 'i:weights:2026-11-02': T + 3_600_000 })
    const got = await expectAction('removeWeight', ['2026-11-02'], base, T)
    expect(got.doc.state.weights).toEqual([])
    expect(got.doc.tombstones).toEqual({ 'weights:2026-11-02': T + 3_600_001 })
    expect(got.doc.state.profile).toEqual(profile)
  })

  it('is deterministic and does not touch the document it was given', async () => {
    const base = doc({ profile }, { 's:profile': 5 })
    const copy = JSON.stringify(base)
    const a = await expectAction('logWeight', [80.4, '2026-11-02'], base, T)
    vi.resetModules()
    const b = await expectAction('logWeight', [80.4, '2026-11-02'], base, T)
    expect(a.canon).toBe(b.canon)
    expect(JSON.stringify(base)).toBe(copy)
  })

  it('refuses an unknown action', async () => {
    await expect(expectAction('noSuchAction', [], doc({}), T)).rejects.toThrow(/no store action/)
    await expect(run(['expect', 'logWeight', '80'])).rejects.toThrow(/--base/)
  })
})

describe('web-client seed', () => {
  it('runs through real store actions and fills every data key (active is cleared again)', async () => {
    const shim = installShim({ now: T })
    try {
      const c = await loadClient()
      const stop = c.startSync()
      for (const [action, args] of seedSteps()) (c.useStore.getState() as unknown as Record<string, (...a: unknown[]) => void>)[action](...args(c.useStore.getState() as never))
      stop()
      const s = c.useStore.getState() as unknown as Record<string, unknown> & { syncMeta: { stamps: Record<string, number>; tombstones: Record<string, number> } }
      const empty = c.DATA_KEYS.filter((k) => k !== 'active' && (s[k] === undefined || (Array.isArray(s[k]) && (s[k] as unknown[]).length === 0) || (typeof s[k] === 'object' && s[k] !== null && Object.keys(s[k] as object).length === 0))).filter((k) => k !== 'frozenDays')
      expect(empty).toEqual([])
      expect(s.active).toBeUndefined()
      expect(s.syncMeta.stamps['s:active']).toBeGreaterThan(0)
      expect(Object.keys(s.syncMeta.tombstones).length).toBeGreaterThan(0)
      expect(JSON.stringify(s.foods)).toContain('futureField')
      expect(JSON.stringify(s.settings)).toContain('futureSetting')
    } finally {
      shim.restore()
    }
  })
})
