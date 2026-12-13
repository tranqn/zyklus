import type { CSSProperties } from 'react'
import { ANIMATION } from '../domain/animations'
import { Icon } from './kit'

/**
 * A line icon from public/icons (24 x 24, stroke currentColor) drawn as a CSS mask, so it takes the text colour of its
 * parent and follows light and dark. Decorative: the name next to it (or the title of its box) is the label.
 */
function Mask({ src, size, style }: { src: string; size: number; style?: CSSProperties }) {
  const url = `url("${src}")`
  return (
    <span
      aria-hidden="true"
      data-icon={src}
      style={{ display: 'inline-block', flex: 'none', width: size, height: size, background: 'currentColor', WebkitMaskImage: url, maskImage: url, WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskSize: 'contain', maskSize: 'contain', WebkitMaskPosition: 'center', maskPosition: 'center', ...style }}
    />
  )
}

/** The icon of an exercise (through its animation pattern); custom exercises and ones without a pattern get a dumbbell. */
export function ExerciseIcon({ exerciseId, size = 24, style }: { exerciseId?: string; size?: number; style?: CSSProperties }) {
  const pattern = exerciseId ? ANIMATION[exerciseId] : undefined
  if (!pattern)
    return (
      <span aria-hidden="true" data-icon="dumbbell" style={{ display: 'inline-flex', flex: 'none', ...style }}>
        <Icon name="dumbbell" size={size} stroke={1.75} />
      </span>
    )
  return <Mask src={`./icons/exercise/${pattern}.svg`} size={size} style={style} />
}

/** The icons of the quick tiles on "Heute". */
export function HomeIcon({ name, size = 24 }: { name: 'weight' | 'mobility' | 'cardio' | 'move' | 'history'; size?: number }) {
  return <Mask src={`./icons/home/${name}.svg`} size={size} />
}
