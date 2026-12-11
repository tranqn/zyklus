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
const html = (running = false) => renderToStaticMarkup(createElement(CrystalBall, { next: { exerciseId: 'bankdruecken-lh', sessionRunning: running }, lib }))

describe('CrystalBall', () => {
  it('is a toggle button for the animation of the next exercise, playing at first', () => {
    const h = html()
    expect(h).toMatch(/^<button type="button"/)
    expect(h).toContain(`aria-label="${t('today.ballPause', { name })}"`)
    expect(h).toContain('aria-pressed="false"')
    expect(h).toContain('data-motion="playing"')
    expect(h).toContain('data-testid="today.ball"')
    expect(h).toContain('crystal-ball-glass')
    expect(t('today.ballPlay', { name })).not.toBe(t('today.ballPause', { name }))
  })

  it('with a running session it is the same toggle, not a link to the workout', () => {
    const h = html(true)
    expect(h).toMatch(/^<button type="button"/)
    expect(h).not.toContain('href=')
    expect(h).toContain(`aria-label="${t('today.ballPause', { name })}"`)
  })

  it('has no ball without a next exercise', () => {
    expect(renderToStaticMarkup(createElement(CrystalBall, { next: null, lib }))).toBe('')
  })

  it('uses spans only inside the button (valid HTML)', () => {
    expect(html()).not.toMatch(/<(figure|div)/)
  })
})
