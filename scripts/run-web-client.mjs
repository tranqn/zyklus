// Launcher for scripts/web-client.ts: the app's sources import each other without file extensions,
// which plain Node cannot resolve, so Vite (already a dev dependency) loads the TypeScript.
// Usage: pnpm web-client <command> [args] [options]   (see the header of web-client.ts)
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

// the contract and the app compute days in Europe/Berlin
process.env.TZ = process.env.WEB_CLIENT_TZ ?? 'Europe/Berlin'

const root = fileURLToPath(new URL('..', import.meta.url))
const vite = await createServer({
  root,
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
})
let code = 2
try {
  const { main } = await vite.ssrLoadModule('/scripts/web-client.ts')
  code = await main(process.argv.slice(2))
} finally {
  await vite.close()
}
// the engine may still hold timers (push debounce, poll interval)
process.exit(code)
