/**
 * 3D exercise clips (pilot, rendered with Blender by tools/anim3d). An exercise listed here plays
 * public/anim3d/<clip>-<light|dark>.mp4 instead of its Lottie animation when the device has the
 * test switch on (Settings). Everything else keeps the 2D animation.
 */
export const CLIPS: Record<string, string> = {
  'kniebeuge-lh': 'squat',
  'rdl-lh': 'hinge',
  'bankdruecken-lh': 'bench_press',
  klimmzuege: 'pullup',
  liegestuetze: 'push_up',
}

const KEY = 'zyklus-3d'

export function clipsEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function setClipsEnabled(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    // storage blocked: the switch simply does not stick
  }
}
