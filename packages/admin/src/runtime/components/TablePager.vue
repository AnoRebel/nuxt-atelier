<!-- Under a table: which rows are shown ("26–50 of 140"), how many per page, and the pages. -->
<script setup lang="ts">
import { computed } from 'vue'
import { Pagination as CnPagination, Select as CnSelect } from '@crystal-neuo/vue'
import { useAdminI18n } from '../i18n'

const props = withDefaults(defineProps<{ total: number, sizes?: number[] }>(), { sizes: () => [10, 25, 50, 100] })
const page = defineModel<number>('page', { required: true })
const pageSize = defineModel<number>('pageSize', { required: true })
const { t } = useAdminI18n()

const pages = computed(() => Math.max(1, Math.ceil(props.total / pageSize.value)))
const first = computed(() => props.total ? (page.value - 1) * pageSize.value + 1 : 0)
const last = computed(() => Math.min(props.total, page.value * pageSize.value))
const sizeOptions = computed(() => [...new Set([...props.sizes, pageSize.value])].toSorted((a, b) => a - b).map(n => ({ value: String(n), label: String(n) })))
const size = computed({
  get: () => String(pageSize.value),
  set: (value: string) => {
    // keep the first row shown in view
    const firstRow = (page.value - 1) * pageSize.value
    pageSize.value = Number(value)
    page.value = Math.floor(firstRow / Number(value)) + 1
  },
})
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
    <CnPagination
      v-if="pages > 1"
      v-model:page="page"
      :page-count="pages"
      size="sm"
    />
  </div>
</template>
