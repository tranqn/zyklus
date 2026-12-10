import { useCallback, useSyncExternalStore } from 'react'

/**
 * Whether a collapsible box is open, remembered per box on this device (localStorage "zyklus-open:<key>").
 * A private window or blocked storage must not break the box: reading falls back to the value of this session,
 * then to the default, and writing never throws.
 */
const PREFIX = 'zyklus-open:'
const session = new Map<string, boolean>()
const listeners = new Set<() => void>()

export function readOpen(key: string, defaultOpen = false): boolean {
  try {
    const v = localStorage.getItem(PREFIX + key)
    if (v === '1') return true
    if (v === '0') return false
  } catch {
    // storage missing or blocked: use what this session knows
  }
  return session.get(key) ?? defaultOpen
}

/** Also usable outside a component, for example to open a meal after a food was added to it. */
export function writeOpen(key: string, open: boolean) {
  session.set(key, open)
  try {
    localStorage.setItem(PREFIX + key, open ? '1' : '0')
  } catch {
    // kept for this session only
  }
  for (const l of listeners) l()
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  // another tab changed it
  window.addEventListener('storage', cb)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', cb)
  }
}

export function useRememberedOpen(key: string, defaultOpen = false): [boolean, (open: boolean) => void] {
  const snapshot = () => readOpen(key, defaultOpen)
  const open = useSyncExternalStore(subscribe, snapshot, snapshot)
  const set = useCallback((v: boolean) => writeOpen(key, v), [key])
  return [open, set]
}
