import { useSyncExternalStore } from 'react'
import { ANIM_VERSION } from '../domain/animVersions'

const REDUCE = '(prefers-reduced-motion: reduce)'
const subscribeReduce = (cb: () => void) => {
  if (typeof matchMedia === 'undefined') return () => {}
  const mq = matchMedia(REDUCE)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}
const getReduce = () => typeof matchMedia !== 'undefined' && matchMedia(REDUCE).matches

/** Follows the system setting live, so switching "reduce motion" on stops a running loop. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReduce, getReduce, () => false)
}

const DARK = '(prefers-color-scheme: dark)'
const getDark = () => {
  const forced = document.documentElement.getAttribute('data-theme')
  if (forced === 'dark' || forced === 'light') return forced === 'dark'
  return typeof matchMedia !== 'undefined' && matchMedia(DARK).matches
}
const subscribeDark = (cb: () => void) => {
  const mo = new MutationObserver(cb)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  const mq = typeof matchMedia !== 'undefined' ? matchMedia(DARK) : null
  mq?.addEventListener('change', cb)
  return () => {
    mo.disconnect()
    mq?.removeEventListener('change', cb)
  }
}
/** The theme actually shown (forced light/dark or the system setting). */
export function useDarkTheme(): boolean {
  return useSyncExternalStore(subscribeDark, getDark, () => false)
}

/** URL of a pattern's Lottie file; the content hash makes every changed animation a new URL. */
export const animationUrl = (pattern: string) => `./anim/${pattern}.json?v=${ANIM_VERSION[pattern] ?? '0'}`
