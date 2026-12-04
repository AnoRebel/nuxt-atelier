<!-- A collection's entries: search, sortable columns the viewer picks, bulk publish, unpublish, delete and
     export (failures reported per entry), and pages. -->
<script setup lang="ts">
import type { BulkResult } from '../composables/useAtelierCollection'
import type { Entry } from '../types'
import { computed, ref, watch } from 'vue'
import { NuxtLink } from '#components'
import { navigateTo } from '#imports'
import { useAtelierAdmin } from '../composables/useAtelierAdmin'
import { useAtelierAdminSchema } from '../composables/useAtelierAdminSchema'
import { titleField, useAtelierCollection } from '../composables/useAtelierCollection'
import { humanize } from '../composables/useAtelierNavigation'
import { Badge as CnBadge, Button as CnButton, Checkbox as CnCheckbox, Input as CnInput, Menu as CnMenu, Modal as CnModal, Pagination as CnPagination, SegmentedControl as CnSegmentedControl, Select as CnSelect, Skeleton as CnSkeleton } from '@crystal-neuo/vue'
import { useAdminToast } from '../toast'
import Icon from './Icon'
import NotFound from './NotFound.vue'
import Page from './Page.vue'
import { useAdminI18n } from '../i18n'

const props = defineProps<{ name: string }>()
const { t, ago, full } = useAdminI18n()
const { to } = useAtelierAdmin()
const toast = useAdminToast()
const list = useAtelierCollection(() => props.name)
const { type, state } = list
const { schema } = useAtelierAdminSchema()
// localized collections: which locale's versions to list
const locales = computed(() => schema.value?.locales.codes ?? [])
const localeOptions = computed(() => locales.value.map(code => ({ value: code, label: code.toUpperCase() })))
const localeChoice = computed({ get: () => state.locale ?? schema.value?.locales.default ?? '', set: (code: string) => state.locale = code })
const selection = ref(new Set<string>())
const columnsOpen = ref(false)
watch(() => list.entries.value, () => selection.value = new Set())
// a collection an adapter serves has no list here: its entries are opened by id
const externalId = ref('')
const openById = () => navigateTo(to('collections', props.name, externalId.value.trim()))

// versioned collections: all entries, or one publish state
const statusFilter = computed({ get: () => state.status ?? '', set: (v: string) => state.status = (v || undefined) as typeof state.status })
const statusOptions = computed(() => [
  { value: '', label: t('list.all') },
  { value: 'draft', label: t('status.draft') },
  { value: 'published', label: t('status.published') },
  { value: 'changed', label: t('status.changed') },
])
// collections with a media field: cards with each entry's image, if the viewer picks them
const imageField = computed(() => Object.entries(type.value?.fields ?? {}).find(([, f]) => f.type === 'media')?.[0])
const grid = computed(() => !!imageField.value && state.view === 'grid')
function image(entry: Entry) {
  const value = entry.data[imageField.value!]
  const item = entry.media?.[String(Array.isArray(value) ? value[0] : value)]
  return item?.mime.startsWith('image/') ? item : undefined
}
// a width the app's `media.widths` leaves out (or no image variants): the file itself
const original = (e: Event, url: string) => (e.target as HTMLImageElement).src.endsWith(url) || ((e.target as HTMLImageElement).src = url)
const cardTitle = (entry: Entry) => text(entry.data[titleField(type.value) ?? state.columns[0] ?? '']) || t('common.untitled')
const label = (key: string) => type.value?.fields[key]?.label ?? humanize(key)
const title = computed(() => type.value?.labels?.plural ?? humanize(props.name))
const selected = computed(() => list.entries.value.filter(e => selection.value.has(e.id)))
const allSelected = computed(() => list.entries.value.length > 0 && selected.value.length === list.entries.value.length)
function toggle(id: string, on: boolean) {
  const next = new Set(selection.value)
  if (on)
    next.add(id)
  else
    next.delete(id)
  selection.value = next
}
const toggleAll = (on: boolean) => selection.value = new Set(on ? list.entries.value.map(e => e.id) : [])

const status = (e: Entry) => e.publishedVersion === null
  ? { label: t('status.draft'), variant: 'neutral' as const }
  : e.publishedVersion === e.version ? { label: t('status.published'), variant: 'success' as const } : { label: t('status.changed'), variant: 'warning' as const }
const text = (value: unknown) => value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value)
const sortBy = (key: string) => state.sort = state.sort === key ? `-${key}` : key
const sortState = (key: string) => state.sort === key ? 'ascending' : state.sort === `-${key}` ? 'descending' : undefined
const columnChoices = computed(() => Object.entries(type.value?.fields ?? {})
  .filter(([, f]) => !['blocks', 'richText', 'object', 'repeater', 'json'].includes(f.type))
  .map(([key]) => key))
const setColumn = (key: string, on: boolean) => state.columns = on ? [...state.columns, key] : state.columns.filter(c => c !== key)

function report(action: string, result: BulkResult) {
  selection.value = new Set()
  if (result.failed.length)
    toast.add({ color: 'error', title: t('list.failed', { action, failed: result.failed.length, total: result.failed.length + result.succeeded.length }), description: result.failed.map(f => f.error.message).join('\n') })
  else
    toast.add({ color: 'success', title: t('list.done', { action, count: result.succeeded.length }) })
}
function download(format: 'json' | 'csv') {
  const blob = new Blob([list.exportEntries(selected.value.length ? selected.value : list.entries.value, format)], { type: format === 'json' ? 'application/json' : 'text/csv' })
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${props.name}.${format}` })
  a.click()
  URL.revokeObjectURL(a.href)
}
const bulk = computed(() => [
  ...type.value?.can.publish && type.value.versioned
    ? [
        { label: t('list.publish'), onSelect: async () => report(t('list.publish'), await list.publish.mutateAsync(selected.value)) },
        { label: t('list.unpublish'), onSelect: async () => report(t('list.unpublish'), await list.unpublish.mutateAsync(selected.value)) },
      ]
    : [],
  { label: t('list.exportJson'), onSelect: () => download('json') },
  { label: t('list.exportCsv'), onSelect: () => download('csv') },
  ...type.value?.can.delete ? [{ separator: true as const }, { label: t('common.delete'), danger: true, onSelect: async () => report(t('common.delete'), await list.remove.mutateAsync(selected.value)) }] : [],
])
</script>

<template>
  <NotFound v-if="!type" />
  <Page
    v-else
    :title="title"
    :icon="type.admin?.icon"
  >
    <template #actions>
      <NuxtLink
        v-if="type.can.create"
        :to="type.localized ? `${to('collections', name, 'new')}?locale=${localeChoice}` : to('collections', name, 'new')"
        class="cn-button cn-button--primary cn-button--size-md"
        data-tour="new"
      >
        <Icon name="plus" />
        {{ t('list.new') }}
      </NuxtLink>
    </template>
    <template
      v-if="!type.adapter"
      #toolbar
    >
      <CnSelect
        v-if="type.localized && locales.length > 1"
        v-model="localeChoice"
        :label="t('list.locale')"
        :options="localeOptions"
      />
      <CnInput
        v-model="state.search"
        type="search"
        :aria-label="t('list.search')"
        :placeholder="t('list.searchIn', { type: title.toLowerCase() })"
        class="app-search"
      >
        <template #start>
          <Icon name="search" />
        </template>
      </CnInput>
      <CnSegmentedControl
        v-if="type.versioned"
        v-model="statusFilter"
        :label="t('list.status')"
        :options="statusOptions"
        size="sm"
        class="app-status-filter"
        data-tour="status"
      />
      <div class="app-row">
        <CnMenu
          v-if="selected.length"
          :items="bulk"
          trigger-variant="secondary"
        >
          <template #trigger>
            {{ t('list.selected', { count: selected.length }) }}
            <Icon name="chevron-down" />
          </template>
        </CnMenu>
        <div
          v-if="imageField"
          class="app-view-switch"
          role="group"
          :aria-label="t('list.view')"
        >
          <button
            type="button"
            class="app-icon-button"
            :aria-pressed="!grid"
            :aria-label="t('list.viewList')"
            :title="t('list.viewList')"
            @click="state.view = 'list'"
          >
            <Icon name="list" />
          </button>
          <button
            type="button"
            class="app-icon-button"
            :aria-pressed="grid"
            :aria-label="t('list.viewGrid')"
            :title="t('list.viewGrid')"
            @click="state.view = 'grid'"
          >
            <Icon name="layout-grid" />
          </button>
        </div>
        <CnButton
          v-if="!grid"
          variant="secondary"
          data-tour="columns"
          @click="columnsOpen = true"
        >
          <Icon name="columns-3" />
          {{ t('list.columns') }}
        </CnButton>
      </div>
    </template>

    <!-- an adapter's content is listed in its own backend: open an entry by its id -->
    <form
      v-if="type.adapter"
      class="app-form"
      data-external
      @submit.prevent="openById"
    >
      <p class="app-muted">
        {{ t('list.external', { adapter: type.adapter }) }}
      </p>
      <CnInput
        v-model="externalId"
        :label="t('list.externalId')"
        required
      />
      <div class="app-form__actions">
        <CnButton type="submit">
          {{ t('list.open') }}
        </CnButton>
      </div>
    </form>
    <template v-else>
      <div
        v-if="grid && list.loading.value"
        class="app-entry-grid"
        aria-busy="true"
      >
        <CnSkeleton
          v-for="i in 6"
          :key="i"
          variant="block"
          class="app-entry-card__skeleton"
        />
      </div>
      <div
        v-else-if="grid && !list.entries.value.length"
        class="app-empty"
      >
        <Icon name="files" />
        <p class="app-empty__title">
          {{ state.search || state.status ? t('list.noMatches') : t('list.empty') }}
        </p>
      </div>
      <ul
        v-else-if="grid"
        class="app-entry-grid"
        :aria-label="title"
      >
        <li
          v-for="entry in list.entries.value"
          :key="entry.id"
          class="cn-card cn-card--raised app-entry-card"
          :aria-selected="selection.has(entry.id)"
        >
          <NuxtLink
            :to="to('collections', name, entry.id)"
            class="app-entry-card__media"
            tabindex="-1"
            aria-hidden="true"
          >
            <img
              v-if="image(entry)"
              :src="`${image(entry)!.url}?w=640`"
              alt=""
              loading="lazy"
              @error="original($event, image(entry)!.url)"
            >
            <Icon
              v-else
              name="image"
            />
          </NuxtLink>
          <div class="app-entry-card__body">
            <CnCheckbox
              :checked="selection.has(entry.id)"
              :label="t('list.select')"
              class="app-check"
              @update:checked="(on: boolean) => toggle(entry.id, on)"
            />
            <NuxtLink
              :to="to('collections', name, entry.id)"
              class="app-entry-card__title"
            >
              {{ cardTitle(entry) }}
            </NuxtLink>
          </div>
          <div class="app-entry-card__meta">
            <CnBadge
              :variant="status(entry).variant"
              size="sm"
            >
              {{ status(entry).label }}
            </CnBadge>
            <time
              :datetime="entry.updatedAt"
              :title="full(entry.updatedAt)"
            >{{ ago(entry.updatedAt) }}</time>
          </div>
        </li>
      </ul>
      <div
        v-else
        class="app-table-wrap"
      >
        <table class="cn-table app-list-table">
          <caption class="sr-only">
            {{ title }}
          </caption>
          <thead>
            <tr>
              <th scope="col">
                <CnCheckbox
                  :checked="allSelected"
                  :indeterminate="!!selected.length && !allSelected"
                  :label="t('list.selectAll')"
                  class="app-check"
                  @update:checked="toggleAll"
                />
              </th>
              <th
                v-for="key in state.columns"
                :key="key"
                scope="col"
                :aria-sort="sortState(key)"
              >
                <button
                  type="button"
                  class="app-sort"
                  @click="sortBy(key)"
                >
                  {{ label(key) }}
                  <Icon
                    v-if="sortState(key)"
                    :name="sortState(key) === 'ascending' ? 'chevron-up' : 'chevron-down'"
                  />
                </button>
              </th>
              <th scope="col">
                {{ t('list.status') }}
              </th>
              <th
                scope="col"
                :aria-sort="sortState('_updatedAt')"
              >
                <button
                  type="button"
                  class="app-sort"
                  @click="sortBy('_updatedAt')"
                >
                  {{ t('list.updated') }}
                  <Icon
                    v-if="sortState('_updatedAt')"
                    :name="sortState('_updatedAt') === 'ascending' ? 'chevron-up' : 'chevron-down'"
                  />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="list.loading.value">
              <td :colspan="state.columns.length + 3">
                <div
                  class="app-stack"
                  aria-busy="true"
                >
                  <CnSkeleton
                    v-for="i in 5"
                    :key="i"
                    variant="block"
                  />
                </div>
              </td>
            </tr>
            <tr v-else-if="!list.entries.value.length">
              <td :colspan="state.columns.length + 3">
                <div class="app-empty">
                  <Icon name="files" />
                  <p class="app-empty__title">
                    {{ state.search || state.status ? t('list.noMatches') : t('list.empty') }}
                  </p>
                </div>
              </td>
            </tr>
            <tr
              v-for="entry in list.entries.value"
              v-else
              :key="entry.id"
              :aria-selected="selection.has(entry.id)"
            >
              <td>
                <CnCheckbox
                  :checked="selection.has(entry.id)"
                  :label="t('list.select')"
                  class="app-check"
                  @update:checked="(on: boolean) => toggle(entry.id, on)"
                />
              </td>
              <td
                v-for="(key, i) in state.columns"
                :key="key"
                :data-label="i === 0 ? undefined : label(key)"
                :class="{ 'app-list-table__title': i === 0 }"
              >
                <NuxtLink
                  v-if="i === 0"
                  :to="to('collections', name, entry.id)"
                >
                  {{ text(entry.data[key]) || t('common.untitled') }}
                </NuxtLink>
                <template v-else>
                  {{ text(entry.data[key]) }}
                </template>
              </td>
              <td :data-label="t('list.status')">
                <CnBadge
                  :variant="status(entry).variant"
                  size="sm"
                >
                  {{ status(entry).label }}
                </CnBadge>
              </td>
              <td :data-label="t('list.updated')">
                <time
                  :datetime="entry.updatedAt"
                  :title="full(entry.updatedAt)"
                >{{ ago(entry.updatedAt) }}</time>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="app-row app-row--between">
        <span class="app-muted">{{ list.total.value === 1 ? t('list.countOne') : t('list.count', { count: list.total.value }) }}</span>
        <CnPagination
          v-if="list.pages.value > 1"
          v-model:page="state.page"
          :page-count="list.pages.value"
        />
      </div>
    </template>

    <CnModal
      v-model:open="columnsOpen"
      :title="t('list.columns')"
      size="sm"
    >
      <div class="app-stack">
        <CnCheckbox
          v-for="key in columnChoices"
          :key="key"
          :checked="state.columns.includes(key)"
          :label="label(key)"
          @update:checked="(on: boolean) => setColumn(key, on)"
        />
      </div>
      <div class="cn-modal__actions">
        <CnButton @click="columnsOpen = false">
          {{ t('common.done') }}
        </CnButton>
      </div>
    </CnModal>
  </Page>
</template>
