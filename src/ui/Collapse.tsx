import { Icon } from './kit'
import { useT } from '../i18n'
import { cn } from '@/lib/utils'

/**
 * The switch of a compact box: "Alle anzeigen" opens it, "Weniger anzeigen" closes it. A 44 px target with
 * aria-expanded/aria-controls; the arrow turns without animation under reduced motion (index.css switches all
 * transitions off there). On narrow screens only the arrow shows, the text stays for screen readers.
 */
export function Collapse({ open, onToggle, controls, testId, className }: { open: boolean; onToggle: () => void; controls: string; testId?: string; className?: string }) {
  const { t } = useT()
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      data-testid={testId}
      onClick={onToggle}
      className={cn(
        'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full px-2 text-[0.85rem] font-semibold text-primary outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50',
        className,
      )}
    >
      <span className="max-[359px]:sr-only">{open ? t('common.showLess') : t('common.showAll')}</span>
      <span className="grid size-6 place-items-center transition-transform duration-200" style={{ transform: open ? 'rotate(180deg)' : undefined }}>
        <Icon name="down" size={18} />
      </span>
    </button>
  )
}
