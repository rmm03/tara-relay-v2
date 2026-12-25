import { describe, expect, it } from 'vitest'
import { recapText } from '@/features/memories/recap-text'
import { demoState } from '@/infrastructure/demo/fixture'
import { mapStorageFailure } from '@/infrastructure/supabase/photo-files'

describe('recap', () => {
  const state = demoState()
  it('leaves out stops and spending unless they were picked', () => {
    expect(recapText(state, [], false)).toBe('Baguio Road Trip\nDagupan to Baguio · 76 km planned\n3 vehicles')
  })
  it('includes what was picked', () => {
    expect(recapText(state, state.stops.slice(0, 2), true)).toContain('Stops: Dagupan, Sison\n₱2,610 spent')
  })
})

describe('storage failures', () => {
  it('reads the real code, which the service puts inside a 400', () => {
    expect(mapStorageFailure({ status: 400, statusCode: '404' })).toBe('NOT_FOUND')
    expect(mapStorageFailure({ status: 400, statusCode: '403' })).toBe('FORBIDDEN')
    expect(mapStorageFailure({ status: 413 })).toBe('INVALID_PHOTO')
    expect(mapStorageFailure({})).toBe('NETWORK')
  })
})
