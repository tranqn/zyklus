// Offline cache: app shell network-first, hashed assets and versioned animations cache-first.
const CACHE = 'zyklus-v4'
// sw.js stays the same across deploys, so old hashed chunks are pruned here instead of on activate:
// keep the newest entries (one deploy is about 20 chunks; the running version is always the newest)
const MAX_ASSETS = 60
async function pruneAssets(cache) {
  const assets = (await cache.keys()).filter((r) => new URL(r.url).pathname.includes('/assets/'))
  await Promise.all(assets.slice(0, Math.max(0, assets.length - MAX_ASSETS)).map((r) => cache.delete(r)))
}
/** keep only the newest version (?v=<hash>) of an animation */
async function pruneAnim(cache, keep) {
  const path = new URL(keep.url).pathname
  const old = (await cache.keys()).filter((r) => r.url !== keep.url && new URL(r.url).pathname === path)
  await Promise.all(old.map((r) => cache.delete(r)))
}
const isHtml = (res) => (res.headers.get('content-type') ?? '').includes('text/html')

/**
 * The entry bundle of the version that is being installed: the scripts, styles and modulepreloads
 * index.html points to. The page that registered this worker loaded them before the worker was
 * active, so they never passed through the fetch handler; without this, a first visit followed by
 * going offline could not start the app.
 */
async function entryAssets(html) {
  const urls = new Set()
  for (const m of html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)) urls.add(new URL(m[1], self.registration.scope).href)
  return [...urls]
}

/** The page chunks the entry bundle loads on demand: `import("./Plan-<hash>.js")` names them. */
async function lazyChunks(cache, entry) {
  const urls = new Set()
  for (const u of entry.filter((x) => x.endsWith('.js'))) {
    const hit = await cache.match(u)
    if (!hit) continue
    for (const m of (await hit.text()).matchAll(/["'`]\.\/([\w.-]+\.js)["'`]/g)) urls.add(new URL(m[1], u).href)
  }
  return [...urls].filter((u) => !entry.includes(u))
}

async function precache() {
  const cache = await caches.open(CACHE)
  await cache.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg'])
  // best effort: the shell above is what installing needs, a missing chunk only costs the offline start
  const res = await fetch('./index.html', { cache: 'reload' }).catch(() => undefined)
  if (!res?.ok) return
  const entry = await entryAssets(await res.text())
  await Promise.all(entry.map((u) => cache.add(u).catch(() => undefined)))
  // the pages are fetched by the app at idle time, which on a first visit can be before this worker
  // controls the page: then they never pass through the fetch handler, so they are cached here too
  await Promise.all((await lazyChunks(cache, entry)).map((u) => cache.add(u).catch(() => undefined)))
}

self.addEventListener('install', (e) => {
  e.waitUntil(precache())
  self.skipWaiting()
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))))
  self.clients.claim()
})
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  // account data and food search must never come from the cache
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/off/')) return
  const navigate = e.request.mode === 'navigate'

  // hashed chunks and versioned animations never change under the same URL
  const anim = url.pathname.includes('/anim/') && url.searchParams.has('v')
  if (url.pathname.includes('/assets/') || anim) {
    e.respondWith(
      // ignoreVary: the precache stored the file with a plain request, the page asks with an Origin header
      caches.match(e.request, { ignoreVary: true }).then(
        (hit) =>
          hit ||
          fetch(e.request).then((res) => {
            // the server answers a missing file with index.html and 200: never cache that
            if (res.ok && !isHtml(res)) {
              const copy = res.clone()
              caches.open(CACHE).then((c) => c.put(e.request, copy).then(() => (anim ? pruneAnim(c, e.request) : pruneAssets(c))))
            }
            return res
          }),
      ),
    )
    return
  }
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        // only navigations may be HTML; anything else that comes back as HTML is the SPA fallback
        if (res.ok && (navigate || !isHtml(res))) {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(e.request, copy))
        }
        return res
      })
      .catch(() =>
        caches.match(e.request).then((hit) => hit || (navigate ? caches.match('./index.html') : Response.error())),
      ),
  )
})
