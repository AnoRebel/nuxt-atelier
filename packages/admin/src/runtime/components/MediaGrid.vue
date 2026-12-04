<!-- Media tiles: a thumbnail (images) or the kind's icon, the title or file name (and, searching, the
     folder it's in); a click chooses one. With `selection`, each has a checkbox and can be dragged
     (`data-media-id` says which: the library handles the rest). -->
<script setup lang="ts">
import type { MediaItem } from '../composables/useAtelierMediaLibrary'
import { Checkbox as CnCheckbox } from '@crystal-neuo/vue'
import { useAdminI18n } from '../i18n'
import Icon from './Icon'

defineProps<{ items: MediaItem[], selected?: string | null, pickLabel?: boolean, selection?: Set<string>, showFolder?: boolean }>()
defineEmits<{ choose: [item: MediaItem, event: MouseEvent], toggle: [item: MediaItem, on: boolean] }>()
const { t } = useAdminI18n()
const icon = (mime: string) => mime.startsWith('video/') ? 'film' : mime.startsWith('audio/') ? 'music' : 'file'
</script>

<template>
  <ul class="app-media-grid">
    <li
      v-for="item in items"
      :key="item.id"
      class="app-media-grid__item"
      :data-selected="selection?.has(item.id) || undefined"
    >
      <button
        type="button"
        class="app-media-tile"
        :data-media-id="item.id"
        :draggable="selection ? 'true' : undefined"
        :aria-pressed="selected === undefined ? undefined : selected === item.id"
        :aria-label="pickLabel ? t('media.select', { name: item.title || item.filename }) : undefined"
        @click="$emit('choose', item, $event)"
      >
        <span class="app-media-tile__thumb">
          <img
            v-if="item.mime.startsWith('image/')"
            :src="`${item.url}?w=320`"
            alt=""
            loading="lazy"
            draggable="false"
          >
          <Icon
            v-else
            :name="icon(item.mime)"
          />
        </span>
        <span class="app-media-tile__name">
          <Icon
            v-if="item.private"
            name="lock"
          />
          {{ item.title || item.filename }}
        </span>
        <span
          v-if="showFolder"
          class="app-media-tile__folder app-muted"
        >
          <Icon name="folder" />
          {{ item.folder || t('media.allFiles') }}
        </span>
      </button>
      <CnCheckbox
        v-if="selection"
        :checked="selection.has(item.id)"
        :label="t('media.select', { name: item.title || item.filename })"
        class="app-check app-media-grid__check"
        @update:checked="(on: boolean) => $emit('toggle', item, on)"
      />
    </li>
  </ul>
</template>
