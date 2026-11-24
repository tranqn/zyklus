import { createApp } from '../../server/src/app.ts'
import type { Config } from '../../server/src/config.ts'
import { sha256 } from '../../server/src/crypto.ts'
import { openDb } from '../../server/src/db.ts'
import type { SyncDoc } from '../sync/merge'
import { addDays } from '../domain/util'

/*
 * Expected API views of friends and challenges for fixed documents, server clock, memberships and
 * challenge periods, produced by the real server (createApp with an injected clock, as in
 * server/src/app.test.ts). Challenge ids and codes are random on the server; here they are
 * replaced by placeholders in order of appearance (challenge-1, CHALLENGE1, INVITE1, ...).
 */

export interface SocialScenario {
  description: string
  /** server clock while users, documents and friendships are set up */
  clock: string
  users: { email: string; doc: SyncDoc }[]
  /** pairs of user indexes, connected through invite code and accept */
  friendships: [number, number][]
  /** created (and joined) at `clock`; the server only accepts a `today` within two days of its own day */
  challenges: { owner: number; today: string; clock: string; body: Record<string, unknown>; join?: number[] }[]
  /** GET requests at server time `clock`; `{challenge:N}` in the path stands for the id of challenge N */
  requests: { as: number; path: string; clock: string }[]
}
export interface SocialResponse {
  as: number
  path: string
  clock: string
  status: number
  body: unknown
}

const ORIGIN = 'https://mci.quocnamtran.com'
const cfg: Config = { port: 0, appOrigin: ORIGIN, dataDir: ':memory:', secureCookies: true, mailFrom: 'contract@example.test', registerLimit: 100 }

export async function runSocial(s: SocialScenario): Promise<SocialResponse[]> {
  const db = openDb(':memory:')
  let now = Date.parse(s.clock)
  const { app } = createApp({ db, cfg, mail: async () => {}, now: () => now, sleep: async () => {} })
  const users = s.users.map((u, i) => {
    const res = db.prepare('INSERT INTO users (email, password_hash, email_verified_at, consent_at, created_at, locale) VALUES (?, ?, ?, ?, ?, ?)').run(u.email, 'x', now, now, now, 'de')
    const id = Number(res.lastInsertRowid)
    const token = `contract-session-${i}`
    db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, user_agent) VALUES (?, ?, ?, ?, ?)').run(sha256(token), id, now, now + 30 * 86_400_000, 'contract')
    return { id, cookie: `zyk_session=${token}`, account: `${id}:${now}` }
  })
  const call = async (as: number, method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown) => {
    const u = users[as]
    const headers: Record<string, string> = { cookie: u.cookie, origin: ORIGIN, 'x-zyklus-account': u.account }
    if (body !== undefined) headers['content-type'] = 'application/json'
    const res = await app.request(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    const json = (await res.json()) as Record<string, unknown>
    if (method !== 'GET' && !res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(json)}`)
    return { status: res.status, body: json }
  }

  for (const [i, u] of s.users.entries()) await call(i, 'PUT', '/state', { rev: 0, data: u.doc })
  for (const [a, b] of s.friendships) {
    const code = (await call(a, 'POST', '/social/invite/rotate', {})).body.code as string
    await call(b, 'POST', `/social/invite/${code}/accept`, {})
  }
  const ids: string[] = []
  const codes: string[] = []
  for (const ch of s.challenges) {
    now = Date.parse(ch.clock)
    const invite = (ch.body.invite as number[] | undefined)?.map((i) => users[i].id)
    const created = (await call(ch.owner, 'POST', `/social/challenges?today=${ch.today}`, { ...ch.body, invite })).body.challenge as { id: string; code: string }
    ids.push(created.id)
    codes.push(created.code)
    for (const j of ch.join ?? []) await call(j, 'POST', `/social/challenges/join/${created.code}?today=${ch.today}`, {})
  }
  const invites = users.map((_, i) => (db.prepare('SELECT code FROM invites WHERE user_id = ?').get(users[i].id) as { code: string } | undefined)?.code)

  const out: SocialResponse[] = []
  for (const r of s.requests) {
    now = Date.parse(r.clock)
    const path = r.path.replace(/\{challenge:(\d+)\}/g, (_, n) => ids[Number(n)])
    const { status, body } = await call(r.as, 'GET', path)
    let text = JSON.stringify(body)
    ids.forEach((id, i) => (text = text.split(id).join(`challenge-${i + 1}`)))
    codes.forEach((code, i) => (text = text.split(code).join(`CHALLENGE${i + 1}`)))
    invites.forEach((code, i) => code && (text = text.split(code).join(`INVITE${i + 1}`)))
    out.push({ as: r.as, path: r.path, clock: r.clock, status, body: JSON.parse(text) })
  }
  db.close()
  return out
}

const MON = '2026-11-02'
const d = (i: number) => addDays(MON, i)
const doc = (name: string, state: Record<string, unknown>): SyncDoc => ({
  v: 2,
  state: { profile: { name, daysPerWeek: 3 }, settings: { mode: 'normal' }, frozenDays: [], sessions: [], cardio: [], mobility: [], ...state },
  stamps: {},
  tombstones: {},
})
const cardio = (days: number[], minutes = 30) => days.map((i, n) => ({ id: `c${n}`, date: d(i), activityId: 'laufen', minutes, intensity: 2, kcal: 300 }))
/** server time on a given day: 10:00 UTC (11:00 in Berlin) */
const noon = (day: string) => `${day}T10:00:00.000Z`
const get = (as: number, path: string) => ({ as, path, clock: noon(/today=(\d{4}-\d{2}-\d{2})/.exec(path)![1]) })
const session = (day: number) => ({ id: `s${day}`, date: d(day), startedAt: `${d(day)}T16:00:00.000Z`, finishedAt: `${d(day)}T17:10:00.000Z`, exercises: [{ sets: [{ done: true }] }] })

function scenarios(): Record<string, SocialScenario> {
  const users = [
    { email: 'anna@example.test', doc: doc('Anna', { cardio: cardio([-7, -6, -5, -1, 0, 1, 2]) }) },
    { email: 'ben@example.test', doc: doc('Ben', { sessions: [session(-3), session(0), session(2)], settings: { mode: 'normal', weeklyGoals: [{ from: d(0), days: 2 }] } }) },
    { email: 'carla@example.test', doc: doc('Carla', { cardio: cardio([-2, -1], 15), frozenDays: [d(-4), d(-3)], settings: { mode: 'urlaub', modeSince: d(0) } }) },
    { email: 'dan@example.test', doc: doc('Dan', { mobility: [{ id: 'm1', date: d(1), routineId: 'morgen', minutes: 12 }] }) },
  ]
  return {
    friends: {
      description: 'GET /social/friends and /social/me: friends see name, flames, this week and achievement levels only. Carla is on vacation (paused).',
      clock: `${d(2)}T10:00:00.000Z`,
      users,
      friendships: [
        [0, 1],
        [0, 2],
      ],
      challenges: [],
      requests: [
        get(0, `/social/friends?today=${d(2)}`),
        get(1, `/social/friends?today=${d(2)}`),
        get(0, `/social/me?today=${d(2)}`),
        get(3, `/social/friends?today=${d(2)}`),
        get(0, `/social/friends?today=${d(4)}`),
      ],
    },
    challenges: {
      description: 'GET /social/challenges/:id during, at the end of and after the challenge period; a goal (active days of the group), a streak (each member) and a minutes goal; joined by code (Dan, not a friend) and invited (Ben).',
      clock: `${d(-7)}T09:00:00.000Z`,
      users,
      friendships: [
        [0, 1],
        [1, 2],
      ],
      challenges: [
        { owner: 0, today: d(0), clock: noon(d(0)), body: { kind: 'goal', title: 'Zusammen 6 Tage', metric: 'active_days', target: 6, days: 7, invite: [1] } },
        { owner: 1, today: d(0), clock: noon(d(0)), body: { kind: 'streak', title: 'Jeden Tag', days: 7, invite: [2] }, join: [3] },
        { owner: 0, today: d(-6), clock: noon(d(-6)), body: { kind: 'goal', title: '600 Minuten', metric: 'minutes', target: 600, days: 14 }, join: [1] },
      ],
      requests: [
        get(0, `/social/challenges/{challenge:0}?today=${d(2)}`),
        get(1, `/social/challenges/{challenge:0}?today=${d(6)}`),
        get(0, `/social/challenges/{challenge:0}?today=${d(9)}`),
        get(3, `/social/challenges/{challenge:1}?today=${d(2)}`),
        get(2, `/social/challenges/{challenge:1}?today=${d(1)}`),
        get(0, `/social/challenges/{challenge:2}?today=${d(2)}`),
        get(1, `/social/challenges?today=${d(2)}`),
        get(3, `/social/challenges/{challenge:0}?today=${d(2)}`),
      ],
    },
  }
}

/** fixtures/social/*.json */
export async function socialFiles(): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {}
  for (const [name, s] of Object.entries(scenarios())) out[`fixtures/social/${name}.json`] = { ...s, responses: await runSocial(s) }
  return out
}
