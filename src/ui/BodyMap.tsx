import type { KeyboardEvent, SVGProps } from 'react'
import type { Muscle } from '../domain/types'
import { BACK, BODYMAP_LAYOUT as L, FRONT, MIRROR, SILHOUETTE, type Part } from '../domain/bodymap'

function Shapes({ shape, ...rest }: { shape: Part } & SVGProps<SVGPathElement>) {
  return (
    <>
      {shape.centre?.map((d) => <path key={d} d={d} {...rest} />)}
      {shape.side?.map((d) => <path key={d} d={d} {...rest} />)}
      {shape.side?.map((d) => <path key={`m${d}`} d={d} transform={MIRROR} {...rest} />)}
    </>
  )
}

function Figure({ muscles, x, caption, fill, label, selected, onSelect }: { muscles: Partial<Record<Muscle, Part>>; x: number; caption: string } & Omit<Props, 'front' | 'back' | 'title'>) {
  const key = (m: Muscle) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSelect(m)
    }
  }
  return (
    <g transform={`translate(${x} 0)`}>
      <ellipse cx={L.head.cx} cy={L.head.cy} rx={L.head.rx} ry={L.head.ry} fill="var(--surface-2)" />
      <Shapes shape={SILHOUETTE} fill="var(--surface-2)" />
      {(Object.entries(muscles) as [Muscle, Part][]).map(([m, part]) => (
        <g key={m} role="button" tabIndex={0} aria-label={label(m)} aria-pressed={selected === m} className="bm-muscle" onClick={() => onSelect(m)} onKeyDown={key(m)}>
          <Shapes shape={part} fill={fill(m)} stroke={selected === m ? 'var(--text)' : 'var(--surface)'} strokeWidth={selected === m ? 1.2 : 0.6} strokeLinejoin="round" />
        </g>
      ))}
      {muscles.bauch && <path d={L.absLines} stroke="var(--surface)" strokeWidth="0.6" fill="none" pointerEvents="none" />}
      <text x={L.caption.x} y={L.caption.y} textAnchor="middle" fontSize={L.caption.fontSize} fill="var(--muted)">
        {caption}
      </text>
    </g>
  )
}

interface Props {
  fill: (m: Muscle) => string
  label: (m: Muscle) => string
  selected?: Muscle
  onSelect: (m: Muscle) => void
  front: string
  back: string
  title: string
}

/** Tappable front/back muscle figure; colors come from the caller. */
export function BodyMap({ front, back, title, ...rest }: Props) {
  return (
    <svg className="bodymap" viewBox={L.viewBox} role="group" aria-label={title}>
      <Figure muscles={FRONT} x={L.views.front.x} caption={front} {...rest} />
      <Figure muscles={BACK} x={L.views.back.x} caption={back} {...rest} />
    </svg>
  )
}
