import { describe, expect, it } from 'vitest'
import { pageSlots } from '../../packages/admin/src/runtime/composables/usePaged'

describe('page buttons', () => {
  it('shows every page up to seven, else the ends, the current page and its neighbours, with gaps', () => {
    expect(pageSlots(1, 1)).toEqual([1])
    expect(pageSlots(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(pageSlots(1, 20)).toEqual([1, 2, 'gap', 20])
    expect(pageSlots(10, 20)).toEqual([1, 'gap', 9, 10, 11, 'gap', 20])
    expect(pageSlots(20, 20)).toEqual([1, 'gap', 19, 20])
    expect(pageSlots(3, 20)).toEqual([1, 2, 3, 4, 'gap', 20])
    expect(pageSlots(99, 20)).toEqual([1, 'gap', 19, 20]) // past the end: the last page
  })
})
