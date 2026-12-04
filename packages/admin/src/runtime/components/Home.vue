<!-- The admin home: pending migrations, failed jobs (with retry), the user's drafts, upcoming schedules,
     recent activity, and the content types. Replace it with app/atelier-admin/Home.vue. -->
<script setup lang="ts">
import type { Dashboard } from '../composables/useAtelierDashboard'
import type { AdminApiError, AdminUser } from '../types'
import { useQuery } from '@tanstack/vue-query'
import { computed, ref, watch } from 'vue'
import { NuxtLink } from '#components'
import { atelierFetch, useAtelierAdmin } from '../composables/useAtelierAdmin'
import { useAtelierAdminSchema } from '../composables/useAtelierAdminSchema'
import { titleField } from '../composables/useAtelierCollection'
import { useAtelierDashboard } from '../composables/useAtelierDashboard'
import { humanize, singularLabel, useAtelierNavigation } from '../composables/useAtelierNavigation'
import { useAtelierSession } from '../composables/useAtelierSession'
import type { DashboardWidget } from '../branding'
import { useBranding } from '../branding'
import { Alert as CnAlert, Badge as CnBadge, Button as CnButton, Checkbox as CnCheckbox, Modal as CnModal } from '@crystal-neuo/vue'
import { useAdminToast } from '../toast'
import Icon from './Icon'
import Page from './Page.vue'
import { useAdminI18n } from '../i18n'

const { t, ago, full } = useAdminI18n()

const { to } = useAtelierAdmin()
const { items } = useAtelierNavigation()
const { user } = useAtelierSession()
const { schema } = useAtelierAdminSchema()
const { dashboard, retry } = useAtelierDashboard()
const toast = useAdminToast()
// the widgets app config picks (`atelierAdmin.dashboard`), in its order, minus those this person hid (this browser)
const branding = useBranding()
const HIDDEN = 'atelier-admin-dashboard-hidden'
const hidden = ref<string[]>(readHidden())
function readHidden(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(HIDDEN) ?? '[]')
    return Array.isArray(list) ? list : []
  }
  catch {
    return []
  }
}
watch(hidden, (list) => {
  try {
    localStorage.setItem(HIDDEN, JSON.stringify(list))
  }
  catch {
    // storage blocked: the choice lasts until the page closes
  }
})
const customizing = ref(false)
// recent activity is only for administrators: not offered to the others
const choices = computed(() => branding.value.dashboard.filter(w => w !== 'activity' || dashboard.value?.activity))
const setShown = (name: DashboardWidget, on: boolean) => hidden.value = on ? hidden.value.filter(w => w !== name) : [...hidden.value, name]
const widgets = computed(() => branding.value.dashboard.filter(w => !hidden.value.includes(w)))
const shown = (name: DashboardWidget) => widgets.value.includes(name)
const order = (name: DashboardWidget) => ({ order: widgets.value.indexOf(name) })

const typeLabel = (name: string) => schema.value?.collections.find(c => c.name === name)?.labels?.plural
  ?? schema.value?.singletons.find(s => s.name === name)?.label ?? humanize(name)
const entryTitle = (type: string, data: Record<string, unknown>) => {
  const key = titleField(schema.value?.collections.find(c => c.name === type))
  return String((key && data[key]) || t('common.untitled'))
}
const link = (type: string, id: string, singleton = false) => singleton ? to('singletons', type) : to('collections', type, id)
const failed = computed(() => dashboard.value?.failedJobs ?? [])
// back-to-back repeats (the same action by the same person on the same thing) as one line, with a count
const activity = computed(() => (dashboard.value?.activity ?? []).reduce<{ item: NonNullable<Dashboard['activity']>[number], count: number }[]>((runs, a) => {
  const last = runs.at(-1)?.item
  if (last && last.action === a.action && last.actorId === a.actorId && last.target?.type === a.target?.type && last.target?.id === a.target?.id)
    runs.at(-1)!.count++
  else
    runs.push({ item: a, count: 1 })
  return runs
}, []))

// recent activity in words: what happened ("Post published"), and who did it, from the users list
const people = useQuery({
  queryKey: ['atelier', 'users'],
  queryFn: () => atelierFetch<AdminUser[]>('/users'),
  enabled: computed(() => !!dashboard.value?.activity?.length && !!schema.value?.capabilities.includes('users')),
})
const actor = (id: string | null) => {
  const person = id ? people.data.value?.find(u => u.id === id) : undefined
  return person ? person.name || person.email : undefined
}
function happened(a: { action: string, target?: { type: string } | null }) {
  const collection = a.target && schema.value?.collections.find(c => c.name === a.target!.type)
  const singleton = a.target && schema.value?.singletons.find(s => s.name === a.target!.type)
  const type = collection ? singularLabel(collection) : singleton ? (singleton.label ?? humanize(singleton.name)) : t('home.entry')
  const key = `home.action.${a.action}`
  const text = t(key, { type })
  return text === key ? a.action : text // an action this admin doesn't know (newer server): as it's named
}

async function retryJob(id: string) {
  try {
    await retry.mutateAsync(id)
    toast.add({ color: 'success', title: t('home.queuedAgain') })
  }
  catch (e) {
    toast.add({ color: 'error', title: t('home.notRetried'), description: (e as AdminApiError).message })
  }
}
</script>

<template>
  <Page
    :title="t('nav.dashboard')"
    :description="t('home.signedInAs', { name: user?.name || user?.email })"
  >
    <template
      v-if="choices.length"
      #actions
    >
      <CnButton
        variant="ghost"
        size="sm"
        data-customize
        @click="customizing = true"
      >
        <Icon name="settings" />
        {{ t('home.customize') }}
      </CnButton>
    </template>
    <CnAlert
      v-if="dashboard?.pendingMigrations"
      variant="warning"
      :title="t('home.migrationsTitle')"
      data-widget="migrations"
    >
      {{ t('home.migrations', { count: dashboard.pendingMigrations }) }}
    </CnAlert>

    <section
      v-if="failed.length"
      class="app-section"
      data-widget="failed-jobs"
    >
      <h2 class="app-section__title">
        <Icon name="triangle-alert" /> {{ t('home.failedJobs') }}
      </h2>
      <div class="app-table-wrap">
        <table class="cn-table app-stack-table">
          <caption class="sr-only">
            {{ t('home.failedJobs') }}
          </caption>
          <thead>
            <tr>
              <th scope="col">
                {{ t('home.job') }}
              </th>
              <th scope="col">
                {{ t('home.error') }}
              </th>
              <th scope="col">
                {{ t('home.lastTried') }}
              </th>
              <th scope="col">
                <span class="sr-only">{{ t('common.actions') }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="job in failed"
              :key="job.id"
            >
              <td><code>{{ job.name }}</code></td>
              <td :data-label="t('home.error')">
                {{ job.lastError ?? '—' }}
              </td>
              <td :data-label="t('home.lastTried')">
                {{ full(job.runAt) }} ({{ t('home.tries', { count: job.attempts }) }})
              </td>
              <td class="app-actions-cell">
                <CnButton
                  size="sm"
                  variant="secondary"
                  :aria-label="t('home.retryJob', { name: job.name })"
                  @click="retryJob(job.id)"
                >
                  {{ t('home.retry') }}
                </CnButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div class="app-widgets">
      <section
        v-if="shown('drafts')"
        class="app-section cn-card cn-card--raised cn-card--size-md"
        :style="order('drafts')"
        data-widget="drafts"
      >
        <h2 class="app-section__title">
          {{ t('home.drafts') }}
        </h2>
        <ul
          v-if="dashboard?.drafts.length"
          class="app-list"
        >
          <li
            v-for="d in dashboard.drafts"
            :key="`${d.type}/${d.id}`"
          >
            <NuxtLink :to="link(d.type, d.id)">
              {{ entryTitle(d.type, d.data) }}
            </NuxtLink>
            <span class="app-muted"> · {{ typeLabel(d.type) }} · <time
              :datetime="d.updatedAt"
              :title="full(d.updatedAt)"
            >{{ ago(d.updatedAt) }}</time></span>
            <CnBadge
              v-if="d.publishedVersion !== null"
              variant="warning"
              size="sm"
            >
              {{ t('status.changed') }}
            </CnBadge>
          </li>
        </ul>
        <p
          v-else
          class="app-muted"
        >
          {{ t('home.noDrafts') }}
        </p>
      </section>

      <section
        v-if="shown('scheduled')"
        class="app-section cn-card cn-card--raised cn-card--size-md"
        :style="order('scheduled')"
        data-widget="scheduled"
      >
        <h2 class="app-section__title">
          {{ t('home.scheduled') }}
        </h2>
        <ul
          v-if="dashboard?.scheduled.length"
          class="app-list"
        >
          <li
            v-for="s in dashboard.scheduled"
            :key="`${s.type}/${s.id}/${s.action}`"
          >
            <CnBadge
              :variant="s.action === 'publish' ? 'success' : 'neutral'"
              size="sm"
            >
              {{ s.action === 'publish' ? t('list.publish') : t('list.unpublish') }}
            </CnBadge>
            <NuxtLink :to="link(s.type, s.id, s.singleton)">
              {{ typeLabel(s.type) }}{{ s.singleton ? '' : ` · ${s.id}` }}
            </NuxtLink>
            <span class="app-muted"> · <time
              :datetime="s.runAt"
              :title="full(s.runAt)"
            >{{ ago(s.runAt) }}</time></span>
          </li>
        </ul>
        <p
          v-else
          class="app-muted"
        >
          {{ t('home.nothingScheduled') }}
        </p>
      </section>

      <section
        v-if="dashboard?.activity && shown('activity')"
        class="app-section cn-card cn-card--raised cn-card--size-md"
        :style="order('activity')"
        data-widget="activity"
      >
        <h2 class="app-section__title">
          {{ t('home.activity') }}
        </h2>
        <ul
          v-if="activity.length"
          class="app-list"
        >
          <li
            v-for="{ item: a, count } in activity"
            :key="a.id"
          >
            {{ happened(a) }}<span
              v-if="count > 1"
              class="app-muted"
            > ×{{ count }}</span>
            <span
              v-if="actor(a.actorId)"
              class="app-muted"
            > · {{ t('home.by', { name: actor(a.actorId) }) }}</span>
            <span class="app-muted"> · <time
              :datetime="a.at"
              :title="full(a.at)"
            >{{ ago(a.at) }}</time></span>
          </li>
        </ul>
        <p
          v-else
          class="app-muted"
        >
          {{ t('home.noActivity') }}
        </p>
      </section>

      <ul
        v-if="shown('shortcuts')"
        class="app-cards app-widgets__wide"
        :style="order('shortcuts')"
        data-widget="shortcuts"
      >
        <li
          v-for="item in items.filter(i => i.group)"
          :key="item.to"
        >
          <NuxtLink
            :to="item.to"
            class="cn-card cn-card--glass cn-card--size-sm app-card-link"
          >
            <Icon :name="item.icon" />
            {{ item.label }}
          </NuxtLink>
        </li>
      </ul>
    </div>
    <CnModal
      v-model:open="customizing"
      :title="t('home.customize')"
      size="sm"
    >
      <div class="app-stack">
        <CnCheckbox
          v-for="name in choices"
          :key="name"
          :checked="!hidden.includes(name)"
          :label="t(`home.widget.${name}`)"
          @update:checked="(on: boolean) => setShown(name, on)"
        />
      </div>
      <div class="cn-modal__actions">
        <CnButton @click="customizing = false">
          {{ t('common.done') }}
        </CnButton>
      </div>
    </CnModal>
  </Page>
</template>
