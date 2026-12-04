// A page of a list held in full (users, roles): the page, its size, and its rows, for <TablePager> (which
// keeps the page within the list).
import type { MaybeRefOrGetter } from 'vue'
import { computed, ref, toValue } from 'vue'

export function usePaged<T>(source: MaybeRefOrGetter<T[] | undefined>, size = 25) {
  const list = computed(() => toValue(source))
  const page = ref(1)
  const pageSize = ref(size)
  const rows = computed(() => (list.value ?? []).slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
  return { page, pageSize, rows, total: computed(() => list.value?.length ?? 0) }
}

/**
 * The page buttons to show: the first, the last, the current one with a neighbour each side, and a gap
 * (`'gap'`) where pages are skipped; every page when there are 7 or fewer.
 */
export function pageSlots(page: number, pages: number): (number | 'gap')[] {
  if (pages <= 7)
    return Array.from({ length: pages }, (_, i) => i + 1)
  const current = Math.min(Math.max(1, page), pages)
  const start = Math.max(2, current - 1)
  const end = Math.min(pages - 1, current + 1)
  return [1, ...start > 2 ? ['gap' as const] : [], ...Array.from({ length: end - start + 1 }, (_, i) => start + i), ...end < pages - 1 ? ['gap' as const] : [], pages]
}
