import type { Exercise, PlanDay } from '../domain/types'
import { exerciseName } from '../i18n/content/exercises'
import { useT } from '../i18n'

/**
 * The one line of a closed plan box: the first two exercise names and "+n" for the rest. Only the names truncate, the
 * count never shrinks. One name per slot (a deleted exercise keeps its place under a fallback name), so the line
 * agrees with the meta line and the open list. Used by "Heute" and by the day cards of the plan.
 */
export function SlotSummary({ day, lib }: { day: PlanDay; lib: Map<string, Exercise> }) {
  const { t } = useT()
  const names = day.slots.map((sl) => {
    const ex = lib.get(sl.exerciseId)
    return ex ? exerciseName(ex) : t('plan.unknownExercise')
  })
  return (
    <p className="flex min-w-0 flex-1 text-[0.85rem]">
      <span className="min-w-0 truncate">{names.slice(0, 2).join(', ')}</span>
      {names.length > 2 && <span className="shrink-0 whitespace-pre"> {t('today.more', { n: names.length - 2 })}</span>}
    </p>
  )
}
