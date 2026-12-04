<!-- The signed-in frame (the licenses app's shell). The viewer's appearance decides the layout:
       nav: sidebar  → a sidebar (attached, icon rail or floating panel) and a glass top bar for actions
       nav: top      → every section in the glass top bar
       narrow screen → navigation opens from a menu button in a drawer -->
<script setup lang="ts">
import type { NavigationItem } from '../composables/useAtelierNavigation'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { NuxtLink } from '#components'
import { navigateTo, useRoute } from '#imports'
import { useAppearance } from '../appearance'
import { useBranding } from '../branding'
import { useQueryClient } from '@tanstack/vue-query'
import { chooseSite, useAtelierAdmin } from '../composables/useAtelierAdmin'
import { useAtelierAdminSchema } from '../composables/useAtelierAdminSchema'
import { Select as CnSelect, Drawer as CnDrawer, Menu as CnMenu } from '@crystal-neuo/vue'
import { useAtelierNavigation } from '../composables/useAtelierNavigation'
import { useAtelierSession } from '../composables/useAtelierSession'
import { useOverrides } from '../overrides'
import Brand from './Brand.vue'
import GlobalSearch from './GlobalSearch.vue'
import Icon from './Icon'
import NotificationBell from './NotificationBell.vue'
import PasskeysModal from './PasskeysModal.vue'
import { useAdminI18n } from '../i18n'
import { hasSeen, startTour, tourOptions } from '../tours'

const { t } = useAdminI18n()
const shell = useTemplateRef<HTMLElement>('shell')

const route = useRoute()
const { base, passkeys } = useAtelierAdmin()
const { appearance, set, openModal } = useAppearance()
const brand = useOverrides()('Brand', Brand)
const { items } = useAtelierNavigation()
const { user, signOut } = useAtelierSession()

// with several sites the user may reach: which one the admin works on
const { schema } = useAtelierAdminSchema()
const client = useQueryClient()
const sites = computed(() => (schema.value?.sites ?? []).map(s => ({ value: s.name, label: s.label })))
async function switchSite(site: string) {
  chooseSite(site)
  client.removeQueries({ predicate: q => q.queryKey[1] !== 'me' })
  await navigateTo(base)
}

const nav = computed(() => appearance.value.nav)
const sidebar = computed(() => appearance.value.sidebar)
const rail = computed(() => nav.value === 'sidebar' && sidebar.value === 'rail')

// one group per `group`: the dashboard on its own, then app config's `navigation.groups` in that order, then
// the others in the order they first appear
const branding = useBranding()
const groups = computed(() => {
  const byGroup = new Map<string, NavigationItem[]>()
  for (const item of items.value)
    byGroup.set(item.group ?? '', [...byGroup.get(item.group ?? '') ?? [], item])
  const order = branding.value.groups
  const rank = (label: string) => label === '' ? -1 : order.includes(label) ? order.indexOf(label) : order.length
  return [...byGroup].map(([label, list]) => ({ label, items: list })).toSorted((a, b) => rank(a.label) - rank(b.label))
})
const isCurrent = (item: NavigationItem) => item.to === base ? route.path === base || route.path === `${base}/` : route.path === item.to || route.path.startsWith(`${item.to}/`)

const drawerOpen = ref(false)
const searching = ref(false)
watch(() => route.fullPath, () => (drawerOpen.value = false))
const toggleRail = () => set({ sidebar: sidebar.value === 'rail' ? 'floating' : 'rail' })

/** Top-bar menus: a group of one is a plain link, a larger group opens a menu. */
const topEntries = computed(() => groups.value.map(g => ({
  group: g,
  current: g.items.some(isCurrent),
  menu: g.items.map(i => ({ label: i.label, onSelect: () => navigateTo(i.to) })),
})))
// the current page's tour: from the account menu, and by itself on a person's first visit
const tours = tourOptions()
const tour = computed(() => {
  const path = route.path.slice(base.length).replace(/\/$/, '')
  return !tours ? undefined : path === '' ? 'home' as const : /^\/collections\/[^/]+$/.test(path) ? 'list' as const : /^\/(?:collections\/[^/]+\/[^/]+|singletons\/[^/]+)$/.test(path) ? 'entry' as const : undefined
})
// pages without a tour of their own: the admin's general one (the dashboard's, where its steps are shown)
const tourNow = () => tours && shell.value && startTour(tour.value ?? 'home', shell.value, t)
if (tours && tours.auto && !navigator.webdriver) { // not in automated browsers (end-to-end tests)
  watch(tour, async (name) => {
    if (!name || hasSeen(name))
      return
    await nextTick()
    // once the page has loaded (nothing busy), if the person is still on it
    for (let i = 0; i < 25 && shell.value?.querySelector('[aria-busy="true"]'); i++)
      await new Promise(resolve => setTimeout(resolve, 200))
    await new Promise(resolve => setTimeout(resolve, 300))
    if (tour.value === name && !hasSeen(name))
      void tourNow()
  }, { immediate: true })
}

const passkeysOpen = ref(false)
const account = computed(() => [
  ...tours ? [{ label: t('tour.start'), onSelect: () => void tourNow() }] : [],
  { label: t('common.appearance'), onSelect: openModal },
  ...passkeys ? [{ label: t('passkeys.title'), onSelect: () => (passkeysOpen.value = true) }] : [],
  { separator: true as const },
  { label: t('nav.signOut'), onSelect: () => signOut.mutate() },
])
// the account menu's actions in the command palette too
const commands = computed(() => account.value.filter((a): a is Extract<typeof a, { label: string }> => 'label' in a))
</script>

<template>
  <div
    ref="shell"
    class="app-shell"
    :data-nav="nav"
    :data-sidebar="sidebar"
    :data-content-width="appearance.width"
  >
    <a
      class="app-skip-link"
      href="#atelier-main"
    >Skip to content</a>

    <aside
      v-if="nav === 'sidebar'"
      class="app-side"
      :class="{ 'cn-glass': sidebar !== 'expanded' }"
      :aria-label="t('nav.label')"
    >
      <div class="app-side__head">
        <component
          :is="brand"
          :compact="rail"
        />
      </div>
      <nav
        class="app-nav"
        :aria-label="t('nav.label')"
        data-tour="nav"
      >
        <div
          v-for="g in groups"
          :key="g.label"
        >
          <p
            v-if="g.label"
            class="app-nav__label"
          >
            {{ g.label }}
          </p>
          <ul class="app-nav__group">
            <li
              v-for="item in g.items"
              :key="item.to"
            >
              <NuxtLink
                :to="item.to"
                class="app-nav__link"
                :aria-current="isCurrent(item) ? 'page' : undefined"
                :title="rail ? item.label : undefined"
              >
                <Icon :name="item.icon" />
                <span class="app-nav__text">{{ item.label }}</span>
              </NuxtLink>
            </li>
          </ul>
        </div>
      </nav>
      <div class="app-side__foot">
        <CnMenu
          :items="account"
          trigger-variant="ghost"
          class="app-account"
          data-tour="account"
        >
          <template #trigger>
            <span
              class="app-account__initial"
              aria-hidden="true"
            >{{ (user?.name || user?.email || '?').trim().charAt(0).toUpperCase() }}</span>
            <span class="app-account__text"><span class="app-account__name">{{ user?.name || user?.email }}</span><span
              v-if="user?.name && user.email"
              class="app-account__detail"
            >{{ user.email }}</span></span>
          </template>
        </CnMenu>
      </div>
    </aside>

    <div class="app-column">
      <header class="app-topbar cn-glass">
        <button
          type="button"
          class="app-icon-button app-menu-toggle"
          data-tour="nav"
          :aria-label="t('nav.open')"
          :aria-expanded="drawerOpen"
          @click="drawerOpen = true"
        >
          <Icon name="menu" />
        </button>
        <button
          v-if="nav === 'sidebar'"
          type="button"
          class="app-icon-button app-rail-toggle"
          :aria-label="rail ? t('nav.expand') : t('nav.collapse')"
          :aria-pressed="rail"
          @click="toggleRail"
        >
          <Icon :name="rail ? 'panel-left-open' : 'panel-left-close'" />
        </button>
        <template v-if="nav === 'top'">
          <component :is="brand" />
          <nav
            class="app-topbar__nav"
            :aria-label="t('nav.label')"
            data-tour="nav"
          >
            <template
              v-for="e in topEntries"
              :key="e.group.label"
            >
              <NuxtLink
                v-if="e.group.items.length === 1"
                :to="e.group.items[0]!.to"
                class="app-nav__link"
                :aria-current="isCurrent(e.group.items[0]!) ? 'page' : undefined"
              >
                {{ e.group.items[0]!.label }}
              </NuxtLink>
              <CnMenu
                v-else
                :items="e.menu"
                trigger-variant="ghost"
                :class="e.current ? 'app-topbar__menu--current' : undefined"
              >
                <template #trigger>
                  {{ e.group.label }}
                  <Icon name="chevron-down" />
                </template>
              </CnMenu>
            </template>
          </nav>
        </template>
        <div class="app-topbar__actions">
          <button
            type="button"
            class="app-icon-button"
            data-tour="search"
            :aria-label="t('globalSearch.open')"
            aria-haspopup="dialog"
            @click="searching = true"
          >
            <Icon name="search" />
          </button>
          <CnSelect
            v-if="sites.length > 1"
            :model-value="schema?.site ?? ''"
            :label="t('nav.site')"
            :options="sites"
            class="app-site-switcher"
            data-site-switcher
            @update:model-value="switchSite"
          />
          <button
            v-if="tours"
            type="button"
            class="app-icon-button"
            data-tour="help"
            :aria-label="t('tour.start')"
            :title="t('tour.start')"
            @click="tourNow()"
          >
            <Icon name="circle-help" />
          </button>
          <NotificationBell data-tour="notifications" />
          <button
            type="button"
            class="app-icon-button"
            data-tour="appearance"
            :aria-label="t('common.appearance')"
            aria-haspopup="dialog"
            @click="openModal"
          >
            <Icon name="palette" />
          </button>
          <div
            v-if="nav === 'top'"
            class="app-topbar__account"
          >
            <CnMenu
              :items="account"
              trigger-variant="ghost"
              class="app-account"
              data-tour="account"
            >
              <template #trigger>
                {{ user?.name || user?.email }}
              </template>
            </CnMenu>
          </div>
        </div>
      </header>

      <main
        id="atelier-main"
        class="app-main"
        tabindex="-1"
      >
        <slot />
      </main>
    </div>

    <GlobalSearch
      v-model:open="searching"
      :actions="commands"
    />
    <CnDrawer
      v-model:open="drawerOpen"
      :title="t('nav.title')"
      size="sm"
    >
      <nav
        class="app-nav app-drawer-nav"
        :aria-label="t('nav.label')"
      >
        <div
          v-for="g in groups"
          :key="g.label"
        >
          <p
            v-if="g.label"
            class="app-nav__label"
          >
            {{ g.label }}
          </p>
          <ul class="app-nav__group">
            <li
              v-for="item in g.items"
              :key="item.to"
            >
              <NuxtLink
                :to="item.to"
                class="app-nav__link"
                :aria-current="isCurrent(item) ? 'page' : undefined"
              >
                <Icon :name="item.icon" />
                <span class="app-nav__text">{{ item.label }}</span>
              </NuxtLink>
            </li>
          </ul>
        </div>
      </nav>
    </CnDrawer>
    <PasskeysModal
      v-if="passkeys"
      v-model:open="passkeysOpen"
    />
  </div>
</template>
