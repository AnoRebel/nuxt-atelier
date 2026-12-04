<!-- Under a table: which rows are shown ("26–50 of 140"), how many per page (no more than the server's
     `limits.maxPageSize`), and the pages, with first, previous, next and last. crystal-neuo's pagination look. -->
<script setup lang="ts">
import { computed, watch } from 'vue'
import { Select as CnSelect } from '@crystal-neuo/vue'
import { useAtelierAdminSchema } from '../composables/useAtelierAdminSchema'
import { pageSlots } from '../composables/usePaged'
import { useAdminI18n } from '../i18n'
import Icon from './Icon'

const props = withDefaults(defineProps<{ total: number, sizes?: number[] }>(), { sizes: () => [10, 25, 50, 100] })
const page = defineModel<number>('page', { required: true })
const pageSize = defineModel<number>('pageSize', { required: true })
const { t } = useAdminI18n()
const { schema } = useAtelierAdminSchema()

const max = computed(() => schema.value?.maxPageSize ?? Infinity)
// a remembered size the server no longer allows: its largest
watch([max, pageSize], ([m, size]) => {
  if (size > m)
    pageSize.value = m
}, { immediate: true })

const pages = computed(() => Math.max(1, Math.ceil(props.total / pageSize.value)))
// past the end (rows removed elsewhere): the last page
watch(pages, (n) => {
  if (page.value > n)
    page.value = n
})
const first = computed(() => props.total ? (page.value - 1) * pageSize.value + 1 : 0)
const last = computed(() => Math.min(props.total, page.value * pageSize.value))
const sizeOptions = computed(() => [...new Set([...props.sizes.filter(n => n <= max.value), pageSize.value])].toSorted((a, b) => a - b).map(n => ({ value: String(n), label: String(n) })))
const size = computed({
  get: () => String(pageSize.value),
  set: (value: string) => {
    // keep the first row shown in view
    const firstRow = (page.value - 1) * pageSize.value
    pageSize.value = Number(value)
    page.value = Math.floor(firstRow / Number(value)) + 1
  },
})
const go = (p: number) => page.value = Math.min(Math.max(1, p), pages.value)
</script>

<template>
  <div
    class="app-pager"
    data-pager
  >
    <span
      class="app-muted"
      aria-live="polite"
    >{{ t('pager.range', { first, last, total }) }}</span>
    <div class="app-pager__size">
      <span
        class="app-muted"
        aria-hidden="true"
      >{{ t('pager.perPage') }}</span>
      <CnSelect
        v-model="size"
        :options="sizeOptions"
        :aria-label="t('pager.perPage')"
        size="sm"
      />
    </div>
    <nav
      v-if="pages > 1"
      class="cn-pagination cn-pagination--size-sm"
      :aria-label="t('pager.pages')"
    >
      <button
        type="button"
        class="cn-pagination__btn"
        :disabled="page <= 1"
        :aria-label="t('pager.first')"
        :title="t('pager.first')"
        @click="go(1)"
      >
        <Icon name="chevrons-left" />
      </button>
      <button
        type="button"
        class="cn-pagination__btn"
        :disabled="page <= 1"
        :aria-label="t('pager.previous')"
        :title="t('pager.previous')"
        @click="go(page - 1)"
      >
        <Icon name="chevron-left" />
      </button>
      <template
        v-for="(p, i) in pageSlots(page, pages)"
        :key="p === 'gap' ? `gap-${i}` : p"
      >
        <span
          v-if="p === 'gap'"
          class="cn-pagination__gap"
          aria-hidden="true"
        >…</span>
        <button
          v-else
          type="button"
          class="cn-pagination__btn app-pager__page"
          :aria-label="t('pager.page', { page: p })"
          :aria-current="p === page ? 'page' : undefined"
          @click="go(p)"
        >
          <span class="cn-pagination__label">{{ p }}</span>
        </button>
      </template>
      <button
        type="button"
        class="cn-pagination__btn"
        :disabled="page >= pages"
        :aria-label="t('pager.next')"
        :title="t('pager.next')"
        @click="go(page + 1)"
      >
        <Icon name="chevron-right" />
      </button>
      <button
        type="button"
        class="cn-pagination__btn"
        :disabled="page >= pages"
        :aria-label="t('pager.last')"
        :title="t('pager.last')"
        @click="go(pages)"
      >
        <Icon name="chevrons-right" />
      </button>
    </nav>
  </div>
</template>
