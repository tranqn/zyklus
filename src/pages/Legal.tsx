import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useT } from '../i18n'
import { LEGAL_DOCS as DOCS, type Doc } from '../i18n/content/legal'
import { Icon } from '../ui/kit'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

function LegalPage({ doc }: { doc: Doc }) {
  const nav = useNavigate()
  const { t } = useT()
  return (
    <div className="mx-auto min-h-dvh max-w-[560px]">
      <div className="page">
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="icon" onClick={() => nav(-1)} aria-label={t('common.back')}>
            <Icon name="back" />
          </Button>
        </div>
        <h1>{doc.title}</h1>
        {doc.binding && (
          <p className="text-[0.85rem]" style={{ background: 'var(--warn-soft)', padding: '10px 12px', borderRadius: 10 }}>
            {doc.binding}
          </p>
        )}
        <Card className="flex flex-col gap-4 legal">
          {doc.stand && <p className="text-[0.85rem] text-muted-foreground">{doc.stand}</p>}
          {doc.sections.map((s) => (
            <section key={s.title} className="flex flex-col gap-2">
              <h3>{s.title}</h3>
              {s.body.map((b, i): ReactNode =>
                Array.isArray(b) ? (
                  <ul key={i}>
                    {b.map((li) => (
                      <li key={li}>{li}</li>
                    ))}
                  </ul>
                ) : (
                  <p key={i} style={{ whiteSpace: 'pre-line' }}>
                    {b}
                  </p>
                ),
              )}
            </section>
          ))}
        </Card>
      </div>
    </div>
  )
}

export function Impressum() {
  const { lang } = useT()
  return <LegalPage doc={DOCS[lang].impressum} />
}

export function Datenschutz() {
  const { lang } = useT()
  return <LegalPage doc={DOCS[lang].datenschutz} />
}
