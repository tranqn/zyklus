/**
 * public/sw.js in a sandbox: fake caches, fetch and worker scope, the real script. Covers the two
 * rules an installed PWA depends on: the offline shell is only replaced together with the bundle
 * it starts, and a fetched clip is served even if it cannot be stored.
 */
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

const ORIGIN = 'https://app.example.test'
const SCOPE = `${ORIGIN}/`
const SOURCE = readFileSync(new URL('../../../public/sw.js', import.meta.url), 'utf8')
const HTML = '<script type="module" src="/assets/index-abc.js"></script><link rel="stylesheet" href="/assets/index-abc.css">'

type Handler = (e: Record<string, unknown>) => void
type Serve = (url: string) => Response | Promise<Response>

class FakeCache {
  fetch: (url: string) => Promise<Response>
  constructor(fetch: (url: string) => Promise<Response>) {
    this.fetch = fetch
  }
  entries = new Map<string, Response>()
  failPut = false
  async put(req: string | Request, res: Response) {
    if (this.failPut) throw new DOMException('quota', 'QuotaExceededError')
    this.entries.set(new URL(typeof req === 'string' ? req : req.url, SCOPE).href, res)
  }
  async add(req: string) {
    const res = await this.fetch(new URL(req, SCOPE).href)
    if (!res.ok) throw new TypeError('bad status')
    await this.put(req, res)
  }
  async addAll(reqs: string[]) {
    for (const r of reqs) await this.add(r)
  }
  async match(req: string | Request) {
    return this.entries.get(new URL(typeof req === 'string' ? req : req.url, SCOPE).href)?.clone()
  }
  async keys() {
    return [...this.entries.keys()].map((u) => new Request(u))
  }
  async delete(req: Request) {
    return this.entries.delete(req.url)
  }
}

function worker(serve: Serve, caches: Record<string, FakeCache> = {}) {
  const handlers: Record<string, Handler> = {}
  const fetch = async (input: string | Request) => serve(new URL(typeof input === 'string' ? input : input.url, SCOPE).href)
  const storage = {
    open: async (name: string) => (caches[name] ??= new FakeCache(fetch)),
    keys: async () => Object.keys(caches),
    delete: async (name: string) => delete caches[name],
    match: async (req: string | Request) => {
      for (const c of Object.values(caches)) {
        const hit = await c.match(req)
        if (hit) return hit
      }
    },
  }
  const self = {
    addEventListener: (type: string, fn: Handler) => (handlers[type] = fn),
    registration: { scope: SCOPE },
    skipWaiting() {},
    clients: { claim() {} },
  }
  runInNewContext(SOURCE, { self, caches: storage, fetch, location: { origin: ORIGIN }, URL, Request, Response, Promise })
  return {
    caches,
    install() {
      let done: Promise<unknown> = Promise.resolve()
      handlers.install({ waitUntil: (p: Promise<unknown>) => (done = p) })
      return done
    },
    fetch(url: string, headers: Record<string, string> = {}) {
      let out: Promise<Response> | undefined
      handlers.fetch({ request: new Request(url, { headers }), respondWith: (p: Promise<Response>) => (out = p) })
      return out
    },
  }
}

const js = () => new Response('import("./Plan-x.js")', { headers: { 'content-type': 'text/javascript' } })
const html = () => new Response(HTML, { headers: { 'content-type': 'text/html' } })
const site =
  (broken: Record<string, () => Response | never> = {}): Serve =>
  (url) => {
    const path = new URL(url).pathname
    if (broken[path]) return broken[path]()
    if (path === '/' || path === '/index.html') return html()
    if (path.endsWith('.js')) return js()
    return new Response('x', { headers: { 'content-type': 'text/plain' } })
  }

describe('service worker: install', () => {
  it('caches the shell together with its entry bundle', async () => {
    const w = worker(site())
    await w.install()
    const cached = [...w.caches['zyklus-v4'].entries.keys()]
    expect(cached).toEqual(expect.arrayContaining([`${ORIGIN}/index.html`, `${ORIGIN}/assets/index-abc.js`, `${ORIGIN}/assets/index-abc.css`, `${ORIGIN}/assets/Plan-x.js`]))
  })

  it('fails when an entry file cannot be fetched, so the working worker and its cache stay', async () => {
    const w = worker(
      site({
        '/assets/index-abc.js': () => {
          throw new TypeError('Failed to fetch')
        },
      }),
    )
    await expect(w.install()).rejects.toBeTruthy()
    expect(w.caches['zyklus-v4']?.entries.has(`${ORIGIN}/index.html`) ?? false).toBe(false)
  })

  it('fails when an entry file comes back as the HTML fallback', async () => {
    const w = worker(site({ '/assets/index-abc.css': html }))
    await expect(w.install()).rejects.toBeTruthy()
    expect(w.caches['zyklus-v4']?.entries.has(`${ORIGIN}/index.html`) ?? false).toBe(false)
  })

  it('keeps the shell without the redirect when the host redirects /index.html to /', async () => {
    // a redirected response cannot answer a navigation, so an offline start would fail
    const redirected = () => {
      const res = html()
      Object.defineProperty(res, 'redirected', { value: true })
      return res
    }
    const w = worker(site({ '/index.html': redirected }))
    await w.install()
    for (const path of ['/', '/index.html']) {
      const kept = w.caches['zyklus-v4'].entries.get(`${ORIGIN}${path}`)!
      expect(kept.redirected, path).toBe(false)
      expect(await kept.clone().text(), path).toBe(HTML)
      expect(kept.headers.get('content-type'), path).toBe('text/html')
    }
  })

  it('a missing lazy chunk only costs that chunk', async () => {
    const w = worker(site({ '/assets/Plan-x.js': () => new Response('', { status: 404 }) }))
    await w.install()
    expect(w.caches['zyklus-v4'].entries.has(`${ORIGIN}/index.html`)).toBe(true)
  })
})

describe('service worker: clips', () => {
  const clip = `${ORIGIN}/anim3d/squat.mp4?v=1`
  const video = () => new Response(new Uint8Array([1, 2, 3, 4, 5]), { headers: { 'content-type': 'video/mp4' } })

  it('serves a fetched clip when the cache cannot store it', async () => {
    const caches = { 'zyklus-v4': new FakeCache(async () => video()) }
    caches['zyklus-v4'].failPut = true
    const w = worker(() => video(), caches)
    const res = await w.fetch(clip)!
    expect(res.status).toBe(200)
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4, 5]))
  })

  it('answers a byte range when the cache cannot store the clip', async () => {
    const caches = { 'zyklus-v4': new FakeCache(async () => video()) }
    caches['zyklus-v4'].failPut = true
    const w = worker(() => video(), caches)
    const res = await w.fetch(clip, { range: 'bytes=1-2' })!
    expect(res.status).toBe(206)
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([2, 3]))
  })
})
