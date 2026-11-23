// All movement patterns, keyed by the names src/domain/animations.ts maps exercises to.
// Strength and mobility live in separate files so they can be edited independently.
import { MOBILITY } from './patterns-mobility.mjs'
import { STRENGTH } from './patterns-strength.mjs'

export const PATTERNS = { ...STRENGTH, ...MOBILITY }
