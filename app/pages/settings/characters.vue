<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import type { CharacterView } from '~/types/view'
import type { UpdateTagDto } from '~/types/tag'
import { useInfiniteList } from '~/composables/useInfiniteList'
import { useSelection } from '~/composables/useSelection'
import { useMarqueeSelection, type ViewportRect } from '~/composables/useMarqueeSelection'
import { thumbUrlFromKey } from '~/utils/format'

definePageMeta({ layout: 'default' })

const { t } = useI18n()
const { api } = useApi()
const { toCharacterView } = useAdapters()
const { canManageAnime } = usePermissions()
const config = useRuntimeConfig()
const baseCdnUrl = config.public.baseCdnUrl as string

useSeoMeta({
  title: () => t('seo.settingsTitle'),
  description: () => t('seo.settingsDescription'),
})

const PAGE_SIZE = 50

type ViewMode = 'cards' | 'table'
const VIEW_KEY = 'lumia_characters_view'
const view = ref<ViewMode>(
  import.meta.client && localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'cards',
)
watch(view, (mode) => localStorage.setItem(VIEW_KEY, mode))
const viewOptions = computed(() => [
  { value: 'cards' as const, icon: 'grid', label: t('settings.viewCards') },
  { value: 'table' as const, icon: 'menu', label: t('settings.viewTable') },
])

const editing = ref<CharacterView | null>(null)
const editorOpen = ref(false)

// Colours for a backend that does not send them with the characters: the most used
// character tags, which are the characters at the top of the list.
let topTagColors: Promise<Map<string, string | null>> | null = null
async function resolveColors(views: CharacterView[]): Promise<void> {
  if (views.every((view) => view.color !== undefined)) return
  topTagColors ??= api
    .listTags({ category: 'character', limit: 100 })
    .then((tags) => new Map(tags.map((tag) => [String(tag.id), tag.colorOverride])))
    .catch(() => new Map())
  const colors = await topTagColors
  for (const view of views) if (view.color === undefined) view.color = colors.get(view.tagId)
}

async function resolveAvatar(view: CharacterView): Promise<void> {
  if (!view.coverImageId) return
  try {
    const img = await api.getImage(view.coverImageId)
    view.avatarUrl = thumbUrlFromKey(img.storageKey, baseCdnUrl, true) || null
  } catch {}
}

const list = useInfiniteList<CharacterView>({
  limit: PAGE_SIZE,
  getId: (character) => character.id,
  fetchPage: async ({ lastSeenId, limit }) => {
    const chars = await api.listCharacters({ limit, ...(lastSeenId ? { lastSeenId } : {}) })
    const views = chars.map((char) => toCharacterView(char))
    await Promise.all([resolveColors(views), ...views.map(resolveAvatar)])
    return { items: views }
  },
})

function onNew(): void {
  editing.value = null
  editorOpen.value = true
}

async function onOpen(character: CharacterView): Promise<void> {
  if (!canManageAnime.value) return
  editing.value = character
  editorOpen.value = true
  if (character.color !== undefined) return
  const tags = await api.listTags({ search: character.tagName }).catch(() => [])
  const tag = tags.find((entry) => entry.name === character.tagName)
  if (editing.value?.id === character.id) {
    editing.value = { ...editing.value, color: tag?.colorOverride ?? null }
  }
}

function onClose(): void {
  editorOpen.value = false
}

async function onSave(payload: {
  displayName: string
  tagName: string
  color: string | null | undefined
}): Promise<void> {
  const target = editing.value
  if (!target) return
  const prev = list.items.value
  list.items.value = prev.map((char) =>
    char.id === target.id
      ? {
          ...char,
          displayName: payload.displayName,
          tagName: payload.tagName,
          color: payload.color,
        }
      : char,
  )
  onClose()
  try {
    const tasks: Promise<unknown>[] = []
    if (payload.displayName !== target.displayName) {
      tasks.push(api.updateCharacter(target.id, { name: payload.displayName }))
    }
    const tagPatch: UpdateTagDto = {}
    if (payload.tagName !== target.tagName) tagPatch.name = payload.tagName
    if (payload.color !== target.color) tagPatch.colorOverride = payload.color
    if (target.tagId && (tagPatch.name !== undefined || tagPatch.colorOverride !== undefined)) {
      tasks.push(api.updateTag(target.tagId, tagPatch))
    }
    await Promise.all(tasks)
  } catch {
    list.items.value = prev
  }
}

async function onDelete(): Promise<void> {
  const target = editing.value
  if (!target) return
  const prev = list.items.value
  list.items.value = prev.filter((char) => char.id !== target.id)
  onClose()
  try {
    await api.deleteCharacter(target.id)
  } catch {
    list.items.value = prev
  }
}

const countLabel = computed(() => `${list.items.value.length}${list.hasMore.value ? '+' : ''}`)

const selection = useSelection('characters-selection')
const orderedIds = computed(() => list.items.value.map((char) => char.id))

watch(orderedIds, (ids) => selection.prune(ids))

function onSelect(id: string, mods: { shift: boolean; meta: boolean }): void {
  if (!canManageAnime.value) return
  if (mods.shift) selection.selectRange(id, orderedIds.value)
  else selection.toggle(id)
}

function onSelectAll(): void {
  selection.selectAll(orderedIds.value)
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && selection.count.value > 0 && !confirmOpen.value) {
    selection.clear()
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  selection.clear()
})

const hostRef = ref<HTMLElement | null>(null)
const listRef = ref<{ hitTest: (rect: ViewportRect) => string[] } | null>(null)
const { marquee, onPointerDown: onMarqueeStart } = useMarqueeSelection({
  host: hostRef,
  hitTest: (rect) => listRef.value?.hitTest(rect) ?? [],
  selection,
  ignore: '.char-card, button, a',
  enabled: () => canManageAnime.value && view.value === 'cards',
})

const confirmOpen = ref(false)
const deleting = ref(false)

async function onConfirmDelete(): Promise<void> {
  const ids = [...selection.selected.value]
  if (!ids.length) {
    confirmOpen.value = false
    return
  }
  deleting.value = true
  const prev = list.items.value
  const removing = new Set(ids)
  list.items.value = prev.filter((char) => !removing.has(char.id))
  try {
    const results = await Promise.allSettled(ids.map((id) => api.deleteCharacter(id)))
    if (results.every((r) => r.status === 'rejected')) {
      list.items.value = prev
    }
    selection.clear()
  } finally {
    deleting.value = false
    confirmOpen.value = false
  }
}
</script>

<template>
  <SettingsShell :fill="view === 'table'" :characters-count="countLabel">
    <div
      ref="hostRef"
      class="chars"
      :class="{ 'chars--selecting': marquee, 'chars--picked': selection.count.value }"
      @pointerdown="onMarqueeStart"
    >
      <header class="chars__header">
        <div class="chars__heading">
          <div class="chars__eyebrow mono">
            {{ t('settings.charactersTotal', { n: countLabel }) }}
          </div>
          <h1 class="chars__title">{{ t('settings.charactersTitle') }}</h1>
        </div>
        <div class="chars__tools">
          <LSegmented v-model="view" :options="viewOptions" :label="t('settings.viewMode')" />
          <LButton v-if="canManageAnime" variant="primary" icon="plus" size="md" @click="onNew">
            {{ t('settings.newCharacter') }}
          </LButton>
        </div>
      </header>

      <LAsyncState :status="list.status.value" :error="list.error.value" @retry="list.retry()">
        <CharactersTable
          v-if="view === 'table'"
          :characters="list.items.value"
          :selected-ids="selection.selected.value"
          :editable="canManageAnime"
          :has-more="list.hasMore.value"
          :loading-more="list.loadingMore.value"
          @open="onOpen"
          @select="onSelect"
          @select-all="onSelectAll"
          @clear="selection.clear()"
          @load-more="list.loadMore()"
        />
        <CharacterVirtual
          v-else
          ref="listRef"
          :characters="list.items.value"
          :loading-more="list.loadingMore.value"
          :has-more="list.hasMore.value"
          :selectable="canManageAnime && selection.active.value"
          :selected-ids="selection.selected.value"
          @open="onOpen"
          @select="onSelect"
          @load-more="list.loadMore()"
        />
        <div v-if="view === 'cards' && list.loadingMore.value" class="chars__more" role="status">
          <LSpinner :size="20" />
        </div>
      </LAsyncState>

      <div
        v-if="marquee"
        class="chars__marquee"
        :style="{
          left: `${marquee.x}px`,
          top: `${marquee.y}px`,
          width: `${marquee.w}px`,
          height: `${marquee.h}px`,
        }"
      />
    </div>

    <CharacterSelectionBar
      v-if="canManageAnime"
      :count="selection.count.value"
      :total="list.items.value.length"
      @select-all="onSelectAll"
      @clear="selection.clear()"
      @delete="confirmOpen = true"
    />

    <CharacterEditModal
      v-if="canManageAnime"
      :character="editing"
      :open="editorOpen"
      @save="onSave"
      @delete="onDelete"
      @close="onClose"
    />

    <LModal
      v-if="canManageAnime"
      :open="confirmOpen"
      :max-width="420"
      labelled-by="chars-delete-title"
      @close="confirmOpen = false"
    >
      <div class="chars__confirm">
        <h2 id="chars-delete-title" class="chars__confirm-title">
          {{ t('settings.deleteSelectedTitle') }}
        </h2>
        <p class="chars__confirm-body">
          {{
            t('settings.deleteSelectedBody', { n: selection.count.value }, selection.count.value)
          }}
        </p>
        <div class="chars__confirm-actions">
          <LButton variant="ghost" :disabled="deleting" @click="confirmOpen = false">
            {{ t('common.cancel') }}
          </LButton>
          <LButton variant="danger" icon="trash" :loading="deleting" @click="onConfirmDelete">
            {{ t('common.delete') }}
          </LButton>
        </div>
      </div>
    </LModal>
  </SettingsShell>
</template>

<style scoped>
.chars {
  position: relative;
}
.chars--selecting {
  user-select: none;
}
/* Room to scroll the last rows out from under the selection bar. */
.chars--picked {
  padding-bottom: 64px;
}
.chars__marquee {
  position: absolute;
  z-index: var(--z-sticky);
  border: 1px solid var(--color-accent);
  background: var(--color-accent-dim);
  border-radius: var(--radius-s);
  pointer-events: none;
}
.chars__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-4);
  margin-bottom: var(--space-6);
}
.chars__tools {
  display: flex;
  align-items: center;
  gap: 10px;
}
.chars__eyebrow {
  font-size: 11px;
  color: var(--color-muted);
  letter-spacing: 1.4px;
  margin-bottom: 6px;
}
.chars__title {
  margin: 0;
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.6px;
}
.chars__more {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 0;
}
.chars__confirm {
  padding: 22px;
}
.chars__confirm-title {
  margin: 0 0 8px;
  font-size: 17px;
  font-weight: 600;
}
.chars__confirm-body {
  margin: 0 0 20px;
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--color-text2);
}
.chars__confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
