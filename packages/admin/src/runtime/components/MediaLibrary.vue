<!-- The media library, as a file manager: folders (with where we are, from the top) and the files in the
     open one; search and filters look in it and every folder inside it. Files are selected (checkbox,
     Ctrl/⌘-click, Shift-click a range), and moved, copied or deleted from the selection bar, a right-click
     (or long press, or the menu key) on a file or folder, or by dragging them onto a folder or the path
     (Ctrl or Alt to copy). Files dropped from the computer upload into the open folder, or the folder
     they're dropped on. Changing anything takes the `media` capability. -->
<script setup lang="ts">
import type { MediaItem } from '../composables/useAtelierMediaLibrary'
import type { AdminApiError } from '../types'
import { computed, ref, watch } from 'vue'
import { useRoute } from '#imports'
import { parentOf, useAtelierMediaLibrary, within } from '../composables/useAtelierMediaLibrary'
import { useAtelierPermissions } from '../composables/useAtelierPermissions'
import { Button as CnButton, ContextMenu as CnContextMenu, Dialog as CnDialog, Input as CnInput, Modal as CnModal, Progress as CnProgress, Select as CnSelect } from '@crystal-neuo/vue'
import { useAdminI18n } from '../i18n'
import { useAdminToast } from '../toast'
import Icon from './Icon'
import MediaDetails from './MediaDetails.vue'
import MediaGrid from './MediaGrid.vue'
import Page from './Page.vue'
import TablePager from './TablePager.vue'

const props = defineProps<{ picking?: boolean, selected?: string | null }>()
const emit = defineEmits<{ choose: [item: MediaItem] }>()
const { t } = useAdminI18n()
const { manages } = useAtelierPermissions()
// opened from the global search: already searching for the file
const route = useRoute()
const library = useAtelierMediaLibrary(!props.picking && typeof route.query.search === 'string' ? { search: route.query.search } : {})
const { state } = library
const toast = useAdminToast()
const canEdit = computed(() => manages('media'))
const managing = computed(() => !props.picking && canEdit.value)
const open = ref<MediaItem | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const failed = (title: string, e: unknown) => toast.add({ color: 'error', title, description: (e as AdminApiError).message })

const kinds = computed(() => [
  { value: '', label: t('media.kind.all') },
  { value: 'image/', label: t('media.kind.image') },
  { value: 'video/', label: t('media.kind.video') },
  { value: 'audio/', label: t('media.kind.audio') },
  { value: 'application/pdf', label: t('media.kind.pdf') },
])
const sorts = computed(() => [
  { value: '-_createdAt', label: t('media.sort.newest') },
  { value: '_createdAt', label: t('media.sort.oldest') },
  { value: 'filename', label: t('media.sort.name') },
  { value: '-size', label: t('media.sort.largest') },
])

// ---- folders: where we are (from the top), naming one (new, or renaming), and moving them
const crumbs = computed(() => state.folder ? state.folder.split('/').map((name, i, all) => ({ name, path: all.slice(0, i + 1).join('/') })) : [])
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)
/** The name dialog: a new folder in the open one, or renaming `rename`. */
const naming = ref<{ rename?: string } | null>(null)
const folderName = ref('')
const nameValid = computed(() => /^[\w-]+$/.test(folderName.value))
const namingOpen = computed({ get: () => !!naming.value, set: (on: boolean) => !on && (naming.value = null) })
function startNaming(rename?: string) {
  folderName.value = rename ? nameOf(rename) : ''
  naming.value = rename ? { rename } : {}
}
async function submitName() {
  if (!nameValid.value || !naming.value)
    return
  const { rename } = naming.value
  naming.value = null
  if (!rename)
    return library.makeFolder(folderName.value)
  const parent = parentOf(rename)
  await moveFolder(rename, parent ? `${parent}/${folderName.value}` : folderName.value)
}
/** Moves folder `from` (and what's in it) to the path `to`. */
async function moveFolder(from: string, to: string) {
  if (to === from)
    return
  if (within(to, from))
    return toast.add({ color: 'error', title: t('media.notIntoItself', { folder: nameOf(from) }) })
  try {
    await library.moveFolder(from, to)
    toast.add({ color: 'success', title: t('media.folderMoved', { folder: to }) })
  }
  catch (e) {
    failed(t('media.notMoved'), e)
  }
}

// ---- selecting files
const selection = ref(new Set<string>())
let anchor: string | null = null
const selectedIds = computed(() => [...selection.value])
function setSelected(ids: string[], on: boolean) {
  const next = new Set(selection.value)
  for (const id of ids) {
    if (on)
      next.add(id)
    else
      next.delete(id)
  }
  selection.value = next
}
const clearSelection = () => selection.value = new Set()
watch(() => state.folder, clearSelection)
function toggle(item: MediaItem, on: boolean) {
  setSelected([item.id], on)
  anchor = item.id
}
function choose(item: MediaItem, e?: MouseEvent) {
  if (props.picking)
    return emit('choose', item)
  const items = library.items.value
  if (e?.shiftKey && anchor) {
    const [a, b] = [items.findIndex(i => i.id === anchor), items.findIndex(i => i.id === item.id)].toSorted((x, y) => x - y)
    if (a! >= 0)
      return setSelected(items.slice(a, b! + 1).map(i => i.id), true)
  }
  if (e?.ctrlKey || e?.metaKey || selection.value.size)
    return toggle(item, !selection.value.has(item.id))
  open.value = item
}
// the menus are inside what they're for: their clicks and keys aren't the grid's
const inMenu = (e: Event) => !!(e.target as HTMLElement).closest('[role="menu"]')
function onGridKey(e: KeyboardEvent) {
  if (inMenu(e))
    return
  if (e.key === 'Escape' && selection.value.size) {
    clearSelection()
    e.stopPropagation()
  }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
    e.preventDefault()
    setSelected(library.items.value.map(i => i.id), true)
  }
  else if (e.key === 'Delete' && managing.value) {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-media-id]')?.dataset.mediaId
    const ids = selection.value.size ? selectedIds.value : id ? [id] : []
    if (ids.length)
      deleting.value = { ids, used: false }
  }
}

// ---- moving, copying and deleting files
/** The move/copy dialog: files to move or copy, or a folder to move; and where to. */
const choosing = ref<{ action: 'move' | 'copy', ids: string[] } | { action: 'folder', from: string } | null>(null)
const destination = ref('')
const choosingOpen = computed({ get: () => !!choosing.value, set: (on: boolean) => !on && (choosing.value = null) })
function startChoosing(choice: NonNullable<typeof choosing.value>) {
  destination.value = state.folder
  choosing.value = choice
}
const destinations = computed(() => [
  { value: '', label: t('media.allFiles') },
  ...library.folders.value
    .filter(f => choosing.value?.action !== 'folder' || !within(f.folder, choosing.value.from))
    .map(f => ({ value: f.folder, label: f.folder })),
])
const choosingTitle = computed(() => {
  const c = choosing.value
  if (!c)
    return ''
  if (c.action === 'folder')
    return t('media.moveFolderTitle', { folder: nameOf(c.from) })
  return t(c.action === 'move' ? 'media.moveTitle' : 'media.copyTitle', { count: c.ids.length })
})
async function submitChoice() {
  const c = choosing.value
  choosing.value = null
  if (!c)
    return
  if (c.action === 'folder')
    return moveFolder(c.from, destination.value ? `${destination.value}/${nameOf(c.from)}` : nameOf(c.from))
  await sendFiles(c.action, c.ids, destination.value)
}
async function sendFiles(action: 'move' | 'copy', ids: string[], folder: string) {
  try {
    await library.transfer(action, ids, folder)
    toast.add({ color: 'success', title: t(action === 'move' ? 'media.moved' : 'media.copied', { count: ids.length, folder: folder || t('media.allFiles') }) })
    if (action === 'move')
      setSelected(ids, false)
  }
  catch (e) {
    failed(t(action === 'move' ? 'media.notMoved' : 'media.notCopied'), e)
  }
}
/** The delete dialog: which files, and whether entries use them (then deleting must be confirmed again). */
const deleting = ref<{ ids: string[], used: boolean } | null>(null)
const deletingOpen = computed({ get: () => !!deleting.value, set: (on: boolean) => !on && (deleting.value = null) })
async function confirmDelete() {
  const d = deleting.value
  if (!d)
    return
  try {
    await library.removeMany(d.ids, d.used)
    toast.add({ color: 'success', title: t('media.deletedMany', { count: d.ids.length }) })
    setSelected(d.ids, false)
    deleting.value = null
  }
  catch (e) {
    if ((e as AdminApiError).code === 'referenced')
      deleting.value = { ...d, used: true }
    else
      failed(t('common.notDeleted'), e)
  }
}

// ---- the menus: which file or folder was right-clicked (long-pressed, or had the menu key)
const fileTarget = ref<MediaItem | null>(null)
const folderTarget = ref<{ folder: string, count: number } | null>(null)
function aimFile(e: Event) {
  if (inMenu(e))
    return
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-media-id]')?.dataset.mediaId
  fileTarget.value = library.items.value.find(i => i.id === id) ?? null
}
function aimFolder(e: Event) {
  if (inMenu(e))
    return
  const path = (e.target as HTMLElement).closest<HTMLElement>('[data-folder]')?.dataset.folder
  folderTarget.value = library.subfolders.value.find(f => f.folder === path) ?? null
}
/** What the file menu acts on: the selection when the file is in it (or no file was aimed at), else the file. */
const acting = computed(() => !fileTarget.value || selection.value.has(fileTarget.value.id) ? selectedIds.value : [fileTarget.value.id])
const single = computed(() => acting.value.length === 1 ? library.items.value.find(i => i.id === acting.value[0]) ?? null : null)
const fileUrl = (item: MediaItem) => new URL(item.url, location.origin).href
const fileMenu = computed(() => {
  const ids = acting.value
  const one = single.value
  const many = ids.length > 1
  const none = !ids.length || !canEdit.value
  const selected = !!one && selection.value.has(one.id)
  return [
    { label: t('media.menu.details'), disabled: !one, onSelect: () => open.value = one },
    { label: t('media.menu.newTab'), disabled: !one, onSelect: () => window.open(fileUrl(one!), '_blank', 'noopener') },
    { label: t('media.menu.copyLink'), disabled: !one, onSelect: () => navigator.clipboard.writeText(fileUrl(one!)).then(() => toast.add({ color: 'success', title: t('media.linkCopied') })) },
    { label: t('media.menu.download'), disabled: !one, onSelect: () => Object.assign(document.createElement('a'), { href: one!.url, download: one!.filename }).click() },
    { separator: true as const },
    { label: selected ? t('media.menu.deselect') : t('media.menu.select'), disabled: !one, onSelect: () => toggle(one!, !selected) },
    { label: many ? t('media.menu.moveMany', { count: ids.length }) : t('media.menu.move'), disabled: none, onSelect: () => startChoosing({ action: 'move', ids }) },
    { label: many ? t('media.menu.copyMany', { count: ids.length }) : t('media.menu.copy'), disabled: none, onSelect: () => startChoosing({ action: 'copy', ids }) },
    { label: t('media.menu.duplicate'), disabled: none, onSelect: () => sendFiles('copy', ids, state.folder) },
    { separator: true as const },
    { label: many ? t('media.menu.deleteMany', { count: ids.length }) : t('common.delete'), danger: true, disabled: none, onSelect: () => deleting.value = { ids, used: false } },
  ]
})
const folderMenu = computed(() => {
  const f = folderTarget.value
  const off = !f || !canEdit.value
  return [
    { label: t('media.menu.openFolder'), disabled: !f, onSelect: () => state.folder = f!.folder },
    { label: t('media.menu.uploadHere'), disabled: off, onSelect: () => pickFiles(f!.folder) },
    { label: t('media.menu.newFolderIn'), disabled: off, onSelect: () => {
      state.folder = f!.folder
      startNaming()
    } },
    { separator: true as const },
    { label: t('media.menu.rename'), disabled: off, onSelect: () => startNaming(f!.folder) },
    { label: t('media.menu.moveFolder'), disabled: off, onSelect: () => startChoosing({ action: 'folder', from: f!.folder }) },
    { separator: true as const },
    // a folder with files is kept by them: move or delete them first
    { label: f?.count ? t('media.menu.deleteFull') : t('media.menu.deleteFolder'), danger: true, disabled: off || !!f?.count, onSelect: () => library.removeFolder(f!.folder) },
  ]
})

// ---- uploading, and dragging
let uploadTo: string | null = null
function pickFiles(folder: string | null = null) {
  uploadTo = folder
  fileInput.value?.click()
}
async function upload(files: FileList | File[] | null | undefined, folder = uploadTo ?? state.folder) {
  uploadTo = null
  if (!files?.length || !canEdit.value)
    return
  let done = 0
  for (const file of files) {
    try {
      const item = await library.upload(file, folder ? { folder } : {})
      done++
      if (props.picking && files.length === 1)
        emit('choose', item)
    }
    catch (e) {
      failed(t('media.notUploaded', { name: file.name }), e)
    }
  }
  if (done)
    toast.add({ color: 'success', title: t('media.uploaded', { count: done }) })
}

// the chosen files, kept before the input is cleared (so the same files can be chosen again)
function onPicked(e: Event) {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  void upload(files)
}

const MEDIA = 'application/x-atelier-media'
const FOLDER = 'application/x-atelier-folder'
const carries = (e: DragEvent, type: string) => !!e.dataTransfer?.types.includes(type)
/** The folder being dragged over ('' the top level), to show where things will land. */
const dropTarget = ref<string | null>(null)
/** What this tab is dragging: a drag's data can't be read until the drop, but where it may go shows before. */
const carried = ref<{ ids: string[] } | { folder: string } | null>(null)
function dragStart(e: DragEvent) {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-media-id], [data-folder]')
  if (!el || !e.dataTransfer || !managing.value)
    return
  const id = el.dataset.mediaId
  if (id) {
    const ids = selection.value.has(id) ? selectedIds.value : [id]
    e.dataTransfer.setData(MEDIA, JSON.stringify(ids))
    e.dataTransfer.setData('text/uri-list', ids.map(i => library.items.value.find(item => item.id === i)).filter(Boolean).map(item => fileUrl(item!)).join('\n'))
    e.dataTransfer.effectAllowed = 'copyMove'
    carried.value = { ids }
  }
  else {
    e.dataTransfer.setData(FOLDER, el.dataset.folder!)
    e.dataTransfer.effectAllowed = 'move'
    carried.value = { folder: el.dataset.folder! }
  }
}
/** Whether dropping there would do nothing or can't be done: the "no drop" cursor, and no outline. */
function pointless(folder: string, copy: boolean): boolean {
  const what = carried.value
  if (!what)
    return false
  if ('folder' in what) // into itself, a folder inside it, or where it already is
    return within(folder, what.folder) || folder === parentOf(what.folder)
  // moving files to the folder they're all in
  return !copy && what.ids.every(id => library.items.value.find(item => item.id === id)?.folder === folder)
}
function dragOver(e: DragEvent, folder: string) {
  if (!canEdit.value || !e.dataTransfer)
    return
  if ((carries(e, MEDIA) || carries(e, FOLDER)) && pointless(folder, e.ctrlKey || e.altKey)) {
    e.stopPropagation() // not the page's either: it only takes files from the computer
    dropTarget.value = null
    return
  }
  if (carries(e, MEDIA))
    e.dataTransfer.dropEffect = e.ctrlKey || e.altKey ? 'copy' : 'move'
  else if (carries(e, FOLDER))
    e.dataTransfer.dropEffect = 'move'
  else if (carries(e, 'Files'))
    e.dataTransfer.dropEffect = 'copy'
  else
    return
  e.preventDefault()
  e.stopPropagation()
  dragging.value = false
  dropTarget.value = folder
}
function dropOn(e: DragEvent, folder: string) {
  if (!canEdit.value || !e.dataTransfer)
    return
  e.preventDefault()
  e.stopPropagation()
  dropTarget.value = null
  dragging.value = false
  if (carries(e, MEDIA))
    return sendFiles(e.ctrlKey || e.altKey ? 'copy' : 'move', JSON.parse(e.dataTransfer.getData(MEDIA)) as string[], folder)
  if (carries(e, FOLDER)) {
    const from = e.dataTransfer.getData(FOLDER)
    return moveFolder(from, folder ? `${folder}/${nameOf(from)}` : nameOf(from))
  }
  return upload(e.dataTransfer.files, folder)
}
// anywhere else on the page: only files from the computer, into the open folder
function dragOverPage(e: DragEvent) {
  dragging.value = canEdit.value && carries(e, 'Files')
  if (dragging.value)
    e.preventDefault()
}
function dropOnPage(e: DragEvent) {
  dragging.value = false
  if (carries(e, 'Files')) {
    e.preventDefault()
    void upload(e.dataTransfer?.files, state.folder)
  }
}
const folderCount = (count: number) => count === 1 ? t('media.filesOne') : t('media.files', { count })
</script>

<template>
  <component
    :is="picking ? 'div' : Page"
    v-bind="picking ? {} : { title: t('media.title'), icon: 'image', description: t('media.description') }"
  >
    <div
      class="app-stack app-media-drop"
      :data-dragging="dragging || undefined"
      @dragover="dragOverPage"
      @dragleave="dragging = false"
      @drop="dropOnPage"
      @dragstart="dragStart"
      @dragend="dropTarget = null; carried = null"
    >
      <div class="app-page__toolbar cn-field-row">
        <CnInput
          v-model="state.search"
          type="search"
          :aria-label="t('media.search')"
          :placeholder="state.folder ? t('media.searchIn', { folder: nameOf(state.folder) }) : t('media.searchPlaceholder')"
          class="app-search"
        >
          <template #start>
            <Icon name="search" />
          </template>
        </CnInput>
        <CnSelect
          v-model="state.kind"
          :aria-label="t('media.kind')"
          :options="kinds"
        />
        <CnSelect
          v-model="state.sort"
          :aria-label="t('media.sort')"
          :options="sorts"
        />
        <CnInput
          v-model="state.tag"
          :aria-label="t('media.tag')"
          :placeholder="t('media.tag')"
          class="app-media-filter"
        />
        <template v-if="canEdit">
          <CnButton
            variant="secondary"
            class="app-toolbar__end"
            data-new-folder
            @click="startNaming()"
          >
            <Icon name="folder-plus" />
            {{ t('media.newFolder') }}
          </CnButton>
          <CnButton
            :title="t('media.drop')"
            @click="pickFiles()"
          >
            <Icon name="upload" />
            {{ t('media.upload') }}
          </CnButton>
          <input
            ref="fileInput"
            type="file"
            multiple
            hidden
            data-media-upload
            @change="onPicked"
          >
        </template>
      </div>
      <nav
        class="app-crumbs"
        :aria-label="t('media.folders')"
        data-media-folders
      >
        <template
          v-for="(crumb, i) in [{ name: t('media.allFiles'), path: '' }, ...crumbs]"
          :key="crumb.path"
        >
          <span
            v-if="i"
            class="app-crumbs__sep"
            aria-hidden="true"
          >/</span>
          <button
            type="button"
            class="app-crumbs__item"
            :aria-current="crumb.path === state.folder ? 'location' : undefined"
            :data-drop-target="dropTarget === crumb.path || undefined"
            @click="state.folder = crumb.path"
            @dragover="dragOver($event, crumb.path)"
            @dragleave="dropTarget = null"
            @drop="dropOn($event, crumb.path)"
          >
            <Icon
              v-if="!i"
              name="folder"
            />
            {{ crumb.name }}
          </button>
        </template>
      </nav>
      <p
        v-if="library.searching.value"
        class="app-muted"
        data-media-scope
      >
        {{ state.folder ? t('media.searchingIn', { folder: state.folder }) : t('media.searchingAll') }}
      </p>
      <div
        v-if="managing && selection.size"
        class="app-selection-bar"
        role="toolbar"
        :aria-label="t('media.selection')"
        data-media-selection
      >
        <span class="app-selection-bar__count">{{ t('media.selected', { count: selection.size }) }}</span>
        <CnButton
          size="sm"
          variant="secondary"
          @click="startChoosing({ action: 'move', ids: selectedIds })"
        >
          {{ t('media.menu.move') }}
        </CnButton>
        <CnButton
          size="sm"
          variant="secondary"
          @click="startChoosing({ action: 'copy', ids: selectedIds })"
        >
          {{ t('media.menu.copy') }}
        </CnButton>
        <CnButton
          size="sm"
          variant="danger"
          @click="deleting = { ids: selectedIds, used: false }"
        >
          {{ t('common.delete') }}
        </CnButton>
        <CnButton
          size="sm"
          variant="ghost"
          class="app-toolbar__end"
          @click="clearSelection"
        >
          {{ t('media.clearSelection') }}
        </CnButton>
      </div>
      <component
        :is="picking ? 'div' : CnContextMenu"
        v-if="library.subfolders.value.length"
        v-bind="picking ? {} : { label: t('media.folders'), items: folderMenu, focusable: false }"
        @contextmenu.capture="aimFolder"
        @pointerdown.capture="aimFolder"
      >
        <ul class="app-folders">
          <li
            v-for="folder in library.subfolders.value"
            :key="folder.folder"
          >
            <button
              type="button"
              class="cn-card cn-card--raised cn-card--size-sm app-folder"
              :data-folder="folder.folder"
              :draggable="managing ? 'true' : undefined"
              :data-drop-target="dropTarget === folder.folder || undefined"
              :title="library.searching.value ? folder.folder : undefined"
              @click="state.folder = folder.folder"
              @dragover="dragOver($event, folder.folder)"
              @dragleave="dropTarget = null"
              @drop="dropOn($event, folder.folder)"
            >
              <Icon name="folder" />
              <span class="app-folder__name">{{ folder.name }}</span>
              <span class="app-muted">{{ library.searching.value ? folder.folder : folderCount(folder.count) }}</span>
            </button>
          </li>
        </ul>
      </component>
      <CnProgress
        v-for="(share, name) in library.progress.value"
        :key="name"
        :value="Math.round(share * 100)"
        :max="100"
        :label="t('media.uploading', { name, percent: Math.round(share * 100) })"
      />
      <component
        :is="picking ? 'div' : CnContextMenu"
        v-bind="picking ? {} : { label: t('media.fileList'), items: fileMenu, focusable: false }"
        @contextmenu.capture="aimFile"
        @pointerdown.capture="aimFile"
        @keydown="onGridKey"
      >
        <MediaGrid
          :items="library.items.value"
          :selected="picking ? selected ?? null : undefined"
          :pick-label="picking"
          :selection="managing ? selection : undefined"
          :show-folder="library.searching.value"
          @choose="choose"
          @toggle="toggle"
        />
      </component>
      <div
        v-if="!library.loading.value && !library.items.value.length && !library.subfolders.value.length"
        class="app-empty"
      >
        <Icon :name="library.searching.value ? 'search' : 'folder'" />
        <p class="app-empty__title">
          {{ library.searching.value ? t('media.noMatches') : state.folder ? t('media.emptyFolder') : t('media.empty') }}
        </p>
      </div>
      <TablePager
        v-if="library.total.value"
        v-model:page="state.page"
        v-model:page-size="state.pageSize"
        :total="library.total.value"
        :sizes="[20, 40, 80]"
      />
      <p
        v-if="managing"
        class="app-muted app-media-drop__hint"
      >
        <Icon name="upload" />
        {{ t('media.drop') }}
      </p>
    </div>
    <CnModal
      v-model:open="namingOpen"
      :title="naming?.rename ? t('media.renameFolder') : t('media.newFolder')"
      size="sm"
    >
      <form
        class="app-stack"
        data-folder-name
        @submit.prevent="submitName"
      >
        <CnInput
          v-model="folderName"
          :label="t('media.folderName')"
          :hint="naming?.rename ? t('media.renameHint') : state.folder ? t('media.folderIn', { folder: state.folder }) : t('media.folderNameHint')"
          pattern="[A-Za-z0-9_\-]+"
          required
          autofocus
        />
        <div class="cn-modal__actions">
          <CnButton
            variant="ghost"
            @click="naming = null"
          >
            {{ t('common.cancel') }}
          </CnButton>
          <CnButton
            type="submit"
            :disabled="!nameValid"
          >
            {{ naming?.rename ? t('media.rename') : t('media.makeFolder') }}
          </CnButton>
        </div>
      </form>
    </CnModal>
    <CnModal
      v-model:open="choosingOpen"
      :title="choosingTitle"
      size="sm"
    >
      <form
        class="app-stack"
        data-media-destination
        @submit.prevent="submitChoice"
      >
        <CnSelect
          v-model="destination"
          :label="t('media.destination')"
          :options="destinations"
        />
        <div class="cn-modal__actions">
          <CnButton
            variant="ghost"
            @click="choosing = null"
          >
            {{ t('common.cancel') }}
          </CnButton>
          <CnButton type="submit">
            {{ choosing?.action === 'copy' ? t('media.copyHere') : t('media.moveHere') }}
          </CnButton>
        </div>
      </form>
    </CnModal>
    <CnDialog
      v-model:open="deletingOpen"
      :title="deleting?.ids.length === 1 ? t('media.deleteTitle') : t('media.deleteManyTitle', { count: deleting?.ids.length ?? 0 })"
      :description="deleting?.used ? t('media.deleteManyUsed') : t('media.deleteBody')"
      :confirm-label="deleting?.used ? t('media.deleteAnyway') : t('common.delete')"
      variant="destructive"
      @confirm="confirmDelete"
    />
    <MediaDetails
      v-if="!picking"
      :item="open"
      @close="open = null"
    />
  </component>
</template>
