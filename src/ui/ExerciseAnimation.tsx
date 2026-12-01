import { useEffect, useRef, useState } from 'react'
import { animationUrl, useDarkTheme, useReducedMotion } from './media'
import { ANIMATION } from '../domain/animations'
import { clipBase, clipVersion, hasClip } from '../domain/clips'
import { ANIM_VERSION } from '../domain/animVersions'
import { Icon } from './kit'
import { useT } from '../i18n'
import { Button } from '@/components/ui/button'

type Player = { play(): void; pause(): void; destroy(): void }

/** Looping Lottie animation of an exercise (by id) or of a pattern directly (mobility moves),
 * loaded only when it is shown. */
export function ExerciseAnimation(props: { exerciseId?: string; pattern?: string; label: string; size?: number }) {
  const pattern = props.pattern ?? (props.exerciseId ? ANIMATION[props.exerciseId] : undefined)
  // a clip that fails to load falls back to the 2D animation of the same pattern; patterns that
  // only have a clip (cardio, some mobility moves) keep its still poster instead
  const [clipFailed, setClipFailed] = useState<string | null>(null)
  if (hasClip(pattern) && clipFailed !== pattern) return <ExerciseClip key={pattern} clip={pattern} label={props.label} size={props.size} onError={() => setClipFailed(pattern)} />
  if (hasClip(pattern) && !(pattern in ANIM_VERSION)) return <ClipPoster key={pattern} clip={pattern} label={props.label} size={props.size} />
  return <LottieAnimation {...props} />
}

/** The box the player shows when there is nothing to show. */
function Unavailable({ size = 320 }: { size?: number }) {
  const { t } = useT()
  return (
    <figure style={{ margin: '0 auto', position: 'relative', width: '100%', maxWidth: size }}>
      <div
        role="img"
        aria-label={t('shell.anim.unavailable')}
        data-state="failed"
        style={{ width: '100%', aspectRatio: '1', background: 'var(--surface-2)', borderRadius: 16, display: 'grid', placeItems: 'center' }}
      >
        <span className="text-sm text-muted-foreground px-6 text-center">{t('shell.anim.unavailable')}</span>
      </div>
    </figure>
  )
}

/** The still poster of a clip that cannot play here and has no 2D animation. */
function ClipPoster({ clip, label, size = 320 }: { clip: string; label: string; size?: number }) {
  const { t } = useT()
  const dark = useDarkTheme()
  const src = `${clipBase(clip, dark)}.jpg?v=${clipVersion(clip)}`
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (failedSrc === src) return <Unavailable size={size} />
  return (
    <figure style={{ margin: '0 auto', position: 'relative', width: '100%', maxWidth: size }}>
      <img
        src={src}
        alt={t('shell.anim.label', { name: label })}
        data-state="poster"
        onError={() => setFailedSrc(src)}
        style={{ width: '100%', aspectRatio: '1', borderRadius: 16, display: 'block', objectFit: 'cover' }}
      />
    </figure>
  )
}

/** Looping 3D clip (HEVC where supported, else H.264) with a poster for reduced motion. */
function ExerciseClip({ clip, label, size = 320, onError }: { clip: string; label: string; size?: number; onError: () => void }) {
  const { t } = useT()
  const dark = useDarkTheme()
  const reduce = useReducedMotion()
  const video = useRef<HTMLVideoElement>(null)
  // null = follow the system setting; per clip, so a choice does not carry over to the next one
  const [choice, setChoice] = useState<{ clip: string; playing: boolean } | null>(null)
  const playing = choice && choice.clip === clip ? choice.playing : !reduce
  useEffect(() => {
    const v = video.current
    if (!v) return
    if (playing)
      v.play().catch((e: unknown) => {
        // the browser declined autoplay: show Play, so the next tap (a user gesture) starts it.
        // An AbortError only means a pause or a new source came first.
        if (e instanceof DOMException && e.name === 'NotAllowedError') setChoice({ clip, playing: false })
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
    <figure style={{ margin: '0 auto', position: 'relative', width: '100%', maxWidth: size }}>
      <video
        key={base}
        ref={video}
        role="img"
        aria-label={t('shell.anim.label', { name: label })}
        data-state={playing ? 'playing' : 'paused'}
        muted
        loop
        playsInline
        autoPlay={playing}
        preload="auto"
        poster={`${base}.jpg${v}`}
        onError={onError}
        style={{ width: '100%', aspectRatio: '1', borderRadius: 16, display: 'block', objectFit: 'cover' }}
      >
        <source src={`${base}.hevc.mp4${v}`} type='video/mp4; codecs="hvc1"' />
        <source src={`${base}.mp4${v}`} type="video/mp4" onError={onError} />
      </video>
      <Button
        variant="secondary"
        size="icon"
        style={{ position: 'absolute', right: 8, bottom: 8, background: 'var(--surface)' }}
        aria-label={playing ? t('shell.anim.pause') : t('shell.anim.play')}
        onClick={() => setChoice({ clip, playing: !playing })}
      >
        <Icon name={playing ? 'pause' : 'play'} size={18} />
      </Button>
    </figure>
  )
}

function LottieAnimation({ exerciseId, pattern: direct, label, size = 320 }: { exerciseId?: string; pattern?: string; label: string; size?: number }) {
  const pattern = direct ?? (exerciseId ? ANIMATION[exerciseId] : undefined)
  const { t } = useT()
  const box = useRef<HTMLDivElement>(null)
  const player = useRef<Player | null>(null)
  const reduce = useReducedMotion()
  // null = follow the system setting; true/false once the user pressed play or pause
  const [choice, setChoice] = useState<{ pattern: string; playing: boolean } | null>(null)
  const playing = choice && choice.pattern === pattern ? choice.playing : !reduce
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
    <figure style={{ margin: '0 auto', position: 'relative', width: '100%', maxWidth: size }}>
      <div
        ref={box}
        role="img"
        aria-label={failed ? t('shell.anim.unavailable') : t('shell.anim.label', { name: label })}
        data-state={failed ? 'failed' : playing ? 'playing' : 'paused'}
        style={{ width: '100%', aspectRatio: '1', background: 'var(--surface-2)', borderRadius: 16, display: failed ? 'grid' : undefined, placeItems: 'center' }}
      >
        {failed && <span className="text-sm text-muted-foreground px-6 text-center">{t('shell.anim.unavailable')}</span>}
      </div>
      {!failed && (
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
    </figure>
  )
}
