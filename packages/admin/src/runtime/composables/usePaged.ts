// A page of a list held in full (users, roles): the page, its size, and its rows, for <TablePager>.
import type { MaybeRefOrGetter } from 'vue'
import { computed, ref, toValue, watch } from 'vue'

export function usePaged<T>(source: MaybeRefOrGetter<T[] | undefined>, size = 25) {
  const list = computed(() => toValue(source))
  const page = ref(1)
  const pageSize = ref(size)
  // fewer rows than before (a delete, a filter): stay on a page that has some
  watch(() => list.value?.length ?? 0, (n) => {
    page.value = Math.min(page.value, Math.max(1, Math.ceil(n / pageSize.value)))
  })
  const rows = computed(() => (list.value ?? []).slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
  return { page, pageSize, rows, total: computed(() => list.value?.length ?? 0) }
}
