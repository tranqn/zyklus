import { createApp, MAX_STATE_BYTES } from '../../server/src/app.ts'
import type { Config } from '../../server/src/config.ts'
import { hashPassword } from '../../server/src/crypto.ts'
import { openDb } from '../../server/src/db.ts'
import { COLLECTIONS, type SyncDoc } from '../sync/merge'
import { CLOCK, CONTRACT_VERSION, setClock, wire } from './harness'
import { profile } from './golden'
import { replay } from './sequences'

/*
 * wire/: the three data formats with examples produced by the real code (the store for the
 * document and the backup, the server for every HTTP exchange) and the rules in README.md.
 */

const ORIGIN = 'https://mci.quocnamtran.com'
const cfg: Config = { port: 0, appOrigin: ORIGIN, dataDir: ':memory:', secureCookies: true, mailFrom: 'contract@example.test', registerLimit: 100 }
const at = (minutes: number) => new Date(Date.parse(CLOCK) + minutes * 60_000).toISOString()
const lunch = (name: string, grams: number) => ({ date: '2026-11-02', meal: 'mittag', name, grams, per100: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 } })

/** A small but complete document: onboarding, a booked meal, cardio, a deleted entry. */
async function exampleDevice() {
  const steps = [
    { now: at(0), action: 'completeOnboarding', args: [profile({ daysPerWeek: 2 })] },
    { now: at(1), action: 'addFood', args: [lunch('Apfel', 180)] },
    { now: at(2), action: 'addCardio', args: [{ date: '2026-11-02', activityId: 'gehen', minutes: 30, intensity: 1, kcal: 112 }] },
    { now: at(3), action: 'setMealPlan', args: [['2026-11-02'], [{ id: '2026-11-02|abend|0', date: '2026-11-02', meal: 'abend', dishId: 'pho-ga', factor: 1 }]] },
    { now: at(4), action: 'logPlannedMeal', args: ['2026-11-02|abend|0', [lunch('Reisnudeln', 100), lunch('Hähnchenbrust', 110)]] },
    { now: at(5), action: 'removeFood', args: (st: { foods: { id: string; name: string }[] }) => [st.foods.find((f) => f.name === 'Apfel')!.id] },
  ]
  const result = await replay({ startNow: steps[0].now, steps })
  return result[result.length - 1].wire as SyncDoc
}

type Exchange = { request: { method: string; path: string; headers: Record<string, string>; body?: unknown }; response: { status: number; headers?: Record<string, string>; body: unknown } }

/** Real exchanges with the server for one account, token and random codes masked. */
async function exchanges(doc: SyncDoc) {
  const db = openDb(':memory:')
  let now = Date.parse(at(10))
  const { app } = createApp({ db, cfg, mail: async () => {}, now: () => now, sleep: async () => {} })
  const created = now
  db.prepare('INSERT INTO users (email, password_hash, email_verified_at, consent_at, created_at, locale) VALUES (?, ?, ?, ?, ?, ?)').run('nam@example.test', await hashPassword('ein-langes-passwort'), now, now, now, 'de')
  let cookie = ''
  const account = `1:${created}`
  const call = async (method: string, path: string, opts: { body?: unknown; headers?: Record<string, string> } = {}): Promise<Exchange> => {
    const headers: Record<string, string> = { ...(method === 'GET' ? {} : { origin: ORIGIN, 'content-type': 'application/json' }), ...(cookie ? { cookie: 'zyk_session=<token>' } : {}), ...opts.headers }
    const res = await app.request(`/api${path}`, { method, headers: { ...headers, ...(cookie ? { cookie } : {}) }, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) })
    const setCookie = res.headers.get('set-cookie')
    if (setCookie && !cookie) cookie = setCookie.split(';')[0]
    const body = (await res.json()) as unknown
    return {
      request: { method, path: `/api${path}`, headers, ...(opts.body !== undefined ? { body: opts.body } : {}) },
      response: { status: res.status, ...(setCookie ? { headers: { 'set-cookie': setCookie.replace(/zyk_session=[^;]*/, 'zyk_session=<token>') } } : {}), body },
    }
  }
  const bound = { 'x-zyklus-account': account }
  const login = await call('POST', '/auth/login', { body: { email: 'nam@example.test', password: 'ein-langes-passwort' } })
  const me = await call('GET', '/auth/me')
  const empty = await call('GET', '/state', { headers: bound })
  const first = await call('PUT', '/state', { headers: bound, body: { rev: 0, data: doc } })
  now += 60_000
  const conflict = await call('PUT', '/state', { headers: bound, body: { rev: 0, data: doc } })
  const pull = await call('GET', '/state', { headers: bound })
  const mismatch = await call('GET', '/state', { headers: { 'x-zyklus-account': `2:${created}` } })
  const outdated = await call('PUT', '/state', { body: { rev: 1, data: { ...doc, v: 1 } } })
  const noAccount = await call('PUT', '/state', { body: { rev: 1, data: doc } })
  const exported = await call('GET', '/account/export', { headers: bound })
  const logout = await call('POST', '/auth/logout', { body: {} })
  db.close()
  return { login, me, empty, first, conflict, pull, mismatch, outdated, noAccount, exported, logout }
}

const README = (dataKeys: string[]) => `# Wire formats (contract ${CONTRACT_VERSION})

Everything a native client sends to or receives from the API, and the two files it may write.
The examples next to this file come from the real store and the real server
(\`sync.json\`, \`backup.json\`, \`account-export.json\`, \`auth.json\`).

## Transport and session (non-browser clients)

- Base URL: \`<APP_ORIGIN>/api\`, in production \`${ORIGIN}/api\`. JSON in, JSON out.
- **Origin rule:** every POST and PUT must carry \`Origin: <APP_ORIGIN>\` exactly
  (\`${ORIGIN}\`) and \`Content-Type: application/json\`, otherwise 403 \`origin\` or
  400 \`content_type\`. A native client sets the header itself; GET needs neither.
- **Session cookie:** \`POST /auth/login {email, password}\` (also \`/auth/verify\` and
  \`/auth/reset\`) answers with \`Set-Cookie: zyk_session=<token>; Max-Age=34560000; Path=/api;
  HttpOnly; Secure; SameSite=Lax\`. Keep the token in the Keychain (iOS) or Keystore (Android),
  compute its **absolute expiry as time of receipt + Max-Age** (400 days), and send
  \`Cookie: zyk_session=<token>\` on every request until then. The cookie is never re-issued.
- Whether the session is valid is decided by the server: **30 days sliding**, extended by
  authenticated requests (at most once a day). After 30 days without use every route behind
  sign-in answers 401 \`unauthenticated\`: sign in again. \`GET /auth/me\` answers 200
  \`{ user: PublicUser | null }\`, never 401. \`POST /auth/logout\` ends the session.
- \`PublicUser\` = \`{ id, email, verified, createdAt, locale }\`.
- Sign-in needs a confirmed address (403 \`unverified\`); registration never signs in.
- Error bodies are \`{ error: <code>, message: <German fallback> }\`; show the client's own text
  for \`error\` (\`i18n\`: \`account.apiError.<code>\`).

## Account binding: \`X-Zyklus-Account\`

- The local data is bound to one account: \`owner = { origin, id, createdAt }\`. Store it **in the
  same file and the same write as the data**, together with \`rev\` (the server revision the
  data was last merged with). A binding kept apart from the data can be paired with another
  account's data.
- Once bound, send \`X-Zyklus-Account: <id>:<createdAt>\` on **every** request.
- On every route behind sign-in (\`/state\`, \`/social/*\`, \`/account/*\`,
  \`/auth/change-password\`, \`/auth/resend-verification\`) the server compares it with the session:
  a mismatch answers **409 \`account_mismatch\`** and nothing is read or written. React with
  \`GET /auth/me\` and adopt whoever the session belongs to.
- Adopting an account (after login, verify, reset, or a session check):
  - bound to the same owner (id **and** createdAt): keep the data;
  - bound to another owner, or the identity is unknown: put the local data aside (stash, one per
    owner, restorable only by that owner) and start clean for the new account;
  - not bound and no data: bind.
  A re-created account can get the id of a deleted one; \`createdAt\` tells them apart.
- Do not send account-scoped requests before the binding is established.

## Sync: \`GET /state\`, \`PUT /state\`

- \`GET /state\` -> 200 \`{ rev, data: SyncDoc | null, updatedAt }\`.
- \`PUT /state { rev, data }\` with optimistic concurrency: \`rev\` 0 creates the document, otherwise
  it must equal the stored revision. Answers:
  - 200 \`{ rev: rev + 1, updatedAt }\`
  - **409 \`conflict\`** \`{ rev, data, updatedAt }\` with the server copy: merge it in and retry
    with its \`rev\` (the web client tries 4 times). When the server has no document (any more) the
    conflict carries \`rev: 0, data: null\`: upload the local copy with \`rev: 0\`, do not merge.
  - 409 \`account_mismatch\` (see above)
  - **426 \`client_outdated\`**: the stored document is version 2 and the upload version 1. Ask the
    user to update the app; never retry blindly.
  - 400 \`rev\`, \`data\`, or \`account\` (a version 2 upload without \`X-Zyklus-Account\`)
  - 413 \`too_large\` (more than ${MAX_STATE_BYTES / 1024 / 1024} MB), 429 \`rate_limited\` (300 uploads per 15 minutes)
- Flow: pull, merge (with \`preferRemote\` while \`rev\` is 0, i.e. the first sync of this binding),
  apply, upload only if the merged document differs **canonically** from the server copy. After a
  local change upload with a short debounce (web: 1.5 s). Sync when the app comes to the
  foreground, when the network returns, and every 60 s in the foreground.

### SyncDoc version 2

\`{ v: 2, state, stamps, tombstones }\`: these four top-level keys, nothing else. **The set of keys
in \`state\` is fixed per contract version**; a client never adds keys of its own, and a new key
needs a new contract version. \`state\` holds exactly the data keys:

${dataKeys.map((k) => `\`${k}\``).join(', ')}

- Collections (an array of items, each identified by a field): ${Object.entries(COLLECTIONS)
  .map(([k, f]) => `\`${k}\` by \`${f}\``)
  .join(', ')}. Every other data key is a scalar (merged as a whole).
- **Missing fields:** JSON has no \`undefined\`: a member that is undefined is left out. A missing
  scalar is undefined (\`active\` missing = no running workout; \`profile\`/\`meso\` missing = not
  onboarded); a missing collection is an empty list. Documents of older versions lack later keys
  (\`mealPlan\`, \`shoppingChecked\`, \`recipes\` ...): treat them as missing, do not invent them.
- **Unknown fields inside items and scalar objects are preserved.** An item is merged and stored
  as a whole object, so a field written by a newer client survives an older one.
- **Legacy data:** version 1 documents from older web bundles are accepted and merged, and are
  written back as version 2. Plans and sessions of older versions carry German names without
  keys; show them through \`i18n/legacy.json\`, never rewrite them.
- **Stamps** (\`stamps\`): \`s:<key>\` for a scalar, \`i:<collection>:<id>\` for an item, milliseconds
  since the epoch, set on every local change by a **hybrid logical clock**: new stamp =
  \`max(now, previous stamp + 1)\`, for an item also \`max(…, its tombstone + 1)\`, so a change
  always beats the value it replaces, whatever the device clock says.
- **Tombstones** (\`tombstones\`): \`<collection>:<id>\` when an item is deleted, value
  \`max(now, item stamp + 1)\`. An item is dead while its tombstone is >= the newest stamp of the
  item on either side. Tombstones are never removed in this version.
- **Merge** (golden/sync.json): per scalar and per item the higher stamp wins. Equal stamps:
  a defined value beats undefined, else the larger **canonical JSON** string wins (object keys
  sorted by UTF-16 code units, arrays in order, undefined members dropped, undefined array slots
  as null, strings compared by UTF-16 code units). Equal zero stamps on the first sync of a
  binding (\`preferRemote\`): the server value wins if it has one. Order of items: \`sessions\` by
  \`startedAt\`, \`checkIns\`/\`weights\`/\`measurements\` by \`date\` (ties by id, code-unit
  comparison); every other collection in server order, then the local-only items in local
  order. The result must not depend on which side is local.
- **Meal booking unit:** logging a planned meal creates a booking id; its diary entries get
  ids \`mp:<slotId>:<booking>:<n>\` and \`planSlot\`/\`booking\`, the plan item gets \`booking\`
  (and \`logged: true\`); booking again replaces the slot's entries. Every merge ends with
  \`normalize\`: per \`planSlot\` only one booking survives (the plan item's booking, else the one
  with the newest entry stamp, ties: the larger booking id); dropped entries get tombstones.
  Entries added any other way never carry \`planSlot\`/\`booking\`.

## Local backup (\`backup.json\`)

The "download backup" file: the persisted store without the binding (\`owner\`, \`rev\`): the data
keys plus \`syncMeta\` (stamps and tombstones) and \`version\`. Restoring checks the whole file
first (the core keys of the oldest format with their types, every collection a list of objects
with their id field), takes only the data keys it contains (missing keys keep their current
value), **never takes \`syncMeta\` from the file**, and records the restored values as a local
change: restored items win on other devices, items deleted after the backup that are not in it
stay deleted.

## Account export (\`account-export.json\`)

\`GET /account/export\` -> \`{ exportedAt, account: PublicUser, consentAt, data: SyncDoc | null,
social: { friends, challenges, ... } }\`, sent as a download (\`Content-Disposition\`).

## Friends and challenges

Views are listed in \`fixtures/social\`. Routes take \`today=YYYY-MM-DD\`, the client's calendar
day; the server only accepts a day within two days of its own (UTC) day and uses its own day
otherwise.
`

/** wire/README.md and the example files. */
export async function wireFiles(dataKeys: string[]): Promise<Record<string, unknown>> {
  const doc = await exampleDevice()
  setClock(at(10))
  const x = await exchanges(doc)
  // the backup the same device would download: backupOf(store) = the data keys plus syncMeta
  const backup = { ...doc.state, syncMeta: { stamps: doc.stamps, tombstones: doc.tombstones } }
  return {
    'wire/README.md': README(dataKeys),
    'wire/sync.json': {
      note: 'Real exchanges with the server. The token is masked; the cookie header is sent on every request after login.',
      getEmpty: x.empty,
      putFirst: x.first,
      putConflict: x.conflict,
      get: x.pull,
      accountMismatch: x.mismatch,
      clientOutdated: x.outdated,
      missingAccountHeader: x.noAccount,
    },
    'wire/auth.json': { login: x.login, me: x.me, logout: x.logout },
    'wire/backup.json': wire(backup),
    'wire/account-export.json': x.exported.response.body,
  }
}
