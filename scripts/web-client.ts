/*
 * The web client as a command line tool: the REAL store and the REAL sync engine of the app, with a
 * localStorage shim (a file) and fetch against a running server. It is the oracle for the native
 * apps (specs/001-walking-skeleton/research.md R20): what this client does is what the web does.
 *
 *   pnpm web-client <command> [args] [options]
 *
 * Commands (every command prints one JSON line on stdout; exit 0 only if `ok`, and for commands that sync
 * `ok` means the signed-in account's data reached the server):
 *   login <email> <password>        sign in through the engine (adopts the account, first pull)
 *   seed                            apply the built-in seed (all data keys) through real store actions and sync;
 *                                   only on a fresh account (no profile, plan or entries after a first sync)
 *   sync                            pull, merge, push if needed (the engine's syncNow)
 *   apply <action> [args...]        run one store action (args: JSON, else string) and sync; --local skips the sync
 *   expect <action> [args...]       PURE, no network, no files: apply the action in TS to the server document
 *                                   given with --base <file> at the time given with --now <ms> and print the
 *                                   canonical result (state, stamps, tombstones). `expect pull` prints the first
 *                                   pull of a fresh device instead: merge(fresh, base, { preferRemote: true }).
 *   dump-canon [--remote]           canonical string of the local document, or of the server document (raw GET)
 *   put-raw-v1 [--file <doc.json>]  raw HTTP PUT of a version 1 document (no client, no engine; with --email/--password it
 *                                   logs in raw, so no version 2 document is pushed first); default: a sparse one.
 *                                   The server refuses it (426) once it holds a version 2 document.
 *
 * Options: --dir <state dir> (default .web-client, holds localstorage.json, cookies.json and server.json; owner-only
 * access, bound to the first --server it was used with; a group- or world-writable one is refused, and so is one
 * that holds a session or data but no server.json unless --bind-existing binds it to --server), --server <url>
 * (default http://localhost:8787), --origin <url> (default http://localhost:4173, sent as Origin and used as
 * location.origin), --now <ms> (fixed clock), --email/--password (sign in first if there is no session).
 * The time zone is Europe/Berlin like the contract (the launcher sets it). `expect` and `apply` with ids
 * (uid) are not reproducible: use actions without generated ids for the oracle (logWeight, removeWeight, ...).
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildSession } from '../src/domain/progression'
import { EXERCISES } from '../src/domain/exercises'
import { canon, merge, type SyncDoc } from '../src/sync/merge'

export type Json = Record<string, unknown>

// ---------------------------------------------------------------------------------------------
// arguments

export interface Args {
  command: string
  positional: string[]
  flags: Record<string, string | true>
}

/** Flags that are only on or off: they never take the next token (`apply logWeight --local 80`). */
const SWITCHES = new Set(['local', 'remote', 'bind-existing'])

/** `<command> [positional...] [--flag value | --flag]`; a flag takes the next token unless that is another flag or the flag is a switch. */
export function parseArgs(argv: string[]): Args {
  const [command = '', ...rest] = argv
  const positional: string[] = []
  const flags: Args['flags'] = {}
  for (let i = 0; i < rest.length; i++) {
    const t = rest[i]
    if (!t.startsWith('--') || t === '--') {
      positional.push(t)
      continue
    }
    const eq = t.indexOf('=')
    if (eq > 0) flags[t.slice(2, eq)] = t.slice(eq + 1)
    else if (!SWITCHES.has(t.slice(2)) && rest[i + 1] !== undefined && !rest[i + 1].startsWith('--')) flags[t.slice(2)] = rest[++i]
    else flags[t.slice(2)] = true
  }
  return { command, positional, flags }
}

/** An action argument: JSON when it parses (80.5, "x", {"a":1}, null), else the plain string (2026-11-02). */
export function parseValue(token: string): unknown {
  try {
    return JSON.parse(token)
  } catch {
    return token
  }
}

const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStamps = (v: unknown): boolean => isRecord(v) && Object.values(v).every((x) => typeof x === 'number' && Number.isFinite(x))

/** A sync document from a file: the document itself or the body of GET /state ({ rev, data }). */
export function docOf(raw: unknown): SyncDoc {
  const doc = isRecord(raw) && 'data' in raw && isRecord(raw.data) ? raw.data : raw
  if (!isRecord(doc) || (doc.v !== 1 && doc.v !== 2) || !isRecord(doc.state) || !isStamps(doc.stamps ?? {}) || !isStamps(doc.tombstones ?? {})) throw new Error('not a sync document: expected { v, state, stamps, tombstones }')
  return { v: doc.v, state: doc.state, stamps: (doc.stamps ?? {}) as SyncDoc['stamps'], tombstones: (doc.tombstones ?? {}) as SyncDoc['tombstones'] }
}

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'))

/** Session token and account data: written readable by the owner only, whatever the umask. */
function writePrivate(path: string, text: string) {
  writeFileSync(path, text, { mode: 0o600 })
  chmodSync(path, 0o600)
}

// ---------------------------------------------------------------------------------------------
// shim: localStorage (a file), cookies (a file), clock, window/document/location, fetch

/** localStorage in memory; with a path it is loaded from and written back to that file on every change. */
export class MemoryStorage {
  private m = new Map<string, string>()
  private path?: string
  constructor(path?: string) {
    this.path = path
    if (path && existsSync(path)) for (const [k, v] of Object.entries(readJson(path) as Record<string, string>)) this.m.set(k, v)
  }
  private flush() {
    if (!this.path) return
    const tmp = `${this.path}.tmp`
    writePrivate(tmp, JSON.stringify(Object.fromEntries(this.m), null, 1))
    renameSync(tmp, this.path)
  }
  getItem = (k: string) => this.m.get(k) ?? null
  setItem = (k: string, v: string) => {
    this.m.set(k, String(v))
    this.flush()
  }
  removeItem = (k: string) => {
    this.m.delete(k)
    this.flush()
  }
  clear = () => {
    this.m.clear()
    this.flush()
  }
  key = (i: number) => [...this.m.keys()][i] ?? null
  get length() {
    return this.m.size
  }
}

export interface ShimOptions {
  /** state directory: localstorage.json and cookies.json live here; without it everything stays in memory */
  dir?: string
  origin?: string
  server?: string
  /** fixed clock (ms); undefined = real time */
  now?: number
  /** bind a state dir that holds a session or data but no server.json to `server` (--bind-existing) */
  bindExisting?: boolean
}
export interface Shim {
  storage: MemoryStorage
  /** cookie name -> value, as the server set them */
  jar: Record<string, string>
  setNow(ms: number | undefined): void
  restore(): void
}

/**
 * The state directory holds the session cookie and the data of one account on one server. The jar
 * keeps names and values only, so the directory itself is bound to the server it was first used with
 * (server.json): another --server is refused instead of being sent that server's cookie. A directory
 * from before server.json existed (a session or data, no binding) is refused too: nobody knows which
 * server its cookie came from. --bind-existing binds it to this one.
 */
function bindStateDir(dir: string, server: string, bindExisting = false) {
  const fresh = !existsSync(dir)
  if (fresh) mkdirSync(dir, { recursive: true, mode: 0o700 })
  else {
    const st = statSync(dir)
    if (!st.isDirectory()) throw new Error(`state dir ${dir} is not a directory`)
    // others could swap the session or the data in it: refused, not repaired
    if (st.mode & 0o022) throw new Error(`state dir ${dir} is writable by group or others (mode ${(st.mode & 0o777).toString(8)}): use a directory only you can write to`)
  }
  const path = join(dir, 'server.json')
  const held = ['cookies.json', 'localstorage.json'].filter((f) => existsSync(join(dir, f)))
  if (fresh || held.length || existsSync(path)) chmodSync(dir, 0o700)
  const normal = new URL(server).href.replace(/\/$/, '')
  if (existsSync(path)) {
    const bound = (readJson(path) as { server?: string }).server
    if (bound !== normal) throw new Error(`state dir ${dir} belongs to ${bound}: use another --dir for ${normal}`)
  } else {
    if (held.length && !bindExisting) throw new Error(`state dir ${dir} holds ${held.join(' and ')} but no server.json, so the server they belong to is unknown: delete them and sign in again, or pass --bind-existing to bind them to ${normal}`)
    writePrivate(path, JSON.stringify({ server: normal }) + '\n')
  }
}

type GlobalName = 'localStorage' | 'location' | 'document' | 'window' | 'Date' | 'fetch'

/** Replace globals, remember the originals; restore() puts them back (the tests share one process). */
export function installShim(opts: ShimOptions = {}): Shim {
  const origin = opts.origin ?? 'http://localhost:4173'
  const server = (opts.server ?? 'http://localhost:8787').replace(/\/$/, '')
  if (opts.dir) bindStateDir(opts.dir, server, opts.bindExisting)
  const storage = new MemoryStorage(opts.dir ? join(opts.dir, 'localstorage.json') : undefined)
  const jarPath = opts.dir ? join(opts.dir, 'cookies.json') : undefined
  const jar: Record<string, string> = jarPath && existsSync(jarPath) ? (readJson(jarPath) as Record<string, string>) : {}
  const saveJar = () => jarPath && writePrivate(jarPath, JSON.stringify(jar, null, 1))
  const clock: { now?: number } = { now: opts.now }

  const RealDate = globalThis.Date
  class ClockDate extends RealDate {
    constructor(...args: unknown[]) {
      super(...((args.length === 0 && clock.now !== undefined ? [clock.now] : args) as [number]))
    }
    static now() {
      return clock.now ?? RealDate.now()
    }
  }
  const realFetch = globalThis.fetch
  const shimFetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const headers = new Headers(init.headers)
    headers.set('origin', origin)
    const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ')
    if (cookie) headers.set('cookie', cookie)
    const res = await realFetch(url.startsWith('/') ? server + url : url, { ...init, headers, redirect: 'manual' })
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(';').map((p) => p.trim())
      const eq = pair.indexOf('=')
      const name = pair.slice(0, eq)
      const value = pair.slice(eq + 1)
      const gone = !value || attrs.some((a) => /^max-age=0$/i.test(a))
      if (gone) delete jar[name]
      else jar[name] = value
    }
    saveJar()
    return res
  }

  const originals = new Map<GlobalName, PropertyDescriptor | undefined>()
  const set = (name: GlobalName, value: unknown) => {
    if (!originals.has(name)) originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name))
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true, enumerable: true })
  }
  set('localStorage', storage)
  set('location', { origin })
  set('document', { visibilityState: 'hidden', addEventListener() {}, removeEventListener() {} })
  set('window', { setTimeout, clearTimeout, setInterval, clearInterval, addEventListener() {}, removeEventListener() {} })
  set('Date', ClockDate)
  set('fetch', shimFetch)
  return {
    storage,
    jar,
    setNow: (ms) => {
      clock.now = ms
    },
    restore: () => {
      for (const [name, d] of originals) {
        if (d) Object.defineProperty(globalThis, name, d)
        else delete (globalThis as Record<string, unknown>)[name]
      }
      originals.clear()
    },
  }
}

// ---------------------------------------------------------------------------------------------
// the real client

/** The store and engine of the app, imported only now: they read the globals the shim just set. */
export async function loadClient() {
  const store = await import('../src/store')
  const engine = await import('../src/sync/engine')
  return { ...store, ...engine }
}
type Client = Awaited<ReturnType<typeof loadClient>>

type Doc = { v: 2; state: Json; stamps: SyncDoc['stamps']; tombstones: SyncDoc['tombstones'] }

/** What the engine's toDoc builds from a store state: every data key, the sync meta. */
function toDoc(c: Client, s: Json = c.useStore.getState() as unknown as Json): Doc {
  const state: Json = {}
  for (const k of c.DATA_KEYS) state[k] = s[k]
  const meta = s.syncMeta as { stamps: SyncDoc['stamps']; tombstones: SyncDoc['tombstones'] }
  return { v: 2, state, stamps: meta.stamps, tombstones: meta.tombstones }
}

/** A fresh device's document: toDoc() of an empty store, before its first pull. */
const freshDoc = (c: Client): Doc => toDoc(c, c.emptyState() as unknown as Json)

/** What a fresh device holds after its first pull of `base` (sync/engine.ts pullNow at revision 0). */
function firstPull(c: Client, base: SyncDoc): SyncDoc {
  return merge(freshDoc(c), base, { preferRemote: true })
}

const wire = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** The pure result of an oracle command: the canonical string, and the document it comes from. */
export interface Expected {
  canon: string
  doc: SyncDoc
}
const expected = (doc: SyncDoc): Expected => {
  const plain = wire(doc)
  return { canon: canon(plain) as string, doc: plain }
}

/** `expect pull`: the first native pull, computed with the TS merge. */
export async function expectPull(base: SyncDoc): Promise<Expected> {
  const shim = installShim({})
  try {
    return expected(firstPull(await loadClient(), base))
  } finally {
    shim.restore()
  }
}

/**
 * `expect <action>`: the document a web client would upload after running `action(...args)` at `now`
 * on the server document `base`. The device first holds what its first pull gives (firstPull); the
 * action then runs through the real store with the real change tracker, so stamps, tombstones and the
 * hybrid logical clock are the web's own. Needs a fresh module registry per call in a long-lived
 * process (tests call vi.resetModules()); the CLI is one process per call.
 */
export async function expectAction(action: string, args: unknown[], base: SyncDoc, now: number): Promise<Expected> {
  const shim = installShim({ now })
  let stop: (() => void) | undefined
  try {
    const c = await loadClient()
    const start = firstPull(c, base)
    const patch: Json = { syncMeta: { stamps: start.stamps, tombstones: start.tombstones } }
    for (const k of c.DATA_KEYS) patch[k] = start.state[k]
    // before startSync: the starting point is not a local change
    c.useStore.setState(patch as never)
    stop = c.startSync()
    callAction(c, action, args)
    return expected(toDoc(c))
  } finally {
    stop?.()
    shim.restore()
  }
}

function callAction(c: Client, name: string, args: unknown[]) {
  const fn = (c.useStore.getState() as unknown as Json)[name]
  if (typeof fn !== 'function') throw new Error(`no store action ${name}`)
  ;(fn as (...a: unknown[]) => unknown)(...args)
}

// ---------------------------------------------------------------------------------------------
// seed: every data key, through real store actions

const PER100 = { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 }
const lunch = (name: string, grams = 150, date = '2026-11-02') => ({ date, meal: 'mittag', name, grams, per100: PER100 })

const SEED_PROFILE = {
  name: 'Orakel',
  sex: 'm',
  age: 30,
  heightCm: 180,
  weightKg: 80,
  activity: 1.4,
  goal: 'muskelaufbau',
  level: 'fortgeschritten',
  location: 'studio',
  equipment: ['kurzhantel', 'langhantel', 'bank', 'kabelzug', 'klimmzugstange', 'maschine'],
  daysPerWeek: 3,
  sessionMinutes: 60,
  trainingDays: [0, 2, 4],
  createdAt: '2026-11-02',
}

type S = Json & { meso: { days: { slots: unknown[] }[] }; sessions: { id: string }[]; foods: { id: string }[]; active?: { exercises: { key: string; sets: { kind: string }[] }[] }; recipes: unknown[]; supplements: { id: string }[] }
type SeedStep = [action: string, args: (s: S) => unknown[]]

/**
 * The seed: all data keys, an opaque nested field inside a kept entry and inside the settings, a
 * cleared scalar (active, after finishing), a tombstone (a removed entry) and a removed-and-re-added
 * date entry. Run through the store actions, so stamps and tombstones are what the web would write.
 */
export function seedSteps(): SeedStep[] {
  const lib = new Map(EXERCISES.map((e) => [e.id, e]))
  return [
    ['completeOnboarding', () => [SEED_PROFILE]],
    ['startSession', (s) => [buildSession({ meso: s.meso as never, day: s.meso.days[0] as never, week: 0, level: 'fortgeschritten', library: lib, history: s.sessions as never, warmupSets: true })]],
    ['updateSet', (s) => [s.active!.exercises[0].key, s.active!.exercises[0].sets.findIndex((x) => x.kind !== 'aufwaermen'), { weight: 60, reps: 10, rir: 2, done: true }]],
    ['finishSession', () => [4, 'Orakel-Einheit']],
    ['addFood', () => [{ ...lunch('Reis'), futureField: { x: [1, null, { y: 'z' }] } }]],
    ['addFood', () => [lunch('Brokkoli', 100)]],
    ['removeFood', (s) => [s.foods[1].id]],
    ['addFoods', () => [[lunch('Ei', 55), lunch('Apfel', 180)]]],
    ['updateFood', (s) => [s.foods[0].id, { grams: 175 }]],
    ['addCardio', () => [{ date: '2026-11-02', activityId: 'gehen', minutes: 30, intensity: 1, kcal: 112 }]],
    ['addMobility', () => [{ date: '2026-11-02', routineId: 'morgen', minutes: 8 }]],
    ['saveCheckIn', () => [{ date: '2026-11-02', sleep: 3, energy: 4, stress: 2, soreness: { brust: 1 } }]],
    ['logWeight', () => [79.6, '2026-11-01']],
    ['logWeight', () => [79.8, '2026-11-02']],
    ['removeWeight', () => ['2026-11-01']],
    ['logWeight', () => [79.4, '2026-11-01']],
    ['logMeasurement', () => [{ date: '2026-11-02', values: { taille: 81.5, brust: 101 } }]],
    ['saveRecipe', () => [{ id: 'r1', name: 'Porridge', servings: 2, items: [{ name: 'Hafer', grams: 100, per100: PER100 }] }]],
    ['logRecipe', (s) => [s.recipes[0], 1, '2026-11-02', 'fruehstueck']],
    ['addSupplement', () => [{ name: 'Kreatin', dose: '5 g' }]],
    ['toggleSupplement', (s) => [s.supplements[0].id, '2026-11-02']],
    ['saveCustomFood', () => [{ id: 'cf1', name: 'Mein Müsli', per100: { kcal: 380, protein: 12, carbs: 60, fat: 9 }, custom: true }]],
    ['addCustomExercise', () => [{ ...EXERCISES[0], id: 'custom-1', name: 'Meine Übung', custom: true }]],
    ['setMealPlan', () => [['2026-11-03'], [{ id: '2026-11-03|abend|0', date: '2026-11-03', meal: 'abend', dishId: 'bibimbap', factor: 1 }]]],
    ['toggleShopping', () => ['2026-11-02:reis-roh']],
    ['updateSettings', () => [{ warmupSets: false, language: 'en', futureSetting: { a: [1, null] } }]],
    ['setKcalAdjustment', () => [-100]],
    ['setWeeklyGoal', () => [4]],
    ['startNextMeso', () => [1]],
  ]
}

/**
 * The seed assumes an empty account (it edits and removes entries by position, and its scalar steps
 * would silently overwrite settings, kcalAdjustment, ...): every data key must still equal the
 * fresh state (`emptyState()`), anything else is refused.
 */
export function assertFresh(s: Json, fresh: Json, keys: readonly string[]) {
  const held = keys.filter((k) => canon(s[k]) !== canon(fresh[k]))
  if (held.length) throw new Error(`the account already holds data (${held.join(', ')}): seed only runs on a fresh account`)
}

/**
 * Did a command that promises a sync reach the server? Only a finished sync ('ok') of data bound
 * to the signed-in account counts: offline, an expired session (user gone, 'idle') or an error do not.
 */
export const syncOk = ({ status, bound }: { status: string; bound: boolean }) => status === 'ok' && bound

function runSeed(c: Client) {
  for (const [action, args] of seedSteps()) callAction(c, action, args(c.useStore.getState() as unknown as S))
}

// ---------------------------------------------------------------------------------------------
// raw HTTP (no store, no engine)

const SPARSE_V1: SyncDoc = {
  v: 1,
  state: {
    version: 1,
    profile: SEED_PROFILE,
    foods: [{ id: 'f1', date: '2026-10-20', meal: 'mittag', name: 'Reis', grams: 150, per100: PER100, futureField: { x: [1, null] } }],
    weights: [{ date: '2026-10-25', kg: 79 }],
    settings: { warmupSets: false, language: 'vi', futureSetting: 1 },
    kcalAdjustment: -100,
  },
  stamps: { 's:profile': 1_700_000_000_000, 's:kcalAdjustment': 1_700_000_000_000, 'i:foods:f1': 1_700_000_000_000 },
  tombstones: { 'weights:2026-10-01': 1_700_000_000_001 },
}

interface Raw {
  status: number
  body: Json
}
/** `<id>:<createdAt>` of the account for the X-Zyklus-Account header: the engine's user, else a raw login (no engine, no first push). */
async function rawAccount(c: Client, email?: string, password?: string): Promise<string> {
  let user: { id: number; createdAt: number } | undefined = c.useSync.getState().user
  if (!user) {
    if (!email || !password) throw new Error('not signed in: run `login <email> <password>` or pass --email and --password')
    const res = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) })
    const body = (await res.json().catch(() => ({}))) as { user?: { id: number; createdAt: number } }
    if (!res.ok || !body.user) throw new Error(`raw login failed (${res.status})`)
    user = body.user
  }
  return `${user!.id}:${user!.createdAt}`
}

async function raw(account: string, method: 'GET' | 'PUT', path: string, body?: unknown): Promise<Raw> {
  const headers: Record<string, string> = { 'x-zyklus-account': account }
  if (body !== undefined) headers['content-type'] = 'application/json'
  const res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Json }
}

// ---------------------------------------------------------------------------------------------
// commands

const num = (v: string | true | undefined, what: string): number | undefined => {
  if (v === undefined) return undefined
  const n = Number(v)
  if (v === true || !Number.isFinite(n)) throw new Error(`--${what} needs a number`)
  return n
}
const str = (v: string | true | undefined, what: string): string | undefined => {
  if (v === undefined) return undefined
  if (v === true) throw new Error(`--${what} needs a value`)
  return v
}

/** Run one command; the result is what gets printed as JSON. */
export async function run(argv: string[]): Promise<Json> {
  const { command, positional, flags } = parseArgs(argv)
  const now = num(flags.now, 'now')

  // pure oracle commands: nothing is read or written except --base
  if (command === 'expect') {
    const [action, ...rest] = positional
    if (!action) throw new Error('expect <action|pull> [args...] --base <file> [--now <ms>]')
    const base = str(flags.base, 'base')
    if (!base) throw new Error('expect needs --base <file> (the server document, or the body of GET /state)')
    const doc = docOf(readJson(base))
    if (action === 'pull') return { ...(await expectPull(doc)) }
    if (now === undefined) throw new Error('expect <action> needs --now <ms>')
    return { ...(await expectAction(action, rest.map(parseValue), doc, now)) }
  }

  const shim = installShim({ dir: str(flags.dir, 'dir') ?? '.web-client', origin: str(flags.origin, 'origin'), server: str(flags.server, 'server'), now, bindExisting: flags['bind-existing'] === true })
  let stop: (() => void) | undefined
  try {
    const c = await loadClient()
    stop = c.startSync()
    const signedIn = () => !!c.useSync.getState().user
    const email = str(flags.email, 'email')
    const password = str(flags.password, 'password')
    /** `synced`: the command promises an upload, so ok needs a finished sync of the bound account */
    const report = (extra: Json = {}, synced = true): Json => {
      const sync = c.useSync.getState()
      const doc = toDoc(c)
      return { ok: synced ? syncOk({ status: sync.status, bound: c.isBound() }) : sync.status !== 'error', status: sync.status, ...(sync.error ? { error: sync.error } : {}), rev: (c.useStore.getState() as { rev?: number }).rev ?? 0, canon: canon(wire(doc)), ...extra }
    }
    const session = async () => {
      if (!signedIn() && email && password) await c.login(email, password)
      if (!signedIn()) throw new Error('not signed in: run `login <email> <password>` or pass --email and --password')
    }

    switch (command) {
      case 'login': {
        const [e = email, p = password] = positional
        if (!e || !p) throw new Error('login <email> <password>')
        await c.login(e, p)
        await c.syncNow()
        return report({ user: c.useSync.getState().user?.email })
      }
      case 'seed':
        await session()
        // what the account holds now, not what this directory last saw
        await c.syncNow()
        if (!syncOk({ status: c.useSync.getState().status, bound: c.isBound() })) return report()
        assertFresh(c.useStore.getState() as unknown as Json, c.emptyState() as unknown as Json, c.DATA_KEYS)
        runSeed(c)
        await c.syncNow()
        return report()
      case 'sync':
        await session()
        await c.syncNow()
        return report()
      case 'apply': {
        const [action, ...rest] = positional
        if (!action) throw new Error('apply <action> [args...]')
        if (!flags.local) await session()
        callAction(c, action, rest.map(parseValue))
        if (!flags.local) await c.syncNow()
        return report({}, !flags.local)
      }
      case 'dump-canon': {
        if (!flags.remote) return report({}, false)
        const account = await rawAccount(c, email, password)
        const res = await raw(account, 'GET', '/state')
        const data = res.body.data
        return { ok: res.status === 200, status: res.status, rev: res.body.rev ?? 0, canon: data == null ? null : canon(data) }
      }
      case 'put-raw-v1': {
        // no engine: a signed-in engine would already have pushed its own version 2 document
        const account = await rawAccount(c, email, password)
        const file = str(flags.file, 'file')
        const doc = file ? docOf(readJson(file)) : SPARSE_V1
        if (doc.v !== 1) throw new Error('put-raw-v1 needs a document with "v": 1')
        const rev = num(flags.rev, 'rev') ?? Number((await raw(account, 'GET', '/state')).body.rev ?? 0)
        const res = await raw(account, 'PUT', '/state', { rev, data: doc })
        return { ok: res.status === 200, status: res.status, sent: { rev, canon: canon(doc) }, body: res.body }
      }
      default:
        throw new Error(`unknown command "${command}". Commands: login, seed, sync, apply, expect, dump-canon, put-raw-v1 (see the header of scripts/web-client.ts)`)
    }
  } finally {
    stop?.()
    shim.restore()
  }
}

/** Entry point of the launcher (scripts/run-web-client.mjs): prints the result, returns the exit code. */
export async function main(argv: string[]): Promise<number> {
  try {
    const result = await run(argv)
    // the launcher calls process.exit(): a pipe on macOS is written asynchronously, so wait until
    // the whole line went out, or a large document reaches the reader cut off
    await write(process.stdout, JSON.stringify(result) + '\n')
    return result.ok === false ? 1 : 0
  } catch (e) {
    await write(process.stderr, `web-client: ${e instanceof Error ? e.message : String(e)}\n`)
    return 2
  }
}

const write = (stream: NodeJS.WriteStream, text: string) => new Promise<void>((resolve) => stream.write(text, () => resolve()))
