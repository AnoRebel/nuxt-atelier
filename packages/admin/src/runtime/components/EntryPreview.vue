<!-- A draft's full preview, over the admin: the page on its own address, as visitors will see it once it's
     published (`?_atelier=preview`, which needs the right to edit it), at a desktop, tablet or phone width.
     It shows the last saved draft. From here: reload it, open it in a new tab, or share it with someone who
     doesn't sign in (a preview link that expires). -->
<script setup lang="ts">
import type { AdminApiError } from '../types'
import { computed, ref, watch } from 'vue'
import { Alert as CnAlert, Button as CnButton, Input as CnInput, Modal as CnModal, SegmentedControl as CnSegmentedControl, Select as CnSelect } from '@crystal-neuo/vue'
import { atelierFetch } from '../composables/useAtelierAdmin'
import { useAdminI18n } from '../i18n'
import { useAdminToast } from '../toast'
import Icon from './Icon'

const props = defineProps<{ type: string, id?: string, path: string, dirty?: boolean, canShare?: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useAdminI18n()
const toast = useAdminToast()

const WIDTHS = { desktop: null, tablet: 820, phone: 390 } as const
const device = ref<keyof typeof WIDTHS>('desktop')
const devices = computed(() => (Object.keys(WIDTHS) as (keyof typeof WIDTHS)[]).map(value => ({ value, label: t(`preview.${value}`) })))
/** The draft's address in preview mode. */
const url = computed(() => previewUrl(props.path))
// a new frame each time it opens or is reloaded: the latest saved draft
const nonce = ref(0)
watch(open, (on) => {
  if (on) {
    nonce.value++
    link.value = ''
  }
})

// sharing: a link for someone who doesn't sign in
const hours = ref('24')
const durations = computed(() => [
  { value: '24', label: t('preview.day') },
  { value: '168', label: t('preview.week') },
  { value: '720', label: t('preview.month') },
])
const link = ref('')
const linking = ref(false)
async function share() {
  linking.value = true
  try {
    const made = await atelierFetch<{ url: string }>('/preview-links', { method: 'POST', body: { type: props.type, ...props.id ? { id: props.id } : {}, hours: Number(hours.value) } })
    link.value = new URL(made.url, location.origin).href
    await copy()
  }
  catch (e) {
    toast.add({ color: 'error', title: t('preview.notShared'), description: (e as AdminApiError).message })
  }
  finally {
    linking.value = false
  }
}
async function copy() {
  await navigator.clipboard.writeText(link.value).then(() => toast.add({ color: 'success', title: t('preview.copied') }), () => {})
}
</script>

<script lang="ts">
/** A path in preview mode: the draft, for someone who may edit it. */
export function previewUrl(path: string): string {
  return `${path}${path.includes('?') ? '&' : '?'}_atelier=preview`
}
</script>

<template>
  <CnModal
    v-model:open="open"
    :title="t('preview.title')"
    size="lg"
    class="app-preview"
  >
    <div
      class="app-preview__bar"
      data-preview-bar
    >
      <CnSegmentedControl
        v-model="device"
        :label="t('preview.width')"
        :options="devices"
        size="sm"
      />
      <CnButton
        size="sm"
        variant="ghost"
        :title="t('preview.reload')"
        @click="nonce++"
      >
        <Icon name="refresh-cw" />
        <span class="cn-button__label">{{ t('preview.reload') }}</span>
      </CnButton>
      <a
        :href="url"
        target="_blank"
        rel="noopener"
        class="cn-button cn-button--ghost cn-button--size-sm"
        data-preview-tab
      >
        <Icon name="external-link" />
        <span class="cn-button__label">{{ t('preview.newTab') }}</span>
      </a>
      <form
        v-if="canShare"
        class="app-preview__share cn-field-row"
        data-preview-share
        @submit.prevent="share"
      >
        <CnSelect
          v-model="hours"
          :aria-label="t('preview.expires')"
          :options="durations"
          size="sm"
        />
        <CnButton
          type="submit"
          size="sm"
          variant="secondary"
          :loading="linking"
        >
          <Icon name="link" />
          {{ t('preview.share') }}
        </CnButton>
      </form>
    </div>
    <div
      v-if="link"
      class="app-preview__link cn-field-row"
    >
      <CnInput
        :model-value="link"
        :label="t('preview.link')"
        readonly
        size="sm"
        data-preview-link
        @focus="($event.target as HTMLInputElement).select()"
      />
      <CnButton
        size="sm"
        variant="secondary"
        @click="copy"
      >
        <Icon name="copy" />
        {{ t('preview.copy') }}
      </CnButton>
    </div>
    <CnAlert
      v-if="dirty"
      variant="warning"
      :title="t('preview.unsaved')"
    />
    <div class="app-preview__stage">
      <iframe
        :key="nonce"
        :src="url"
        :title="t('preview.frame')"
        class="app-preview__frame"
        :style="WIDTHS[device] ? { inlineSize: `${WIDTHS[device]}px` } : undefined"
        data-preview-frame
      />
    </div>
  </CnModal>
</template>
