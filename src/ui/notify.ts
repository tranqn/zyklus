type Listener = (msg: string) => void
const listeners = new Set<Listener>()

/** Short status message at the top of the screen (rendered by ToastHost). */
export function toast(msg: string): void {
  listeners.forEach((l) => l(msg))
  announce(msg)
}

/**
 * Screen readers get the toast through a live region of its own. The visible toast sits in the app
 * root, which a modal sheet hides from assistive technology while it is open, so it would stay
 * silent exactly when a sheet shows a confirmation. A node added to <body> after the sheet opened
 * is not hidden; it is created per message and the text is set a moment later so it is announced.
 */
function announce(msg: string): void {
  // no DOM yet (or none at all, as in the sync tests): the visible toast is all there is
  if (typeof document === 'undefined' || !document.body) return
  const region = document.createElement('div')
  region.setAttribute('role', 'status')
  region.className = 'sr-only'
  document.body.appendChild(region)
  // a sheet that opens right after the toast (a challenge was created, its sheet follows) hides every
  // node that was in <body> before it, this one included: take that back
  const keep = new MutationObserver(() => region.removeAttribute('aria-hidden'))
  keep.observe(region, { attributes: true, attributeFilter: ['aria-hidden'] })
  window.setTimeout(() => (region.textContent = msg), 60)
  window.setTimeout(() => (keep.disconnect(), region.remove()), 5000)
}

export function onToast(l: Listener): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function confirmAction(msg: string): boolean {
  return window.confirm(msg)
}
