import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { canRefract } from './lib/glass'
import { applyPalette, BAR_COLOR, currentPalette, storedPalette } from './ui/palette'

try {
  const theme = localStorage.getItem('zyklus-theme')
  if (theme === 'light' || theme === 'dark') document.documentElement.setAttribute('data-theme', theme)
} catch {
  /* storage blocked */
}
applyPalette(storedPalette(), false)

// the browser bar / status area follows the theme the app shows: a forced light or dark theme must not leave the
// system-scheme colour of index.html (dark bar above a light page, or the other way round)
{
  const bars = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')]
  // the two metas carry media queries for the light and the dark system scheme (index.html order)
  const sync = () => {
    const forced = document.documentElement.getAttribute('data-theme')
    const color = BAR_COLOR[currentPalette()]
    bars.forEach((m) => {
      const mode = forced === 'light' || forced === 'dark' ? forced : (m.media.includes('dark') ? 'dark' : 'light')
      m.content = color[mode]
    })
  }
  sync()
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-palette'] })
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
