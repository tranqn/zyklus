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
  // what this session wrote wins: a write that storage refused must not be undone by an older stored value
  const mine = session.get(key)
  if (mine !== undefined) return mine
  try {
    const v = localStorage.getItem(PREFIX + key)
    if (v === '1') return true
    if (v === '0') return false
  } catch {
    // storage missing or blocked
  }
  return defaultOpen
}

/** Also usable outside a component, for example to open a meal after a food was added to it. */
export function writeOpen(key: string, open: boolean) {
  session.set(key, open)
  try {
    localStorage.setItem(PREFIX + key, open ? '1' : '0')
  } catch {
    // a full or blocked storage keeps the old value: remove it, so a reload does not bring it back
    try {
      localStorage.removeItem(PREFIX + key)
    } catch {
      // kept for this session only
    }
  }
  for (const l of listeners) l()
}

/** Another tab wrote it: its value is the newer one, so this session's own value gives way. */
const onStorage = (e: StorageEvent) => {
  if (e.key?.startsWith(PREFIX)) session.delete(e.key.slice(PREFIX.length))
  else if (e.key === null) session.clear()
  for (const l of listeners) l()
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  if (listeners.size === 1) window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(cb)
    if (listeners.size === 0) window.removeEventListener('storage', onStorage)
  }
}

export function useRememberedOpen(key: string, defaultOpen = false): [boolean, (open: boolean) => void] {
  const snapshot = () => readOpen(key, defaultOpen)
  const open = useSyncExternalStore(subscribe, snapshot, snapshot)
  const set = useCallback((v: boolean) => writeOpen(key, v), [key])
  return [open, set]
}

/** The open state of several boxes at once (the grid needs all of them to lay the tiles out). */
export function useRememberedOpenAll(keys: string[]): boolean[] {
  const snapshot = () => keys.map((k) => (readOpen(k) ? '1' : '0')).join('')
  const bits = useSyncExternalStore(subscribe, snapshot, snapshot)
  return [...bits].map((b) => b === '1')
}
