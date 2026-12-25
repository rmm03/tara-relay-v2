import { describe, expect, it } from 'vitest'
import { placeLabels } from '@/features/map/label-placement'

const phone = { width: 412, height: 565 }
const car = (id: string, x: number, y: number, isMine = false) => ({ id, name: id, isMine, x, y })

describe('map label placement', () => {
  it('puts mine left and others right when there is room', () => {
    expect(placeLabels([car('me', 200, 300, true), car('mika', 230, 150)], phone)).toEqual({ me: 'left', mika: 'right' })
  })
  it('turns a label inward at the screen edges', () => {
    expect(placeLabels([car('me', 90, 380, true), car('mika', 322, 230)], phone)).toEqual({ me: 'right', mika: 'left' })
  })
  it('keeps clear of SOS', () => {
    expect(placeLabels([car('mika', 260, 50)], phone).mika).toBe('left')
  })
  it('moves above or below when both sides are blocked', () => {
    expect(placeLabels([car('a', 110, 300), car('mika', 200, 300), car('b', 290, 300)], phone).mika).toMatch(/above|below/)
  })
  it('stays out from under the desktop panel', () => {
    expect(placeLabels([car('me', 450, 400, true)], { width: 1280, height: 730 }).me).toBe('right')
  })
})
