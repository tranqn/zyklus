import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { canRefract } from './lib/glass'

try {
  const theme = localStorage.getItem('zyklus-theme')
  if (theme === 'light' || theme === 'dark') document.documentElement.setAttribute('data-theme', theme)
} catch {
  /* storage blocked */
}

// the browser bar / status area follows the theme the app shows: a forced light or dark theme must not leave the
// system-scheme colour of index.html (dark bar above a light page, or the other way round)
{
  const bars = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')]
  const own = bars.map((m) => m.content)
  const COLOR = { light: '#edf6f5', dark: '#070b15' }
  const sync = () => {
    const forced = document.documentElement.getAttribute('data-theme')
    bars.forEach((m, i) => (m.content = forced === 'light' || forced === 'dark' ? COLOR[forced] : own[i]))
  }
  sync()
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
}

// the LiquidButton noise refraction only where backdrop-filter: url() renders (Chromium)
if (canRefract()) document.documentElement.setAttribute('data-refract', 'on')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined)
  })
}
