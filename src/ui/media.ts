import { useEffect, useState, useSyncExternalStore } from 'react'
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

/** A touch screen as the main pointer: focusing a text field opens the on-screen keyboard there. */
export const isCoarsePointer = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

/**
 * Where the visible part of the page is while the on-screen keyboard is up: `bottom` is the gap between the bottom of
 * the layout viewport and the bottom of the visual viewport (the keyboard's height on iOS, where the layout viewport
 * does not shrink), `height` the visible height. null while nothing is covered.
 */
export function useKeyboardBox(): { bottom: number; height: number } | null {
  const [box, setBox] = useState<{ bottom: number; height: number } | null>(null)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      const bottom = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
      // a keyboard covers a good part of the screen and does not zoom; a small gap or a pinch zoom is not a keyboard
      const next = bottom > 100 && Math.abs(vv.scale - 1) < 0.05 ? { bottom, height: Math.round(vv.height) } : null
      setBox((prev) => (prev?.bottom === next?.bottom && prev?.height === next?.height ? prev : next))
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
  return box
}
