<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import type { CharacterEdit, CharacterView } from '~/types/view'
import type { CharacterResponseDto } from '~/types/character'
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

// ── Search ───────────────────────────────────────────────────────────────────
const SEARCH_DEBOUNCE_MS = 200
const { preload, find, forget } = useCharacterSearch()

const search = ref('')
// What the list was asked for; it follows the field with a delay.
const query = ref('')
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (text) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => (query.value = text.trim()), text ? SEARCH_DEBOUNCE_MS : 0)
})
onUnmounted(() => clearTimeout(searchTimer))

async function nextCharacters(
  lastSeenId: string | null,
  limit: number,
): Promise<CharacterResponseDto[]> {
  if (!query.value) return api.listCharacters({ limit, ...(lastSeenId ? { lastSeenId } : {}) })
  const found = await find(query.value)
  const from = lastSeenId ? found.findIndex((character) => character.id === lastSeenId) + 1 : 0
  return found.slice(from, from + limit)
}

const list = useInfiniteList<CharacterView>({
  limit: PAGE_SIZE,
  getId: (character) => character.id,
  fetchPage: async ({ lastSeenId, limit }) => {
    const views = (await nextCharacters(lastSeenId, limit)).map((char) => toCharacterView(char))
    await Promise.all([resolveColors(views), ...views.map(resolveAvatar)])
    return { items: views }
  },
  watch: [query],
})

// The characters stay on screen while a new search is running.
const searching = computed(() => list.status.value === 'loading' && list.items.value.length > 0)
const status = computed(() => (searching.value ? 'success' : list.status.value))

// ── Editor ───────────────────────────────────────────────────────────────────
const editing = ref<CharacterView | null>(null)
const editorOpen = ref(false)
const { save, remove } = useCharacterEdit()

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

async function onSave(edit: CharacterEdit): Promise<void> {
  const target = editing.value
  if (!target) return
  const { avatar, ...fields } = edit
  const changed: CharacterView = {
    ...target,
    ...fields,
    ...(avatar ? { coverImageId: avatar.imageId, avatarUrl: avatar.url } : {}),
  }
  const put = (view: CharacterView): void => {
    list.items.value = list.items.value.map((char) => (char.id === view.id ? view : char))
  }
  put(changed)
  onClose()
  if (!(await save(target, edit))) put(target)
}

async function onDelete(): Promise<void> {
  const target = editing.value
  if (!target) return
  onClose()
  if (!(await remove(target))) return
  selection.removeMany([target.id])
  list.items.value = list.items.value.filter((char) => char.id !== target.id)
}

// ── Selection ────────────────────────────────────────────────────────────────
const countLabel = computed(() => `${list.items.value.length}${list.hasMore.value ? '+' : ''}`)

// It stays when the search changes: several characters can be found one after another.
const selection = useSelection('characters-selection')
const seen = useSeenItems(list.items, (character) => character.id)
const selectedIds = computed(() => [...selection.selected.value])
const orderedIds = computed(() => list.items.value.map((char) => char.id))

function onSelect(id: string, mods: { shift: boolean; meta: boolean }): void {
  if (!canManageAnime.value) return
  if (mods.shift) selection.selectRange(id, orderedIds.value)
  else selection.toggle(id)
}

function onSelectAll(on = true): void {
  if (on) selection.addMany(orderedIds.value)
  else selection.removeMany(orderedIds.value)
}

function onKeydown(e: KeyboardEvent): void {
  // In the search field Esc clears the field.
  if (e.key !== 'Escape' || (e.target as HTMLElement).closest?.('input')) return
  selection.clear()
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
  ignore: '.char-card, button, a, input',
  enabled: () => canManageAnime.value && view.value === 'cards',
})

// ── Actions for the selected ─────────────────────────────────────────────────
const { running, run } = useBatch(selection)
const joinNames = useNameList()
const colorOpen = ref(false)
const confirmOpen = ref(false)

const selectedNames = computed(() =>
  joinNames(selectedIds.value.map((id) => seen.get(id)?.displayName ?? '')),
)

async function onBatchColor(patch: UpdateTagDto): Promise<void> {
  const done = await run(
    selectedIds.value,
    async (id) => {
      const tagId = seen.get(id)?.tagId
      if (!tagId) throw new Error('The character has no tag')
      await api.updateTag(tagId, patch)
    },
    (n) => t('selection.colorChanged', { n }),
  )
  forget()
  colorOpen.value = false
  list.items.value = list.items.value.map((char) =>
    done.includes(char.id) ? { ...char, color: patch.colorOverride } : char,
  )
}

async function onConfirmDelete(): Promise<void> {
  const done = await run(
    selectedIds.value,
    (id) => api.deleteCharacter(id),
    (n) => t('selection.charactersDeleted', { n }),
  )
  forget()
  confirmOpen.value = false
  list.items.value = list.items.value.filter((char) => !done.includes(char.id))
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
          <LSearchField
            v-model="search"
            class="chars__search"
            :placeholder="t('settings.findCharacter')"
            :loading="searching"
            @focusin="preload"
          />
          <LSegmented v-model="view" :options="viewOptions" :label="t('settings.viewMode')" />
          <LButton v-if="canManageAnime" variant="primary" icon="plus" size="md" @click="onNew">
            {{ t('settings.newCharacter') }}
          </LButton>
        </div>
      </header>

      <LAsyncState :status="status" :error="list.error.value" @retry="list.retry()">
        <template v-if="query" #empty>
          <div class="chars__empty">
            <p>{{ t('settings.noCharactersMatch') }}</p>
            <LButton variant="secondary" size="sm" @click="search = ''">
              {{ t('settings.clearSearch') }}
            </LButton>
          </div>
        </template>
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

    <LSelectionBar
      v-if="canManageAnime"
      fixed
      :count="selection.count.value"
      :total="list.items.value.length"
      @select-all="onSelectAll()"
      @clear="selection.clear()"
    >
      <LSelectionAction icon="droplet" :label="t('selection.color')" @click="colorOpen = true" />
      <LSelectionAction
        icon="trash"
        danger
        :label="t('common.delete')"
        @click="confirmOpen = true"
      />
    </LSelectionBar>

    <BatchTagModal
      :open="colorOpen"
      :title="t('selection.colorTitle')"
      :subtitle="t('selection.appliesToCharacters', { n: selectedIds.length }, selectedIds.length)"
      :categories="['character']"
      :saving="running"
      @save="onBatchColor"
      @close="colorOpen = false"
    />

    <CharacterEditModal
      v-if="canManageAnime"
      :character="editing"
      :open="editorOpen"
      @save="onSave"
      @delete="onDelete"
      @close="onClose"
    />

    <LConfirm
      :open="confirmOpen"
      :title="t('settings.deleteSelectedTitle', { n: selectedIds.length }, selectedIds.length)"
      :body="t('settings.deleteSelectedBody', { names: selectedNames })"
      :confirm-label="t('common.delete')"
      danger
      :loading="running"
      @confirm="onConfirmDelete"
      @cancel="confirmOpen = false"
    />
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
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.chars__search {
  width: 240px;
  height: 38px;
}
@media (max-width: 768px) {
  .chars__tools,
  .chars__search {
    width: 100%;
  }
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
.chars__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  padding: 60px 20px;
  color: var(--color-muted);
  font-size: 13.5px;
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-m);
}
</style>
