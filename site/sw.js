// Offline cache: app shell network-first, hashed assets and versioned animations and clips cache-first.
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
 * Versioned 3D clips (anim3d/<clip>.mp4?v=<hash>, posters too). Safari asks for a <video> in byte
 * ranges, and a 206 answer cannot be stored, so the whole file is fetched once without a range,
 * kept under its URL, and every range is cut from it (clips are well under 100 KB). Seen once, a
 * clip plays offline in every browser.
 */
async function clipResponse(req) {
  const cache = await caches.open(CACHE)
  let res = await cache.match(req.url, { ignoreVary: true })
  if (!res) {
    let full
    try {
      full = await fetch(req.url, { credentials: 'same-origin' })
    } catch {
      return Response.error()
    }
    // a missing file (the server may answer with index.html and 200) goes to the page as it is
    if (full.status !== 200 || isHtml(full)) return full
    // best effort: a full storage only costs the offline copy, the clip still plays
    try {
      await cache.put(req.url, full.clone())
      await pruneAnim(cache, new Request(req.url))
    } catch {
      /* not stored */
    }
    res = full
  }
  const range = req.headers.get('range')
  return range ? cutRange(res, range) : res
}

async function cutRange(res, header) {
  // one range only; anything else may be ignored (RFC 9110), so the whole file answers it
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!m || (m[1] === '' && m[2] === '')) return res
  const body = await res.arrayBuffer()
  const size = body.byteLength
  // "bytes=a-b", "bytes=a-" (to the end) or "bytes=-n" (the last n bytes)
  const start = m[1] !== '' ? Number(m[1]) : Math.max(0, size - Number(m[2]))
  const end = Math.min(m[1] !== '' && m[2] !== '' ? Number(m[2]) : size - 1, size - 1)
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
  return new Response(body.slice(start, end + 1), {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': res.headers.get('content-type') ?? 'video/mp4',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  })
}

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

/** A file installing needs: fetched fresh, and the SPA fallback (index.html for a missing file) refused. */
async function required(url, html = false) {
  const res = await fetch(url, { cache: 'reload' })
  if (!res.ok || isHtml(res) !== html) throw new Error(`precache: ${url} ${res.status}`)
  return res
}

/**
 * A response that followed a redirect cannot answer a navigation (its redirect mode is manual), so
 * an offline start from it would fail. Hosts that canonicalise /index.html to / answer the shell
 * that way: the copy that is kept is rebuilt from the body, without the redirect.
 */
async function unredirected(res) {
  if (!res.redirected) return res
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers })
}

async function precache() {
  const cache = await caches.open(CACHE)
  // The shell and the entry bundle it points to are installed together or not at all: everything
  // is fetched first and only then written, the HTML last. If any of it fails, installing fails,
  // and the working worker keeps its cache (activate would delete the old one).
  const shell = await unredirected(await required('./index.html', true))
  const entry = await entryAssets(await shell.clone().text())
  const files = await Promise.all(entry.map(async (u) => [u, await required(u)]))
  for (const [u, res] of files) await cache.put(u, res)
  await cache.put('./', shell.clone())
  await cache.put('./index.html', shell)
  // best effort from here: the app starts without them, a missing one only costs that file offline
  await Promise.all(['./manifest.webmanifest', './icon.svg'].map((u) => required(u).then((res) => cache.put(u, res)).catch(() => undefined)))
  // the pages are fetched by the app at idle time, which on a first visit can be before this worker
  // controls the page: then they never pass through the fetch handler, so they are cached here too
  await Promise.all((await lazyChunks(cache, entry)).map((u) => required(u).then((res) => cache.put(u, res)).catch(() => undefined)))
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

  if (url.pathname.includes('/anim3d/') && url.searchParams.has('v')) {
    e.respondWith(clipResponse(e.request))
    return
  }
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
              caches
                .open(CACHE)
                .then((c) => c.put(e.request, copy).then(() => (anim ? pruneAnim(c, e.request) : pruneAssets(c))))
                .catch(() => undefined)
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
          caches
            .open(CACHE)
            .then((c) => c.put(e.request, copy))
            .catch(() => undefined)
        }
        return res
      })
      .catch(() =>
        caches.match(e.request).then((hit) => hit || (navigate ? caches.match('./index.html') : Response.error())),
      ),
  )
})
