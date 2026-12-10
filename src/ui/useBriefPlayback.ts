import { useEffect, useState } from 'react'

/**
 * True for the first few seconds after the page becomes visible, then false (WCAG 2.2.2: moving content that starts
 * by itself and lasts more than 5 seconds needs a way to stop it). It turns true again when the tab becomes visible
 * again; a new mount (back on "Heute") starts a new round. Reduced motion is the caller's business: it plays nothing.
 */
export function useBriefPlayback(ms = 5000): boolean {
  const [active, setActive] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden')
  useEffect(() => {
    let timer: number | undefined
    const arm = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setActive(false), ms)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        window.clearTimeout(timer)
        setActive(false)
      } else {
        setActive(true)
        arm()
      }
    }
    if (document.visibilityState !== 'hidden') arm()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [ms])
  return active
}
