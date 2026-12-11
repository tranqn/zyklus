import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { animationUrl, useDarkTheme, useReducedMotion } from './media'
import { ANIMATION } from '../domain/animations'
import { clipBase, clipVersion, hasClip } from '../domain/clips'
import { ANIM_VERSION } from '../domain/animVersions'
import { Icon } from './kit'
import { useT } from '../i18n'
import { Button } from '@/components/ui/button'

type Player = { play(): void; pause(): void; destroy(): void }

/** Looping Lottie animation of an exercise (by id) or of a pattern directly (mobility moves),
 * loaded only when it is shown. `bare` (the crystal ball) has no controls of its own: the caller decides through `still`
 * whether it moves (also under reduced motion), and hears through `onBlocked` that the browser declined autoplay. */
export function ExerciseAnimation(props: { exerciseId?: string; pattern?: string; label: string; size?: number; bare?: boolean; still?: boolean; onBlocked?: () => void }) {
  const pattern = props.pattern ?? (props.exerciseId ? ANIMATION[props.exerciseId] : undefined)
  // a clip that fails to load falls back to the 2D animation of the same pattern; patterns that
  // only have a clip (cardio, some mobility moves) keep its still poster instead
  const [clipFailed, setClipFailed] = useState<string | null>(null)
  if (hasClip(pattern) && clipFailed !== pattern) return <ExerciseClip key={pattern} clip={pattern} label={props.label} size={props.size} bare={props.bare} still={props.still} onError={() => setClipFailed(pattern)} onBlocked={props.onBlocked} />
  if (hasClip(pattern) && !(pattern in ANIM_VERSION)) return <ClipPoster key={pattern} clip={pattern} label={props.label} size={props.size} bare={props.bare} />
  return <LottieAnimation exerciseId={props.exerciseId} pattern={props.pattern} label={props.label} size={props.size} bare={props.bare} still={props.still} />
}

/** The box the player shows when there is nothing to show. */
function Unavailable({ size = 320, bare }: { size?: number; bare?: boolean }) {
  const { t } = useT()
  // in the crystal ball there is nothing to say: an empty glass, hidden from screen readers
  if (bare) return <span aria-hidden="true" data-state="failed" style={{ display: 'block', width: '100%', aspectRatio: '1' }} />
  return (
    <Frame bare={bare} size={size}>
      <div
        role="img"
        aria-label={t('shell.anim.unavailable')}
        data-state="failed"
        style={{ width: '100%', aspectRatio: '1', background: 'var(--surface-2)', borderRadius: 16, display: 'grid', placeItems: 'center' }}
      >
        <span className="text-sm text-muted-foreground px-6 text-center">{t('shell.anim.unavailable')}</span>
      </div>
    </Frame>
  )
}

/** The still poster of a clip that cannot play here and has no 2D animation. */
function ClipPoster({ clip, label, size = 320, bare }: { clip: string; label: string; size?: number; bare?: boolean }) {
  const { t } = useT()
  const dark = useDarkTheme()
  const src = `${clipBase(clip, dark)}.jpg?v=${clipVersion(clip)}`
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (failedSrc === src) return <Unavailable size={size} bare={bare} />
  return (
    <Frame bare={bare} size={size}>
      <img
        src={src}
        alt={bare ? '' : t('shell.anim.label', { name: label })}
        data-state="poster"
        onError={() => setFailedSrc(src)}
        style={{ width: '100%', aspectRatio: '1', borderRadius: bare ? 0 : 16, display: 'block', objectFit: 'cover' }}
      />
    </Frame>
  )
}

/** A figure that fills its parent with no margin or rounded corners: the crystal ball on "Heute" clips it itself. */
const BARE_FRAME = { display: 'block', position: 'relative', width: '100%', height: '100%' } as const

/** The box around a player. `bare` uses spans only, because the crystal ball puts it inside a button or a link. */
function Frame({ bare, size, children }: { bare?: boolean; size: number; children: ReactNode }) {
  if (bare) return <span style={BARE_FRAME}>{children}</span>
  return <figure style={{ margin: '0 auto', position: 'relative', width: '100%', maxWidth: size }}>{children}</figure>
}

/**
 * The looping <video> of a 3D clip: HEVC where supported, else H.264, the poster of the shown theme (it stays
 * when `playing` is false, e.g. for reduced motion), and the watchdog for a source that never loads. Shared by the
 * exercise player and the crystal ball. A browser that declines autoplay reports it through `onBlocked`.
 */
export function ClipVideo({ clip, label, playing, onError, onBlocked, decorative, style }: { clip: string; label: string; playing: boolean; onError: () => void; onBlocked?: () => void; decorative?: boolean; style?: CSSProperties }) {
  const { t } = useT()
  const dark = useDarkTheme()
  const video = useRef<HTMLVideoElement>(null)
  const blocked = useRef(onBlocked)
  useEffect(() => {
    blocked.current = onBlocked
  })
  useEffect(() => {
    const v = video.current
    if (!v) return
    if (playing)
      v.play().catch((e: unknown) => {
        // the browser declined autoplay: show Play, so the next tap (a user gesture) starts it.
        // An AbortError only means a pause or a new source came first.
        if (e instanceof DOMException && e.name === 'NotAllowedError') blocked.current?.()
      })
    else v.pause()
  }, [playing, dark, clip])
  const base = clipBase(clip, dark)
  // WebKit does not always fire `error` at a failed <source>: a video that is left without any
  // source to load (NETWORK_NO_SOURCE, nothing loaded) counts as failed too. Seen twice in a row,
  // so the moment the resource selection starts (it passes through that state) does not count.
  const failed = useRef(onError)
  useEffect(() => {
    failed.current = onError
  })
  useEffect(() => {
    const el = video.current
    if (!el) return
    let seen = 0
    const id = window.setInterval(() => {
      if (el.readyState > 0) return window.clearInterval(id)
      seen = el.networkState === HTMLMediaElement.NETWORK_NO_SOURCE ? seen + 1 : 0
      if (seen >= 2) {
        window.clearInterval(id)
        failed.current()
      }
    }, 500)
    return () => window.clearInterval(id)
  }, [base])
  const v = `?v=${clipVersion(clip)}`
  return (
    <video
      key={base}
      ref={video}
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': t('shell.anim.label', { name: label }) })}
      data-state={playing ? 'playing' : 'paused'}
      muted
      loop
      playsInline
      autoPlay={playing}
      preload="auto"
      poster={`${base}.jpg${v}`}
      // only an error of the video itself: React passes the `error` of a <source> on to its <video> (in React every
      // event but scroll propagates), and Chrome fires one at the HEVC source it skips because it cannot play the type
      onError={(e) => {
        if (e.target === e.currentTarget) onError()
      }}
      style={{ width: '100%', aspectRatio: '1', borderRadius: 16, display: 'block', objectFit: 'cover', ...style }}
    >
      <source src={`${base}.hevc.mp4${v}`} type='video/mp4; codecs="hvc1"' />
      <source src={`${base}.mp4${v}`} type="video/mp4" onError={onError} />
    </video>
  )
}

/** Looping 3D clip with a poster for reduced motion, and a play/pause button (none when `bare`). */
function ExerciseClip({ clip, label, size = 320, bare, still, onError, onBlocked }: { clip: string; label: string; size?: number; bare?: boolean; still?: boolean; onError: () => void; onBlocked?: () => void }) {
  const { t } = useT()
  const reduce = useReducedMotion()
  // null = follow the system setting; per clip, so a choice does not carry over to the next one
  const [choice, setChoice] = useState<{ clip: string; playing: boolean } | null>(null)
  // `still` holds the clip on its current frame; `bare` (the crystal ball) is driven by `still` alone
  const playing = !still && (bare || (choice && choice.clip === clip ? choice.playing : !reduce))
  return (
    <Frame bare={bare} size={size}>
      <ClipVideo
        clip={clip}
        label={label}
        playing={playing}
        onError={onError}
        onBlocked={() => {
          setChoice({ clip, playing: false })
          onBlocked?.()
        }}
        decorative={bare}
        style={bare ? { borderRadius: 0 } : undefined}
      />
      {!bare && (
        <Button
          variant="secondary"
          size="icon"
          style={{ position: 'absolute', right: 8, bottom: 8, background: 'var(--surface)' }}
          aria-label={playing ? t('shell.anim.pause') : t('shell.anim.play')}
          onClick={() => setChoice({ clip, playing: !playing })}
        >
          <Icon name={playing ? 'pause' : 'play'} size={18} />
        </Button>
      )}
    </Frame>
  )
}

function LottieAnimation({ exerciseId, pattern: direct, label, size = 320, bare, still }: { exerciseId?: string; pattern?: string; label: string; size?: number; bare?: boolean; still?: boolean }) {
  const pattern = direct ?? (exerciseId ? ANIMATION[exerciseId] : undefined)
  const { t } = useT()
  const box = useRef<HTMLDivElement>(null)
  const player = useRef<Player | null>(null)
  const reduce = useReducedMotion()
  // null = follow the system setting; true/false once the user pressed play or pause
  const [choice, setChoice] = useState<{ pattern: string; playing: boolean } | null>(null)
  const playing = !still && (bare || (choice && choice.pattern === pattern ? choice.playing : !reduce))
  const playingRef = useRef(playing)
  useEffect(() => {
    playingRef.current = playing
  })
  // remembered per pattern, so a failed animation does not hide the next one
  const [failedFor, setFailedFor] = useState<string | null>(null)
  const failed = failedFor === pattern

  useEffect(() => {
    if (!pattern || !box.current) return
    let cancelled = false
    const el = box.current
    ;(async () => {
      try {
        const [{ default: lottie }, data] = await Promise.all([
          import('lottie-web/build/player/lottie_light'),
          fetch(animationUrl(pattern)).then((r) => {
            // a missing file can come back as the app's index.html with status 200
            if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) throw new Error(`HTTP ${r.status} ${r.headers.get('content-type')}`)
            return r.json()
          }),
        ])
        if (cancelled) return
        player.current = lottie.loadAnimation({ container: el, renderer: 'svg', loop: true, autoplay: playingRef.current, animationData: data }) as unknown as Player
        setFailedFor(null)
      } catch (e) {
        console.warn('[animation]', pattern, e)
        if (!cancelled) setFailedFor(pattern)
      }
    })()
    return () => {
      cancelled = true
      player.current?.destroy()
      player.current = null
    }
  }, [pattern])

  useEffect(() => {
    if (playing) player.current?.play()
    else player.current?.pause()
  })

  if (!pattern) return null
  return (
    <Frame bare={bare} size={size}>
      {bare ? (
        <span ref={box} aria-hidden="true" data-state={failed ? 'failed' : playing ? 'playing' : 'paused'} style={{ display: 'block', width: '100%', aspectRatio: '1', background: failed ? undefined : 'var(--surface-2)' }} />
      ) : (
        <div
          ref={box}
          role="img"
          aria-label={failed ? t('shell.anim.unavailable') : t('shell.anim.label', { name: label })}
          data-state={failed ? 'failed' : playing ? 'playing' : 'paused'}
          style={{ width: '100%', aspectRatio: '1', background: 'var(--surface-2)', borderRadius: 16, display: failed ? 'grid' : undefined, placeItems: 'center' }}
        >
          {failed && <span className="text-sm text-muted-foreground px-6 text-center">{t('shell.anim.unavailable')}</span>}
        </div>
      )}
      {!failed && !bare && (
        <Button
          variant="secondary"
          size="icon"
          style={{ position: 'absolute', right: 8, bottom: 8, background: 'var(--surface)' }}
          aria-label={playing ? t('shell.anim.pause') : t('shell.anim.play')}
          onClick={() => setChoice({ pattern, playing: !playing })}
        >
          <Icon name={playing ? 'pause' : 'play'} size={18} />
        </Button>
      )}
    </Frame>
  )
}
