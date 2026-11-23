import { CLIP_VERSION } from './clipVersions'

/**
 * 3D exercise clips (Blender, tools/anim3d). Clips share the pattern names of the 2D animations
 * (domain/animations.ts); a pattern with a clip plays public/anim3d/<pattern>-<light|dark>.mp4,
 * every other pattern keeps its Lottie animation.
 */
export const hasClip = (pattern: string | undefined): pattern is string => !!pattern && pattern in CLIP_VERSION

export const clipBase = (pattern: string, dark: boolean) => `./anim3d/${pattern}-${dark ? 'dark' : 'light'}`

export const clipVersion = (pattern: string) => CLIP_VERSION[pattern] ?? '0'
