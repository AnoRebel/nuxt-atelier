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
