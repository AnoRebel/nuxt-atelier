import { describe, expect, it } from 'vitest'
import { ago } from '../../packages/admin/src/runtime/time'

describe('relative dates', () => {
  const now = Date.parse('2026-12-04T12:00:00Z')
  it('says how long ago or until, in the largest whole unit', () => {
    expect(ago('2026-12-04T11:59:30Z', 'en', now)).toBe('now')
    expect(ago('2026-12-04T09:00:00Z', 'en', now)).toBe('3 hours ago')
    expect(ago('2026-12-03T12:00:00Z', 'en', now)).toBe('yesterday')
    expect(ago('2026-12-10T12:00:00Z', 'en', now)).toBe('in 6 days')
    expect(ago('2026-12-03T12:00:00Z', 'de', now)).toBe('gestern')
  })
})
