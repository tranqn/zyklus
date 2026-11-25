import { existsSync, readdirSync, statSync } from 'node:fs'
import { CLIP_VERSION } from '../domain/clipVersions'

/*
 * The 3D clip files of the contract (anim3d/): binary, so they do not travel through buildContract
 * (text only). This module names them: contract path -> source file in public/anim3d, which the
 * export test copies byte for byte.
 */

export const CLIP_DIR = 'public/anim3d'
export const THEMES = ['light', 'dark'] as const
/** H.264 (Android), HEVC (iOS) and the poster image */
export const CLIP_SUFFIXES = ['.mp4', '.hevc.mp4', '.jpg'] as const
/** In the source directory but not a clip file (pattern -> hash for the web player). */
export const CLIP_DIR_EXTRAS = ['manifest.json']

/** Exact file names derived from `clips` (content/animations.json): every pattern x theme x suffix, sorted. */
export function clipFileNames(clips: Record<string, string> = CLIP_VERSION): string[] {
  return Object.keys(clips)
    .flatMap((pattern) => THEMES.flatMap((theme) => CLIP_SUFFIXES.map((suffix) => `${pattern}-${theme}${suffix}`)))
    .sort()
}

/** contract path (anim3d/<file>) -> source path (public/anim3d/<file>); throws if a source file is missing or empty. */
export function clipFiles(): Map<string, string> {
  const files = new Map<string, string>()
  for (const name of clipFileNames()) {
    const source = `${CLIP_DIR}/${name}`
    if (!existsSync(source) || statSync(source).size === 0) throw new Error(`3D clip missing or empty: ${source}`)
    files.set(`anim3d/${name}`, source)
  }
  return files
}

/** Files in the source directory that no clip of `clips` accounts for (and that are no known extra). */
export const unlistedClipFiles = (): string[] => {
  const known = new Set([...clipFileNames(), ...CLIP_DIR_EXTRAS])
  return readdirSync(CLIP_DIR).filter((f) => !known.has(f))
}
