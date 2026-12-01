/**
 * The contract read back: every file parses, and the golden and fixture files re-verify against
 * the TypeScript code, as a native app would check its own implementation against them.
 */
import { existsSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  process.env.TZ = 'Europe/Berlin'
})

import { buildContract, type Files } from './build'
import { CONTRACT_VERSION, installDeterminism } from './harness'

let files: Files

beforeAll(async () => {
  installDeterminism()
  files = await buildContract({ source: 'roundtrip' })
}, 300_000)

describe('contract round trip', () => {
  it('carries a semantic version and its source', () => {
    expect(files.get('VERSION')).toBe(CONTRACT_VERSION + '\n')
    expect(CONTRACT_VERSION).toMatch(/^\d+\.\d+\.\d+$/)
    expect(files.get('SOURCE')).toBe('roundtrip\n')
  })

  it('lists every top-level part in its README', () => {
    const readme = files.get('README.md')!
    for (const part of new Set([...files.keys()].map((p) => p.split('/')[0]).filter((p) => !['VERSION', 'SOURCE', 'README.md'].includes(p)))) expect(readme, part).toContain(part)
  })

  it('lists the binary part in its README', () => {
    expect(files.get('README.md')).toContain('anim3d/')
  })

  it('every .json file parses', () => {
    for (const [path, text] of files) if (path.endsWith('.json')) expect(() => JSON.parse(text), path).not.toThrow()
  })
})

const read = <T = Record<string, unknown>>(path: string): T => {
  const text = files.get(path)
  if (text === undefined) throw new Error(`missing in the contract: ${path}`)
  return JSON.parse(text) as T
}

describe('contract round trip: content', () => {
  it('every exercise has name and cues in de, en and vi, with the same number of cues', () => {
    const { exercises } = read<{ exercises: { id: string; name: Record<string, string>; cues: Record<string, string[]> }[] }>('content/exercises.json')
    expect(exercises.length).toBeGreaterThan(50)
    for (const e of exercises) {
      for (const l of ['de', 'en', 'vi']) expect(e.name[l], `${e.id} ${l}`).toBeTruthy()
      expect(e.cues.en.length, e.id).toBe(e.cues.de.length)
      expect(e.cues.vi.length, e.id).toBe(e.cues.de.length)
    }
  })

  it('animation mappings point at existing exercises, mobility moves and cardio activities', () => {
    const ids = new Set(read<{ exercises: { id: string }[] }>('content/exercises.json').exercises.map((e) => e.id))
    const moves = new Set(read<{ routines: { moves: { name: { de: string } }[] }[] }>('content/mobility.json').routines.flatMap((r) => r.moves.map((m) => m.name.de)))
    const cardio = new Set(read<{ activities: { id: string }[] }>('content/cardio.json').activities.map((a) => a.id))
    const anim = read<{ assets: string[]; clips: Record<string, string>; exercise: Record<string, string>; mobilityMove: Record<string, string>; cardio: Record<string, string> }>('content/animations.json')
    const playable = (pattern: string) => anim.assets.includes(pattern) || pattern in anim.clips
    for (const [id, pattern] of Object.entries(anim.exercise)) {
      expect(ids.has(id), id).toBe(true)
      expect(playable(pattern), pattern).toBe(true)
    }
    for (const [name, pattern] of Object.entries(anim.mobilityMove)) {
      expect(moves.has(name), name).toBe(true)
      expect(playable(pattern), pattern).toBe(true)
    }
    expect(Object.keys(anim.cardio).sort()).toEqual([...cardio].sort())
    for (const pattern of Object.values(anim.cardio)) expect(pattern in anim.clips, pattern).toBe(true)
    for (const hash of Object.values(anim.clips)) expect(hash).toMatch(/^[0-9a-f]{8}$/)
    // assets are playable Lottie files only: the catalog public/anim/index.json is none
    expect(anim.assets).not.toContain('index')
    for (const pattern of anim.assets) expect(existsSync(`public/anim/${pattern}.json`), pattern).toBe(true)
  })

  it('every dish refers to built-in foods and has text in every language', () => {
    const foods = new Set(read<{ foods: { id: string }[] }>('content/foods.json').foods.map((f) => f.id))
    for (const d of read<{ dishes: { id: string; items: [string, number][]; text: Record<string, { name: string }> }[] }>('content/dishes.json').dishes) {
      for (const [food] of d.items) expect(foods.has(food), `${d.id}: ${food}`).toBe(true)
      for (const l of ['de', 'en', 'vi']) expect(d.text[l].name, `${d.id} ${l}`).toBeTruthy()
    }
  })
})

describe('contract round trip: 3D clips', () => {
  it('anim3d/ holds exactly the files derived from clips: both themes, .mp4, .hevc.mp4 and .jpg, nothing else', async () => {
    const { clipFiles, unlistedClipFiles } = await import('./anim3d')
    const { clips } = read<{ clips: Record<string, string> }>('content/animations.json')
    const patterns = Object.keys(clips)
    expect(patterns.length).toBeGreaterThan(100)
    const expected = patterns.flatMap((p) => ['light', 'dark'].flatMap((theme) => ['.mp4', '.hevc.mp4', '.jpg'].map((ext) => `anim3d/${p}-${theme}${ext}`))).sort()
    expect(expected).toHaveLength(patterns.length * 6)
    expect([...clipFiles().keys()].sort()).toEqual(expected)
    // public/anim3d has no clip that `clips` does not know (a stale file would ship unnoticed)
    expect(unlistedClipFiles()).toEqual([])
  })

  it('the clip files are not part of the text files', () => {
    expect([...files.keys()].filter((p) => p.startsWith('anim3d/'))).toEqual([])
  })
})

describe('contract round trip: i18n and body map', () => {
  it('de, en and vi have the same keys, and the semantics match translate()', async () => {
    const { translate } = await import('../i18n')
    const de = read<Record<string, string>>('i18n/de.json')
    for (const lang of ['en', 'vi'] as const) {
      const other = read<Record<string, string>>(`i18n/${lang}.json`)
      expect(Object.keys(other).sort()).toEqual(Object.keys(de).sort())
      for (const key of Object.keys(other).slice(0, 200)) expect(translate(lang, key)).toBe(other[key].replace(/\[\[(\w+)\|([^|\]]*)\|([^\]]*)\]\]/g, (_, _v, _one, many) => many))
    }
    expect(files.get('i18n/SEMANTICS.md')).toMatch(/\[\[n\|one\|other\]\]/)
  })

  it('the body map has one region per muscle and view, matching src/domain/bodymap.ts', async () => {
    const { FRONT, BACK } = await import('../domain/bodymap')
    const map = read<{ regions: { id: string; view: string }[] }>('bodymap.json')
    expect(map.regions.filter((r) => r.view === 'front').map((r) => r.id)).toEqual(Object.keys(FRONT))
    expect(map.regions.filter((r) => r.view === 'back').map((r) => r.id)).toEqual(Object.keys(BACK))
  })
})

describe('contract round trip: golden files', () => {
  it('every case re-computes to its output with the TypeScript code', async () => {
    const { run } = await import('./golden')
    const golden = [...files.keys()].filter((p) => p.startsWith('golden/'))
    expect(golden.length).toBeGreaterThanOrEqual(7)
    let n = 0
    for (const path of golden) {
      const file = read<{ cases: { fn: string; name: string; now?: string; input: unknown; output: unknown }[] }>(path)
      for (const c of file.cases) {
        expect(run(c), `${path}: ${c.fn} ${c.name}`).toEqual(c.output)
        n++
      }
    }
    expect(n).toBeGreaterThan(300)
  })
})

describe('contract round trip: sync goldens', () => {
  it('every track case carries the change set derived from the stamps that moved', async () => {
    const { changeSet } = await import('./golden')
    const { cases } = read<{ cases: { fn: string; name: string; input: { meta: { stamps: Record<string, number> }; changes?: unknown }; output: { stamps: Record<string, number> } | null }[] }>('golden/sync.json')
    const track = cases.filter((c) => c.fn === 'track')
    expect(track).toHaveLength(5)
    for (const c of track) expect(c.input.changes, c.name).toEqual(changeSet(c.input.meta, c.output))
    expect(track[0].input.changes).toEqual({ scalars: ['profile'], items: { foods: ['a', 'c'] } })
    expect(track[4].input.changes).toEqual({ scalars: [], items: {} })
  })

  it('canon cases take raw JSON text and are not normalized by the exporter', async () => {
    const { canon } = await import('../sync/merge')
    const { cases } = read<{ cases: { fn: string; name: string; input: { raw: string }; output: string }[] }>('golden/sync.json')
    const c = (name: string) => cases.find((x) => x.fn === 'canon' && x.name === name)!
    expect(cases.filter((x) => x.fn === 'canon').length).toBeGreaterThanOrEqual(25)
    for (const x of cases.filter((y) => y.fn === 'canon')) {
      expect(typeof x.input.raw, x.name).toBe('string')
      expect(x.output, x.name).toBe(canon(JSON.parse(x.input.raw)))
    }
    expect(c('negative zero is written as 0').input.raw).toBe('-0')
    expect(c('negative zero is written as 0').output).toBe('0')
    expect(c('2^53 + 1 is read as 2^53').input.raw).toBe('9007199254740993')
    expect(c('2^53 + 1 is read as 2^53').output).toBe('9007199254740992')
    expect(c('shortest decimal of 0.1 + 0.2').output).toBe('0.30000000000000004')
    expect(c('smallest subnormal').output).toBe('5e-324')
    expect(c('1e-6 stays decimal').output).toBe('0.000001')
    expect(c('1e-7 gets an exponent').output).toBe('1e-7')
    expect(c('1e20 is written out').output).toBe('100000000000000000000')
    expect(c('1e21 gets an exponent').output).toBe('1e+21')
    expect(c('123456789012345680000 (just below 1e21)').output).toBe('123456789012345680000')
    expect(c('lone high surrogate').output).toBe('"\\ud800"')
    expect(c('keys sort by UTF-16 code units, not code points').output).toBe('{"a":3,"😀":2,"\ue000":4,"\uffff":1}')
  })
})

describe('contract round trip: action sequences', () => {
  it('replaying each sequence with its literal arguments gives the same wire document after every step', async () => {
    const { replay } = await import('./sequences')
    const paths = [...files.keys()].filter((p) => p.startsWith('fixtures/sequences/'))
    expect(paths.length).toBeGreaterThanOrEqual(6)
    for (const path of paths) {
      const seq = read<{ startNow: string; start?: Record<string, unknown>; steps: { now: string; action: string; args: unknown[]; wire: unknown }[] }>(path)
      const again = await replay({ startNow: seq.startNow, start: seq.start, steps: seq.steps })
      seq.steps.forEach((step, i) => expect(again[i].wire, `${path} step ${i + 1} ${step.action}`).toEqual(step.wire))
    }
  })
})

describe('contract round trip: weight and read fixtures', () => {
  type Doc = { v: number; state: Record<string, unknown>; stamps: Record<string, number>; tombstones: Record<string, number> }
  it('the weight sequence covers profile, same value, backdating, delete and re-add, and a lagging clock', () => {
    const seq = read<{ steps: { now: string; action: string; args: unknown[]; wire: Doc }[] }>('fixtures/sequences/weight.json')
    const [log, again, back, between, remove, readd, lag, lagRemove, lagReadd] = seq.steps
    const entry = (d: Doc, date: string) => (d.state.weights as { date: string; kg: number }[]).find((w) => w.date === date)
    expect(seq.steps.map((s) => s.action)).toEqual(['logWeight', 'logWeight', 'logWeight', 'logWeight', 'removeWeight', 'logWeight', 'logWeight', 'removeWeight', 'logWeight'])
    expect((log.wire.state.profile as { weightKg: number }).weightKg).toBe(80.4)
    expect(again.wire.stamps['i:weights:2026-11-02']).toBeGreaterThan(log.wire.stamps['i:weights:2026-11-02'])
    expect(again.wire.stamps['s:profile']).toBeGreaterThan(log.wire.stamps['s:profile'])
    expect(entry(back.wire, '2026-10-30')).toEqual({ date: '2026-10-30', kg: 79.8 })
    expect((back.wire.state.profile as { weightKg: number }).weightKg).toBe(80.4)
    expect((between.wire.state.weights as { date: string }[]).map((w) => w.date)).toEqual(['2026-10-30', '2026-10-31', '2026-11-02'])
    expect(remove.wire.tombstones['weights:2026-11-02']).toBeGreaterThan(between.wire.stamps['i:weights:2026-11-02'])
    expect((remove.wire.state.profile as { weightKg: number }).weightKg).toBe(80.4)
    expect(readd.wire.stamps['i:weights:2026-11-02']).toBeGreaterThan(remove.wire.tombstones['weights:2026-11-02'])
    expect(Date.parse(lag.now)).toBeLessThan(readd.wire.stamps['i:weights:2026-11-02'])
    expect(lag.wire.stamps['i:weights:2026-11-02']).toBe(readd.wire.stamps['i:weights:2026-11-02'] + 1)
    expect(lagRemove.wire.tombstones['weights:2026-10-31']).toBe(between.wire.stamps['i:weights:2026-10-31'] + 1)
    expect(lagReadd.wire.stamps['i:weights:2026-10-31']).toBe(lagRemove.wire.tombstones['weights:2026-10-31'] + 1)
  })

  it('content/defaults.json is the fresh-account state of the TS store, on the wire', async () => {
    const { canon } = await import('../sync/merge')
    const { DATA_KEYS, emptyState } = await import('../store')
    const f = read<{ dataKeys: string[]; state: Record<string, unknown>; canon: string }>('content/defaults.json')
    expect(f.dataKeys).toEqual([...DATA_KEYS])
    const all = emptyState() as unknown as Record<string, unknown>
    const expected = JSON.parse(JSON.stringify(Object.fromEntries(DATA_KEYS.map((k) => [k, all[k]]))))
    expect(f.state).toEqual(expected)
    expect(f.canon).toBe(canon(f.state))
    // every data key with a default is present; profile, meso and active start undefined
    for (const k of ['profile', 'meso', 'active']) expect(f.state).not.toHaveProperty(k)
    // the legacy fixture's fresh local side starts from the same defaults
    const legacy = read<{ local: { state: Record<string, unknown> } }>('fixtures/read/legacy-v1.json')
    for (const [k, v] of Object.entries(f.state)) if (k in legacy.local.state) expect(legacy.local.state[k], k).toEqual(v)
  })

  it('the sparse version 1 document merges into the recorded first version 2 document', async () => {
    const { merge } = await import('../sync/merge')
    const { DATA_KEYS } = await import('../store')
    const f = read<{ remote: Doc; local: Doc; options: { preferRemote: boolean }; expected: Doc; expectedStateKeys: string[]; absentKeys: string[] }>('fixtures/read/legacy-v1.json')
    expect(f.remote.v).toBe(1)
    expect(Object.keys(f.remote.state).length).toBeLessThan(DATA_KEYS.length - 5)
    const merged = merge(f.local as never, f.remote as never, f.options)
    expect(JSON.parse(JSON.stringify(merged))).toEqual(f.expected)
    expect(f.expected.v).toBe(2)
    expect(Object.keys(f.expected.state).sort()).toEqual(f.expectedStateKeys)
    expect([...f.expectedStateKeys, ...f.absentKeys].sort()).toEqual([...DATA_KEYS].sort())
    // account values beat the fresh defaults; collections missing on both sides are []
    expect(f.expected.state.kcalAdjustment).toBe(-100)
    expect(f.expected.state.sessions).toEqual([])
    expect(f.expected.state).not.toHaveProperty('meso')
  })

  it('meso.completed stays true after an older session is deleted, while the cycle position is unfinished', () => {
    const seq = read<{ steps: { action: string; observed: { completed: boolean; cyclePosition: { done: number; finished: boolean } } }[] }>('fixtures/sequences/meso-completed.json')
    const [start, set, finish, del] = seq.steps
    expect(start.observed.completed).toBe(false)
    expect(set.observed.completed).toBe(false)
    expect(finish.observed).toMatchObject({ completed: true, cyclePosition: { done: 2, finished: true } })
    expect(del.action).toBe('deleteSession')
    expect(del.observed).toMatchObject({ completed: true, cyclePosition: { done: 1, finished: false } })
  })
})

describe('contract round trip: social views', () => {
  it('re-running each scenario against the server gives the same responses', async () => {
    const { runSocial } = await import('./social')
    const paths = [...files.keys()].filter((p) => p.startsWith('fixtures/social/'))
    expect(paths.length).toBeGreaterThanOrEqual(2)
    for (const path of paths) {
      const { responses, ...scenario } = read<{ responses: unknown[] } & Parameters<typeof runSocial>[0]>(path)
      expect(await runSocial(scenario), path).toEqual(responses)
    }
  })
})

describe('contract round trip: wire formats', () => {
  it('the examples follow the documented shapes and codes', async () => {
    const { DATA_KEYS } = await import('../store')
    const sync = read<Record<string, { request: { headers: Record<string, string> }; response: { status: number; body: Record<string, unknown> } }>>('wire/sync.json')
    expect(Object.keys(sync.get.response.body.data as object).sort()).toEqual(['stamps', 'state', 'tombstones', 'v'])
    expect((sync.get.response.body.data as { v: number }).v).toBe(2)
    for (const k of Object.keys((sync.get.response.body.data as { state: object }).state)) expect(DATA_KEYS as string[]).toContain(k)
    expect(sync.putFirst.response.status).toBe(200)
    expect(sync.putConflict.response).toMatchObject({ status: 409, body: { error: 'conflict', rev: 1 } })
    expect(sync.accountMismatch.response).toMatchObject({ status: 409, body: { error: 'account_mismatch' } })
    expect(sync.clientOutdated.response).toMatchObject({ status: 426, body: { error: 'client_outdated' } })
    expect(sync.missingAccountHeader.response).toMatchObject({ status: 400, body: { error: 'account' } })
    expect(sync.putFirst.request.headers).toMatchObject({ origin: 'https://mci.quocnamtran.com', 'x-zyklus-account': expect.stringMatching(/^1:\d+$/) })
    const auth = read<{ login: { response: { headers: Record<string, string> } } }>('wire/auth.json')
    expect(auth.login.response.headers['set-cookie']).toMatch(/^zyk_session=<token>; Max-Age=34560000; Path=\/api; HttpOnly; Secure; SameSite=Lax$/)
    const backup = read('wire/backup.json')
    expect(backup).toHaveProperty('syncMeta')
    expect(backup).not.toHaveProperty('owner')
    for (const k of ['README.md']) expect(files.get(`wire/${k}`)).toMatch(/X-Zyklus-Account/)
  })
})

describe('contract round trip: test ids', () => {
  it('every id of testids.json exists in the web app, and every data-testid of the app is listed', async () => {
    const { readdirSync, readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const sources: string[] = []
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name)
        if (e.isDirectory()) {
          if (e.name !== 'contract' && e.name !== '__tests__') walk(p)
        } else if (/\.tsx?$/.test(e.name)) sources.push(readFileSync(p, 'utf8'))
      }
    }
    walk('src')
    const code = sources.join('\n')
    const { ids: all } = read<{ ids: { id: string; native?: boolean }[] }>('testids.json')
    const ids = all.filter((x) => !x.native)
    const quoted = (id: string) => code.includes(`"${id}"`) || code.includes(`'${id}'`)
    for (const { id } of ids) {
      const prefix = id.split('<')[0]
      // a fixed id: written out, or built from a template with the same parent (`tab.${tab.id}`)
      if (prefix === id) expect(quoted(id) || code.includes('`' + id.slice(0, id.lastIndexOf('.') + 1) + '${'), id).toBe(true)
      // a variable part: built in a template literal, or the options of a segmented control
      else expect(code.includes('`' + prefix + '${') || quoted(prefix.replace(/\.$/, '')), id).toBe(true)
    }
    // native-only ids exist in the native apps (their own tests check the apps)
    // the other direction: every literal data-testid / testId in the app is in the list
    const listed = new Set(all.map((x) => x.id))
    const patterns = all.filter((x) => x.id.includes('<')).map((x) => x.id.split('<')[0])
    for (const m of code.matchAll(/(?:data-testid|testId)=(?:"([^"]+)"|\{`([^`$]+)\$\{)/g)) {
      const literal = m[1] ?? m[2]
      // a template prefix (`tab.${...}`) must lead to listed ids
      expect(listed.has(literal) || [...listed].some((id) => id.startsWith(literal)) || patterns.some((p) => literal.startsWith(p)), literal).toBe(true)
    }
  })
})
