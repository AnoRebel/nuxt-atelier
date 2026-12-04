<!-- On a form: its submissions (for roles that manage `forms`), searched and filtered by date, exported as CSV
     or JSON, deleted one by one; and erasing everything someone sent, by their email. -->
<script setup lang="ts">
import type { AdminApiError } from '../types'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, ref, watch } from 'vue'
import { atelierFetch } from '../composables/useAtelierAdmin'
import { refDebounced } from '../composables/debounced'
import { Button as CnButton, Dialog as CnDialog, Input as CnInput } from '@crystal-neuo/vue'
import { useAdminToast } from '../toast'
import { useAdminI18n } from '../i18n'
import Icon from './Icon'
import TablePager from './TablePager.vue'

interface FileInfo { name: string, size: number }
interface Page { fields: { name: string, label: string, type: string }[], items: { id: string, createdAt: string, locale: string, data: Record<string, unknown> }[], total: number }

const props = defineProps<{ id: string }>()
const { t, ago, full } = useAdminI18n()
const toast = useAdminToast()
const client = useQueryClient()
const q = ref('')
const from = ref('')
const to = ref('')
const pageNo = ref(1)
const pageSize = ref(25)
const offset = computed(() => (pageNo.value - 1) * pageSize.value)
const search = refDebounced(q, 300)
const base = computed(() => `/api/_atelier/forms/${encodeURIComponent(props.id)}/submissions`)
const filters = computed(() => ({ ...search.value ? { q: search.value } : {}, ...from.value ? { from: from.value } : {}, ...to.value ? { to: to.value } : {} }))
const queryKey = computed(() => ['atelier', 'form-submissions', props.id, filters.value, offset.value, pageSize.value])
watch(filters, () => pageNo.value = 1)
const page = useQuery({
  queryKey,
  queryFn: () => atelierFetch<Page>(`/forms/${encodeURIComponent(props.id)}/submissions`, { query: { ...filters.value, limit: pageSize.value, offset: offset.value } }),
})
const columns = computed(() => (page.data.value?.fields ?? []).filter(f => f.type !== 'hidden').slice(0, 4))
const exportUrl = (format: 'csv' | 'json') => `${base.value}?${new URLSearchParams({ ...filters.value, format })}`
const shown = (value: unknown) => value && typeof value === 'object' ? (value as FileInfo).name : value === true ? '✓' : value === false ? '' : String(value ?? '')
const isFile = (value: unknown) => !!value && typeof value === 'object' && 'name' in (value as object)

const refresh = () => client.invalidateQueries({ queryKey: ['atelier', 'form-submissions', props.id] })
const remove = useMutation({
  mutationFn: (submission: string) => atelierFetch(`/forms/${encodeURIComponent(props.id)}/submissions/${encodeURIComponent(submission)}`, { method: 'DELETE' }),
  onSuccess: refresh,
  onError: (e: AdminApiError) => toast.add({ color: 'error', title: e.message }),
})

const erasing = ref(false)
const email = ref('')
async function erase() {
  try {
    const { deleted } = await atelierFetch<{ deleted: number }>('/forms/erase', { method: 'POST', body: { email: email.value } })
    toast.add({ color: 'success', title: t('forms.erased', { count: deleted }) })
    email.value = ''
    await refresh()
  }
  catch (e) {
    toast.add({ color: 'error', title: (e as AdminApiError).message })
  }
}
</script>

<template>
  <section
    class="app-comments"
    aria-labelledby="atelier-form-submissions"
    data-form-submissions
  >
    <h2
      id="atelier-form-submissions"
      class="app-section__title"
    >
      {{ t('forms.submissions') }} <span v-if="page.data.value">({{ page.data.value.total }})</span>
    </h2>
    <div class="app-page__toolbar app-submissions__toolbar">
      <CnInput
        v-model="q"
        type="search"
        :aria-label="t('list.search')"
        :placeholder="t('forms.searchPlaceholder')"
        class="app-search"
      >
        <template #start>
          <Icon name="search" />
        </template>
      </CnInput>
      <CnInput
        v-model="from"
        type="date"
        :label="t('forms.from')"
        size="sm"
      />
      <CnInput
        v-model="to"
        type="date"
        :label="t('forms.to')"
        size="sm"
      />
      <div class="app-row app-toolbar__end">
        <a
          class="cn-button cn-button--secondary cn-button--size-sm"
          :href="exportUrl('csv')"
          download
        >
          <Icon name="download" />
          {{ t('forms.exportCsv') }}
        </a>
        <a
          class="cn-button cn-button--ghost cn-button--size-sm"
          :href="exportUrl('json')"
          download
        >{{ t('forms.exportJson') }}</a>
        <CnButton
          variant="ghost"
          size="sm"
          @click="erasing = true"
        >
          {{ t('forms.erase') }}
        </CnButton>
      </div>
    </div>
    <p v-if="page.data.value && !page.data.value.items.length">
      {{ t('forms.none') }}
    </p>
    <div
      v-else-if="page.data.value"
      class="app-table-wrap"
    >
      <table class="cn-table cn-table--default cn-table--size-sm app-stack-table">
        <thead>
          <tr>
            <th scope="col">
              {{ t('forms.submitted') }}
            </th>
            <th
              v-for="column in columns"
              :key="column.name"
              scope="col"
            >
              {{ column.label }}
            </th>
            <th scope="col">
              <span class="sr-only">{{ t('common.actions') }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="item in page.data.value.items"
            :key="item.id"
          >
            <td>
              <time
                :datetime="item.createdAt"
                :title="full(item.createdAt)"
              >{{ ago(item.createdAt) }}</time>
            </td>
            <td
              v-for="column in columns"
              :key="column.name"
              :data-label="column.label"
            >
              <a
                v-if="isFile(item.data[column.name])"
                :href="`${base}/${encodeURIComponent(item.id)}/files/${encodeURIComponent(column.name)}`"
                download
              >{{ shown(item.data[column.name]) }}</a>
              <template v-else>
                {{ shown(item.data[column.name]) }}
              </template>
            </td>
            <td class="app-actions-cell">
              <CnButton
                variant="ghost"
                size="sm"
                @click="remove.mutate(item.id)"
              >
                {{ t('common.delete') }}
              </CnButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <TablePager
      v-if="page.data.value?.total"
      v-model:page="pageNo"
      v-model:page-size="pageSize"
      :total="page.data.value.total"
    />
    <CnDialog
      v-model:open="erasing"
      :title="t('forms.eraseTitle')"
      :description="t('forms.eraseBody')"
      :confirm-label="t('forms.erase')"
      variant="destructive"
      @confirm="erase"
    >
      <CnInput
        v-model="email"
        type="email"
        :label="t('common.email')"
      />
    </CnDialog>
  </section>
</template>
