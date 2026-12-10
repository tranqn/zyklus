import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CrystalBall } from './CrystalBall'
import type { Exercise } from '../domain/types'
import { exerciseName } from '../i18n/content/exercises'
import { t } from '../i18n'

const ex = { id: 'bankdruecken-lh', name: 'Bankdrücken (Langhantel)' } as Exercise
const lib = new Map([[ex.id, ex]])
const name = exerciseName(ex)
const html = (paused: boolean, running = false) => renderToStaticMarkup(createElement(CrystalBall, { next: { exerciseId: 'bankdruecken-lh', sessionRunning: running }, lib, paused, onStart: () => {} }))

describe('CrystalBall', () => {
  it('names the exercise and starts the workout', () => {
    const h = html(false)
    expect(h).toContain(`aria-label="${t('today.ballStart', { name })}"`)
    expect(h).not.toContain('aria-disabled')
  })

  it('in vacation or sick mode it stays visible but does nothing, and says why', () => {
    const h = html(true)
    expect(h).toContain(`aria-label="${t('today.ballPaused', { name })}"`)
    expect(t('today.ballPaused', { name })).not.toBe(t('today.ballStart', { name }))
    expect(h).toContain('aria-disabled="true"')
    expect(h).toContain('data-testid="today.ball"')
    // the glass with the animation is still there
    expect(h).toContain('crystal-ball-glass')
  })

  it('has no ball without a next exercise', () => {
    expect(renderToStaticMarkup(createElement(CrystalBall, { next: null, lib, paused: false, onStart: () => {} }))).toBe('')
  })

  it('uses spans only inside the button (valid HTML)', () => {
    expect(html(false)).not.toMatch(/<(figure|div)/)
  })
})
