import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { hasEquipment } from '../domain/exercises'
import { prsInSession, sessionSets, sessionVolume } from '../domain/stats'
import type { Exercise, SessionExercise, SetEntry } from '../domain/types'
import { fmt, formatDate, isStaleSession, nowMs, sessionEndMs } from '../domain/util'
import { allExercises, exerciseMap, useStore } from '../store'
import { Icon, Sheet } from '../ui/kit'
import { confirmAction, toast } from '../ui/notify'
import { ExerciseAnimation } from '../ui/ExerciseAnimation'
import { ExerciseIcon } from '../ui/ExerciseIcon'
import { currentGroup, exerciseGroups, restAfter, type RestKind } from '../domain/workoutFlow'
import { t as tr, useT } from '../i18n'
import { exerciseCues, exerciseName } from '../i18n/content/exercises'
import { noteText, sessionDayName } from '../i18n/display'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/input'

export default function Workout() {
  const s = useStore()
  const nav = useNavigate()
  const active = s.active
  const lib = useMemo(() => exerciseMap(s), [s])
  const [rest, setRest] = useState<RestState | null>(null)
  const [info, setInfo] = useState<Exercise | null>(null)
  const [swapKey, setSwapKey] = useState<string | null>(null)
  const [finishOpen, setFinishOpen] = useState(false)
  // subscribe to the language so the whole screen re-renders on a switch
  useT()
  useWakeLock(!!active)
  const now = useNow(60_000)
  const [focusOn, setFocus] = useFocusMode(active?.id)
  // one live region that is always mounted: clear, then set, so the same text twice in a row is announced twice
  const [announced, setAnnounced] = useState('')
  const announceTimer = useRef<number | undefined>(undefined)
  const announce = (text: string) => {
    window.clearTimeout(announceTimer.current)
    setAnnounced('')
    announceTimer.current = window.setTimeout(() => setAnnounced(text), 60)
  }

  if (!active) return <Navigate to="/" replace />

  const totalWork = active.exercises.reduce((a, e) => a + e.sets.filter((x) => x.kind !== 'aufwaermen').length, 0)
  const doneWork = active.exercises.reduce((a, e) => a + e.sets.filter((x) => x.kind !== 'aufwaermen' && x.done).length, 0)
  // started hours or days ago and never finished: a running clock would only confuse
  const stale = isStaleSession(active.startedAt, now)
  const discard = () => {
    if (confirmAction(tr('workout.discardConfirm'))) {
      s.discardSession()
      nav('/')
    }
  }

  const onSetDone = (se: SessionExercise, idx: number) => {
    const set = se.sets[idx]
    if (set.done) {
      s.updateSet(se.key, idx, { done: false }, active.id)
      return
    }
    const patch: Partial<SetEntry> = {
      done: true,
      weight: set.weight ?? set.targetWeight,
      reps: set.reps ?? set.targetReps,
      rir: set.rir ?? (set.kind === 'aufwaermen' ? undefined : set.targetRir),
    }
    const ex = lib.get(se.exerciseId)
    if (ex?.loadType === 'gewicht' && patch.weight == null && set.kind !== 'aufwaermen') {
      toast(tr('workout.weightFirst'))
      return
    }
    s.updateSet(se.key, idx, patch, active.id)
    // a pull replaced the session in between: the set was not checked, so no timer either
    if (useStore.getState().active?.id !== active.id) return
    // every checked set starts a timer (restAfter: the slot's rest time, 60 s after a warm-up, a short switch inside a
    // superset); only the exercises shown count, so a hidden superset partner cannot swallow the rest
    const { secs, kind } = restAfter(active.exercises.filter((e) => lib.has(e.exerciseId)), se, idx)
    if (secs > 0) {
      setRest({ end: nowMs() + secs * 1000, total: secs, kind })
      announce(tr(kind === 'switch' ? 'workout.switchAnnounce' : 'workout.restAnnounce', { s: secs }))
    }
  }

  const card = (se: SessionExercise) => {
    const ex = lib.get(se.exerciseId)
    if (!ex) return null
    return (
      <ExerciseCard
        key={se.key}
        se={se}
        ex={ex}
        onInfo={() => setInfo(ex)}
        onSwap={() => setSwapKey(se.key)}
        onDone={(i) => onSetDone(se, i)}
        onChange={(i, patch) => s.updateSet(se.key, i, patch, active.id)}
        onAdd={() => s.addSet(se.key, active.id)}
        onRemove={(i) => s.removeSet(se.key, i, active.id)}
      />
    )
  }
  const groups = exerciseGroups(active.exercises.filter((e) => lib.has(e.exerciseId)))

  return (
    <>
    <div className="page" style={{ paddingBottom: 'calc(120px + var(--safe-b))' }} inert={focusOn || undefined}>
      <div className="flex items-center justify-between gap-2 sticky-bar" style={{ position: 'sticky', top: 0, zIndex: 10, margin: '-16px -16px 0', padding: 'calc(8px + var(--safe-t)) 16px 8px' }}>
        <Button variant="secondary" size="icon" onClick={() => nav('/')} aria-label={tr('workout.backOverview')}>
          <Icon name="back" />
        </Button>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontWeight: 700 }}>{sessionDayName(active)}</div>
          <div className="text-xs text-muted-foreground tabular-nums">
            {stale ? tr('workout.openSince', { date: formatDate(active.date) }) : <>{tr('workout.duration')} <Elapsed since={active.startedAt} /></>} · {tr('workout.setsDone', { done: doneWork, total: totalWork })}
          </div>
        </div>
        <Button size="sm" onClick={() => setFinishOpen(true)} data-testid="workout.finish">
          {tr('workout.finish')}
        </Button>
      </div>
      <div className="bar" aria-hidden="true">
        <div style={{ width: `${totalWork ? (doneWork / totalWork) * 100 : 0}%`, background: 'var(--ok)' }} />
      </div>

      {/* a plain glass box, not a Card: the first Card of this page is the first exercise (data-slot="card") */}
      <div className="glass-card flex items-center justify-between gap-3 rounded-[var(--radius)] p-4 text-card-foreground">
        {!stale && (
          <div className="min-w-0">
            <div className="text-xs font-semibold text-muted-foreground">{tr('workout.mainTimer')}</div>
            <MainTimer since={active.startedAt} testId={focusOn ? undefined : 'workout.mainTimer'} className="block text-[1.9rem] font-extrabold leading-none tabular-nums" />
          </div>
        )}
        <Button className="ml-auto" onClick={() => setFocus(true)} data-testid="workout.focus.start">
          <Icon name="bolt" size={18} /> {tr('workout.focusStart')}
        </Button>
      </div>

      {stale && (
        <Card className="flex flex-col gap-2" style={{ background: 'var(--warn-soft)', borderColor: 'transparent' }}>
          <strong>{tr('workout.staleTitle')}</strong>
          <p className="text-[0.85rem]">{tr('workout.staleText', { date: formatDate(active.date, { weekday: 'long', day: 'numeric', month: 'long' }) })}</p>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={discard}>
              {tr('workout.staleDiscard')}
            </Button>
            <Button size="sm" onClick={() => setFinishOpen(true)}>
              {tr('workout.staleFinish')}
            </Button>
          </div>
        </Card>
      )}

      {(active.readiness != null || active.deload) && (
        <div className="flex items-center flex-wrap gap-2">
          {active.deload && <Badge variant="warn">{tr('workout.deloadWeek')}</Badge>}
          {active.readiness != null && (
            <Badge variant={active.readiness >= 70 ? 'ok' : active.readiness >= 45 ? 'default' : 'warn'}>{tr('workout.readiness', { n: active.readiness })}</Badge>
          )}
        </div>
      )}

      {active.exercises.map((se) => card(se))}

      <Button variant="ghost" className="w-full whitespace-normal text-center leading-tight py-2.5" onClick={discard} data-testid="workout.discard">
        {tr('workout.discard')}
      </Button>

      <FinishSheet open={finishOpen} onClose={() => setFinishOpen(false)} />
    </div>
    {focusOn && <FocusMode since={active.startedAt} stale={stale} groups={groups} card={card} onExit={() => setFocus(false)} />}
    {/* rest timer, its announcement and the sheets live here once, outside the page and the focus overlay, so toggling focus mode
        never remounts them (a remounted timer would fire its end beep and vibration again) */}
    {rest && <RestTimer rest={rest} onChange={setRest} onExpire={(end) => setRest((r) => (r?.end === end ? null : r))} sound={s.settings.restTimerSound} vibrate={s.settings.restTimerVibrate} onEnd={() => announce(tr('workout.go'))} />}
    <span className="sr-only" aria-live="polite" data-testid="workout.announce">
      {announced}
    </span>
    <ExerciseInfo ex={info} onClose={() => setInfo(null)} />
    <SwapSheet exKey={swapKey} onClose={() => setSwapKey(null)} />
    </>
  )
}

const FOCUS_KEY = 'zyklus-focus'

/** Focus mode is local UI state only: it is remembered (as the id of the running session) so a reload keeps it. */
function useFocusMode(sessionId: string | undefined): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return !!sessionId && localStorage.getItem(FOCUS_KEY) === sessionId
    } catch {
      return false
    }
  })
  const set = (v: boolean) => {
    setOn(v)
    try {
      if (v && sessionId) localStorage.setItem(FOCUS_KEY, sessionId)
      else localStorage.removeItem(FOCUS_KEY)
    } catch {
      /* storage blocked: focus mode then lasts until the page closes */
    }
  }
  return [on, set]
}

/** The running time of the session. */
function MainTimer({ since, testId, className }: { since: string; testId?: string; className?: string }) {
  return (
    <span role="timer" aria-label={tr('workout.mainTimer')} aria-live="off" data-testid={testId} className={className}>
      <Elapsed since={since} />
    </span>
  )
}

/** Says the minutes of workout time politely, once a minute (the timer itself stays silent). */
function MinuteAnnouncer({ since }: { since: string }) {
  const now = useNow(5000)
  const mins = Math.floor(Math.max(0, now - new Date(since).getTime()) / 60000)
  return (
    <span className="sr-only" aria-live="polite">
      {mins > 0 ? tr('workout.minutesAnnounce', { n: mins }) : ''}
    </span>
  )
}

/**
 * Focus mode: the page behind is a faint impression and only one group (a superset pair, or one exercise) is shown large in
 * the middle. It starts on the first group with unfinished sets and moves on by itself when the last open set of that group
 * is checked, unless the person moved around by hand in this group. "Zurück" / "Weiter" step through the groups (undo a
 * mistaken check, skip an exercise whose machine is taken). A modal dialog: the page behind is inert, Tab stays inside (the
 * rest timer included), Escape or the browser's back leave. The main timer stays on top; the rest timer is rendered by the parent.
 */
function FocusMode({ since, stale, groups, card, onExit }: { since: string; stale: boolean; groups: SessionExercise[][]; card: (se: SessionExercise) => React.ReactNode; onExit: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const exit = useRef(onExit)
  useEffect(() => {
    exit.current = onExit
  })
  const auto = currentGroup(groups)
  const [idx, setIdx] = useState(() => auto ?? Math.max(0, groups.length - 1))
  const [manual, setManual] = useState(false)
  const at = Math.min(idx, groups.length - 1)
  const group = groups[at] ?? []
  const done = group.length > 0 && group.every((e) => e.sets.every((x) => x.done))
  const wasDone = useRef(done)
  const autoMove = useRef(false)
  // the group just got its last open set checked: move on, unless the person navigated by hand in this group
  useEffect(() => {
    if (done && !wasDone.current && !manual && auto != null && auto !== at) {
      autoMove.current = true
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIdx(auto)
    }
    wasDone.current = done
  }, [done, manual, auto, at])
  // a new group: focus goes to its heading; arriving by itself starts the manual flag over, arriving by hand keeps it
  const first = useRef(true)
  useEffect(() => {
    wasDone.current = done
    if (first.current) {
      first.current = false
      return
    }
    if (autoMove.current) {
      autoMove.current = false
      setManual(false)
    }
    const heading = stage.current?.querySelector<HTMLElement>('h3')
    if (heading) {
      heading.tabIndex = -1
      heading.focus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at])
  const go = (to: number) => {
    setManual(true)
    setIdx(Math.max(0, Math.min(groups.length - 1, to)))
  }

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    root.current?.focus()
    // the browser's back leaves focus mode (one history entry for it)
    try {
      if (!history.state?.zyklusFocus) history.pushState({ ...history.state, zyklusFocus: true }, '')
    } catch {
      /* no history access */
    }
    const pop = () => exit.current()
    window.addEventListener('popstate', pop)
    return () => {
      window.removeEventListener('popstate', pop)
      prev?.focus?.()
    }
  }, [])
  const leave = () => {
    try {
      if (history.state?.zyklusFocus) return history.back()
    } catch {
      /* fall through */
    }
    exit.current()
  }
  // on the document: focus may have been lost to the body (the button that was focused went away with its timer)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // a sheet or dialog on top has its own Escape and its own Tab trap
      if (e.defaultPrevented || document.querySelector('[data-slot="sheet-content"]')) return
      if (e.key === 'Escape') {
        e.preventDefault()
        leave()
        return
      }
      const el = root.current
      if (e.key !== 'Tab' || !el) return
      const sel = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
      // the overlay and the rest timer (which sits above it) form one Tab loop
      const items = [...el.querySelectorAll<HTMLElement>(sel), ...document.querySelectorAll<HTMLElement>(`.timer-bar :is(${sel})`)].filter((x) => x.offsetParent !== null)
      if (!items.length) return
      const firstItem = items[0]
      const lastItem = items[items.length - 1]
      const active = document.activeElement
      if (!(active && items.includes(active as HTMLElement)) || active === el) {
        e.preventDefault()
        ;(e.shiftKey ? lastItem : firstItem).focus()
      } else if (e.shiftKey && active === firstItem) {
        e.preventDefault()
        lastItem.focus()
      } else if (!e.shiftKey && active === lastItem) {
        e.preventDefault()
        firstItem.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })
  return (
    <div ref={root} className="focus-overlay" role="dialog" aria-modal="true" aria-label={tr('workout.focusLabel')} tabIndex={-1} data-testid="workout.focus">
      <div className="focus-top">
        <div className="focus-top-row">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-muted-foreground" data-testid="workout.focus.counter">
              {tr('workout.focusGroup', { n: at + 1, total: groups.length })}
            </div>
            {/* a session that was started long ago and never finished has no running clock */}
            {!stale && <MainTimer since={since} testId="workout.mainTimer" className="block text-[1.9rem] font-extrabold leading-none tabular-nums" />}
          </div>
          <Button variant="secondary" onClick={leave} data-testid="workout.focus.exit">
            <Icon name="close" size={18} /> {tr('workout.focusExit')}
          </Button>
        </div>
        <div className="focus-top-row">
          <Button variant="secondary" className="flex-1" onClick={() => go(at - 1)} disabled={at === 0} aria-label={tr('workout.focusPrev')} data-testid="workout.focus.prev">
            <Icon name="back" size={18} /> {tr('common.back')}
          </Button>
          <Button variant="secondary" className="flex-1" onClick={() => go(at + 1)} disabled={at >= groups.length - 1} aria-label={tr('workout.focusNext')} data-testid="workout.focus.next">
            {tr('common.next')} <Icon name="chevron" size={18} />
          </Button>
        </div>
      </div>
      <div ref={stage} className="focus-stage" data-testid="workout.focus.stage">
        <div className="focus-group">
          {auto == null && <p className="empty-state" style={{ fontWeight: 700 }}>{tr('workout.focusAllDone')}</p>}
          {group.map((se) => card(se))}
        </div>
      </div>
      {!stale && <MinuteAnnouncer since={since} />}
    </div>
  )
}

function ExerciseCard({
  se,
  ex,
  onInfo,
  onSwap,
  onDone,
  onChange,
  onAdd,
  onRemove,
}: {
  se: SessionExercise
  ex: Exercise
  onInfo: () => void
  onSwap: () => void
  onDone: (i: number) => void
  onChange: (i: number, p: Partial<SetEntry>) => void
  onAdd: () => void
  onRemove: (i: number) => void
}) {
  const bw = ex.loadType === 'koerpergewicht'
  const work = se.sets.filter((x) => x.kind !== 'aufwaermen')
  const { t } = useT()
  const name = exerciseName(ex)
  const note = noteText(se)
  const allDone = se.sets.length > 0 && se.sets.every((x) => x.done)
  let n = 0
  return (
    <Card className="flex flex-col gap-2" style={{ gap: 10, opacity: allDone ? 0.75 : 1 }} aria-label={name} data-testid="workout.exercise">
      <div className="flex items-center gap-2" style={{ alignItems: 'flex-start' }}>
        <button className="flex min-h-11 min-w-0 flex-1 items-start gap-3" onClick={onInfo} style={{ background: 'none', border: 0, padding: 0, textAlign: 'left' }} data-testid="workout.exercise.info">
          <span className="grid size-11 shrink-0 place-items-center rounded-[12px]" style={{ background: 'var(--surface-2)' }} data-testid="workout.exercise.icon">
            <ExerciseIcon exerciseId={se.exerciseId} size={30} />
          </span>
          <span className="min-w-0 flex-1">
          {se.superset && <span className="ss-tag">{t('workout.superset', { tag: se.superset })}</span>}
          <h3 style={{ display: 'inline' }}>{name}</h3>
          <div className="text-[0.85rem] text-muted-foreground">{t('workout.target', { sets: work.length, min: se.repMin, max: se.repMax, rir: (work.find((x) => x.kind === 'arbeit') ?? work[0])?.targetRir ?? 2, rest: fmt(se.restSec / 60, 1) })}</div>
          </span>
        </button>
        <Button variant="ghost" size="icon" onClick={onSwap} aria-label={t('workout.swapLabel', { name })} data-testid="workout.exercise.swap">
          <Icon name="swap" size={20} />
        </Button>
      </div>
      {note && (
        <p className="text-[0.85rem]" style={{ background: 'var(--surface-2)', padding: '8px 10px', borderRadius: 10 }}>
          {note}
        </p>
      )}
      <div className="set-row head">
        <span>{t('workout.colSet')}</span>
        <span style={{ textAlign: 'center' }}>{bw ? t('workout.colExtraKg') : t('workout.colKg')}</span>
        <span style={{ textAlign: 'center' }}>{t('workout.colReps')}</span>
        <span style={{ textAlign: 'center' }}>{t('workout.colRir')}</span>
        <span />
      </div>
      {se.sets.map((set, i) => {
        const label = set.kind === 'aufwaermen' ? t('workout.warmLetter') : set.kind === 'test' ? t('workout.testLetter') : String(++n)
        return (
          <div key={i} className={`set-row ${set.done ? 'done' : ''}`} data-testid="workout.set" data-set-kind={set.kind}>
            <button
              className={`set-idx ${set.kind === 'aufwaermen' ? 'warm' : set.kind === 'test' ? 'test' : ''}`}
              aria-label={t('workout.removeSet', { label })}
              data-testid="workout.set.remove"
              title={set.kind === 'aufwaermen' ? t('workout.warmSet') : set.kind === 'test' ? t('workout.testSet') : t('workout.workSet')}
              onClick={() => {
                if (confirmAction(t('workout.removeConfirm'))) onRemove(i)
              }}
            >
              {label}
            </button>
            <NumInput
              value={set.weight}
              placeholder={set.targetWeight != null ? fmt(set.targetWeight, 2) : bw ? '0' : '?'}
              onChange={(v) => onChange(i, { weight: v })}
              label={t('workout.weightOf', { label })}
              decimal
              testId="workout.set.weight"
            />
            <NumInput value={set.reps} placeholder={String(set.targetReps)} onChange={(v) => onChange(i, { reps: v })} label={t('workout.repsOf', { label })} testId="workout.set.reps" />
            <span className="set-select">
              <select
                className="set-input"
                style={{ color: set.rir == null && !set.done ? 'var(--muted)' : undefined }}
                aria-label={t('workout.rirOf', { label })}
                data-testid="workout.set.rir"
                value={set.rir ?? ''}
                onChange={(e) => onChange(i, { rir: e.target.value === '' ? undefined : Number(e.target.value) })}
                disabled={set.kind === 'aufwaermen'}
              >
                <option value="">{set.kind === 'aufwaermen' ? '–' : set.targetRir}</option>
                {[0, 1, 2, 3, 4, 5].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              {set.kind !== 'aufwaermen' && <Icon name="down" size={12} stroke={2.4} />}
            </span>
            <button className={`check ${set.done ? 'on' : ''}`} data-testid="workout.set.done" onClick={() => onDone(i)} aria-pressed={set.done} aria-label={set.done ? t('workout.uncheckSet', { label }) : t('workout.checkSet', { label })}>
              <Icon name="check" size={20} stroke={2.6} />
            </button>
          </div>
        )
      })}
      {se.sets.some((x) => x.kind === 'test' && !x.done) && (
        <p className="text-xs text-muted-foreground">{t('workout.testHint', { reps: se.sets.find((x) => x.kind === 'test')?.targetReps ?? 10 })}</p>
      )}
      <Button variant="ghost" size="sm" style={{ alignSelf: 'flex-start' }} onClick={onAdd} data-testid="workout.set.add">
        <Icon name="plus" size={16} /> {t('workout.addSet')}
      </Button>
    </Card>
  )
}

function NumInput({ value, placeholder, onChange, label, decimal, testId }: { value?: number; placeholder: string; onChange: (v: number | undefined) => void; label: string; decimal?: boolean; testId?: string }) {
  // null = not editing: show the stored value; while typing keep the raw text (e.g. "62,")
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? (value != null ? String(value).replace('.', ',') : '')
  return (
    <input
      className="set-input"
      inputMode={decimal ? 'decimal' : 'numeric'}
      enterKeyHint="next"
      aria-label={label}
      data-testid={testId}
      placeholder={placeholder}
      value={shown}
      onFocus={(e) => {
        setDraft(shown)
        e.currentTarget.select()
      }}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        const t = e.target.value.replace(/[^0-9.,]/g, '')
        setDraft(t)
        const n = parseFloat(t.replace(',', '.'))
        onChange(Number.isFinite(n) ? n : undefined)
      }}
    />
  )
}

function Elapsed({ since }: { since: string }) {
  const now = useNow(1000)
  const secs = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000))
  const h = Math.floor(secs / 3600)
  const m = Math.floor((secs % 3600) / 60)
  const ss = secs % 60
  return <>{h ? `${h}:${String(m).padStart(2, '0')}` : m}:{String(ss).padStart(2, '0')}</>
}

/** Epoch ms that re-renders every `interval` ms. */
function useNow(interval: number): number {
  const [now, setNow] = useState(() => nowMs())
  useEffect(() => {
    const id = window.setInterval(() => setNow(nowMs()), interval)
    return () => window.clearInterval(id)
  }, [interval])
  return now
}

function beep() {
  try {
    const ctx = new AudioContext()
    ;[0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = t === 0.5 ? 1320 : 880
      g.gain.setValueAtTime(0.25, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.18)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + t)
      o.stop(ctx.currentTime + t + 0.2)
    })
  } catch {
    /* audio not available */
  }
}

type RestState = { end: number; total: number; kind?: RestKind }

function RestTimer({ rest, onChange, onExpire, sound, vibrate, onEnd }: { rest: RestState; onChange: (r: RestState | null) => void; onExpire: (end: number) => void; sound: boolean; vibrate: boolean; onEnd?: () => void }) {
  const now = useNow(250)
  const fired = useRef(false)
  const endRef = useRef(onEnd)
  const expireRef = useRef(onExpire)
  useEffect(() => {
    endRef.current = onEnd
    expireRef.current = onExpire
  })
  useEffect(() => {
    fired.current = false
  }, [rest.end])
  const left = Math.max(0, Math.ceil((rest.end - now) / 1000))
  useEffect(() => {
    if (left === 0 && !fired.current) {
      fired.current = true
      endRef.current?.()
      if (sound) beep()
      if (vibrate && 'vibrate' in navigator) navigator.vibrate([200, 100, 200])
      // close only this timer: a set checked in the meantime has started a new one, which must stay
      const end = rest.end
      const t = window.setTimeout(() => expireRef.current(end), 2500)
      return () => window.clearTimeout(t)
    }
  }, [left, sound, vibrate, rest.end])
  const m = Math.floor(left / 60)
  const sec = left % 60
  return (
    <div className="timer-bar" role="timer" aria-live="off" aria-label={tr(rest.kind === 'switch' ? 'workout.switch' : 'workout.rest')} data-testid="workout.timer" data-kind={rest.kind ?? 'rest'}>
      <Icon name="timer" />
      {rest.kind === 'switch' && <span className="text-[0.8rem]" style={{ fontWeight: 600 }}>{tr('workout.switchLabel')}</span>}
      <span className="t">{left === 0 ? tr('workout.go') : `${m}:${String(sec).padStart(2, '0')}`}</span>
      <button onClick={() => onChange({ ...rest, end: rest.end - 15000 })} aria-label={tr('workout.minus15')} data-testid="workout.timer.minus15">
        −15
      </button>
      <button onClick={() => onChange({ ...rest, end: rest.end + 15000, total: rest.total + 15 })} aria-label={tr('workout.plus15')} data-testid="workout.timer.plus15">
        +15
      </button>
      <button onClick={() => onChange(null)} aria-label={tr('workout.skipRest')} data-testid="workout.timer.skip">
        <Icon name="close" size={18} />
      </button>
      <div className="timer-progress">
        <div style={{ width: `${(1 - left / rest.total) * 100}%` }} />
      </div>
    </div>
  )
}

function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    const acquire = () => {
      navigator.wakeLock
        .request('screen')
        .then((l) => (lock = l))
        .catch(() => undefined)
    }
    acquire()
    const onVis = () => document.visibilityState === 'visible' && acquire()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      lock?.release().catch(() => undefined)
    }
  }, [on])
}

export function ExerciseInfo({ ex, onClose }: { ex: Exercise | null; onClose: () => void }) {
  const { t, tk } = useT()
  const name = ex ? exerciseName(ex) : undefined
  return (
    <Sheet open={!!ex} onClose={onClose} title={name} testId="workout.exercise.sheet">
      {ex && (
        <div className="flex flex-col gap-4">
          <ExerciseAnimation exerciseId={ex.id} label={name!} />
          <div className="flex items-center flex-wrap gap-2">
            <Badge variant="accent">{tk(`labels.muscle.${ex.primary}`)}</Badge>
            {ex.secondary.map((m) => (
              <Badge key={m}>
                {tk(`labels.muscle.${m}`)}
              </Badge>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <h3>{t('workout.howTo')}</h3>
            <ol style={{ margin: 0, paddingLeft: 20 }} className="flex flex-col gap-2">
              {exerciseCues(ex).map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ol>
          </div>
          <a className={buttonVariants({ variant: 'secondary', className: 'w-full whitespace-normal text-center leading-tight py-2.5' })} href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} ${t('workout.videoSuffix')}`)}`} target="_blank" rel="noreferrer">
            {t('workout.videos')}
          </a>
        </div>
      )}
    </Sheet>
  )
}

function SwapSheet({ exKey, onClose }: { exKey: string | null; onClose: () => void }) {
  const s = useStore()
  const [permanent, setPermanent] = useState(true)
  const [anyEquipment, setAnyEquipment] = useState(false)
  const se = s.active?.exercises.find((e) => e.key === exKey)
  const options = se
    ? allExercises(s).filter((e) => e.slot === se.slot && e.id !== se.exerciseId && (anyEquipment || hasEquipment(s.profile!.equipment, e)))
    : []
  return (
    <Sheet open={!!se} onClose={onClose} title={tr('workout.swapTitle')} testId="workout.swap.sheet">
      <div className="flex flex-col gap-4">
        <p className="text-muted-foreground text-[0.85rem]">{tr('workout.swapIntro')}</p>
        <label className="flex min-h-11 items-center gap-2" style={{ gap: 10 }}>
          <input type="checkbox" checked={permanent} onChange={(e) => setPermanent(e.target.checked)} style={{ width: 20, height: 20 }} />
          <span>{tr('workout.swapPermanent')}</span>
        </label>
        <label className="flex min-h-11 items-center gap-2" style={{ gap: 10 }}>
          <input type="checkbox" checked={anyEquipment} onChange={(e) => setAnyEquipment(e.target.checked)} style={{ width: 20, height: 20 }} />
          <span>{tr('workout.swapAnyEquipment')}</span>
        </label>
        <Card className="flex flex-col divide-y divide-border" style={{ padding: '0 16px' }}>
          {options.length === 0 && <p className="empty-state">{tr('workout.noAlternatives')}</p>}
          {options.map((o) => (
            <button
              key={o.id}
              className="list-row"
              onClick={() => {
                s.swapExercise(exKey!, o.id, permanent)
                toast(tr('workout.swapped', { name: exerciseName(o) }))
                onClose()
              }}
            >
              <ExerciseIcon exerciseId={o.id} size={28} />
              <span className="min-w-0 flex-1">
                <strong>{exerciseName(o)}</strong>
                <span className="text-[0.85rem] text-muted-foreground" style={{ display: 'block' }}>
                  {exerciseCues(o)[0]}
                </span>
              </span>
              <Icon name="chevron" size={18} />
            </button>
          ))}
        </Card>
      </div>
    </Sheet>
  )
}

function FinishSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  // mounted only while open, so the summary is computed once per opening
  return open ? <FinishContent onClose={onClose} /> : null
}

function FinishContent({ onClose }: { onClose: () => void }) {
  const s = useStore()
  const [now] = useState(() => nowMs())
  const nav = useNavigate()
  const lib = useMemo(() => exerciseMap(s), [s])
  const [rating, setRating] = useState(4)
  const [notes, setNotes] = useState('')
  const active = s.active
  if (!active) return null
  const end = sessionEndMs(active.startedAt, now)
  const preview = { ...active, finishedAt: new Date(end).toISOString(), exercises: active.exercises.map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) })) }
  const open_ = active.exercises.reduce((a, e) => a + e.sets.filter((x) => !x.done && x.kind !== 'aufwaermen').length, 0)
  const prs = prsInSession([...s.sessions, preview], preview)
  // a forgotten session has no real duration
  const mins = isStaleSession(active.startedAt, now) ? '–' : Math.round((end - new Date(active.startedAt).getTime()) / 60000)
  return (
    <Sheet open onClose={onClose} title={tr('workout.finishTitle')} testId="workout.finish.sheet">
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-2">
          <Card className="p-3 flex flex-col gap-0.5">
            <span className="text-[1.4rem] font-extrabold tabular-nums">{mins}</span>
            <span className="text-[0.78rem] font-semibold text-muted-foreground">{tr('common.minutes')}</span>
          </Card>
          <Card className="p-3 flex flex-col gap-0.5">
            <span className="text-[1.4rem] font-extrabold tabular-nums">{sessionSets(preview)}</span>
            <span className="text-[0.78rem] font-semibold text-muted-foreground">{tr('common.sets')}</span>
          </Card>
          <Card className="p-3 flex flex-col gap-0.5">
            <span className="text-[1.4rem] font-extrabold tabular-nums">{fmt(sessionVolume(preview) / 1000, 1)} t</span>
            <span className="text-[0.78rem] font-semibold text-muted-foreground">{tr('workout.volume')}</span>
          </Card>
        </div>
        {prs.length > 0 && (
          <Card style={{ background: 'var(--ok-soft)', borderColor: 'transparent' }}>
            <strong>{tr('workout.newPr', { n: prs.length })}</strong>
            <p className="text-[0.85rem]">{prs.map((id) => (lib.get(id) ? exerciseName(lib.get(id)!) : id)).join(', ')}</p>
          </Card>
        )}
        {open_ > 0 && <p className="text-[0.85rem]" style={{ color: 'var(--warn)' }}>{tr('workout.openSets', { n: open_ })}</p>}
        <div className="flex flex-col gap-2">
          <span className="text-[0.85rem] font-semibold text-muted-foreground">{tr('workout.howWasIt')}</span>
          <div className="grid grid-cols-3 gap-2" style={{ gridTemplateColumns: 'repeat(5, 1fr)' }}>
            {['😫', '😕', '😐', '🙂', '🔥'].map((e, i) => (
              <Button variant="chip" key={e} style={{ justifyContent: 'center', fontSize: '1.3rem', minHeight: 52 }} aria-pressed={rating === i + 1} aria-label={tr('workout.ratingOf', { n: i + 1 })} onClick={() => setRating(i + 1)} data-testid={`workout.finish.rating.${i + 1}`}>
                {e}
              </Button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="notes">{tr('workout.note')}</label>
          <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={tr('workout.notePlaceholder')} data-testid="workout.finish.notes" />
        </div>
        <Button
          className="w-full whitespace-normal text-center leading-tight py-2.5"
          onClick={() => {
            s.finishSession(rating, notes.trim() || undefined)
            toast(tr('workout.saved'))
            nav('/')
          }}
          data-testid="workout.finish.save"
        >
          {tr('common.save')}
        </Button>
      </div>
    </Sheet>
  )
}
