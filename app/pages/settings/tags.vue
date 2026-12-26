<script setup lang="ts">
import { ref, shallowRef, computed, watch, onMounted, onUnmounted } from 'vue'
import type { TagRow } from '~/types/view'
import type { TagCategory, TagResponseDto, UpdateTagDto } from '~/types/tag'
import { TAG_CATEGORIES } from '~/types/tag'
import { narrowCategory, categoryColorVar } from '~/utils/tags'
import { useInfiniteList } from '~/composables/useInfiniteList'
import { useSelection } from '~/composables/useSelection'

definePageMeta({ layout: 'default' })

const { t } = useI18n()
const { api } = useApi()
const { canManageAnime } = usePermissions()

useSeoMeta({
  title: () => t('seo.settingsTitle'),
  description: () => t('seo.settingsDescription'),
})

const search = ref('')
const categoryFilter = ref<TagCategory | null>(null)
const editing = ref<TagRow | null>(null)
const editorOpen = ref(false)

function mapRows(dtos: TagResponseDto[]): TagRow[] {
  return dtos.map((dto) => ({
    id: dto.id,
    name: dto.name,
    category: narrowCategory(dto.category),
    color: dto.colorOverride ?? undefined,
    count: dto.usageCount,
  }))
}

const PAGE_SIZE = 100
const SEARCH_DEBOUNCE_MS = 250

// What the loaded rows were asked for; it follows the inputs with a delay.
const query = ref<{ search?: string; category?: TagCategory }>({})
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch([search, categoryFilter], () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    query.value = {
      search: search.value.trim() || undefined,
      category: categoryFilter.value ?? undefined,
    }
  }, SEARCH_DEBOUNCE_MS)
})
onUnmounted(() => clearTimeout(searchTimer))

const list = useInfiniteList<TagRow>({
  limit: PAGE_SIZE,
  getId: (tag) => String(tag.id),
  fetchPage: async ({ lastSeenId, limit }) => ({
    items: mapRows(
      await api.listTags({
        ...query.value,
        limit,
        ...(lastSeenId ? { lastSeenId: Number(lastSeenId) } : {}),
      }),
    ),
  }),
  watch: [query],
})
const tags = list.items

// The rows stay while a new search is loading, and the table has its own "nothing found".
const status = computed(() =>
  list.status.value === 'empty' || (list.status.value === 'loading' && tags.value.length)
    ? 'success'
    : list.status.value,
)
const countLabel = computed(() => `${tags.value.length}${list.hasMore.value ? '+' : ''}`)

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  return tags.value
    .filter((tag) => !categoryFilter.value || tag.category === categoryFilter.value)
    .filter((tag) => !q || tag.name.toLowerCase().includes(q))
    .slice()
    .sort((a, b) => b.count - a.count)
})

function colorVarFor(category: TagCategory): string {
  return categoryColorVar(category)
}

// It stays when the search changes: several tags can be found one after another.
const selection = useSelection('tags-selection')
const seen = useSeenItems(tags, (tag) => String(tag.id))
const selectedIds = computed(() => [...selection.selected.value])
const orderedIds = computed(() => filtered.value.map((tag) => String(tag.id)))

function onSelect(id: string, mods: { shift: boolean; meta: boolean }): void {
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

const { running, run } = useBatch(selection)
const batchOpen = ref(false)
const selectedTags = computed(() => selectedIds.value.flatMap((id) => seen.get(id) ?? []))
/** The tags that the open dialog is about. */
const subject = shallowRef<TagRow[]>([])
const subjectIds = computed(() => subject.value.map((tag) => String(tag.id)))
const subjectCategories = computed(() => [...new Set(subject.value.map((tag) => tag.category))])
function openFor(dialog: 'edit' | 'delete', about: TagRow[]): void {
  subject.value = about
  if (dialog === 'edit') batchOpen.value = true
  else deleteOpen.value = true
}

async function onBatchEdit(patch: UpdateTagDto): Promise<void> {
  const done = await run(
    subjectIds.value,
    (id) => api.updateTag(id, patch),
    (n) => t('selection.tagsChanged', { n }),
  )
  batchOpen.value = false
  tags.value = tags.value.map((tag) =>
    done.includes(String(tag.id))
      ? {
          ...tag,
          ...(patch.category ? { category: narrowCategory(patch.category) } : {}),
          ...(patch.colorOverride !== undefined ? { color: patch.colorOverride ?? undefined } : {}),
        }
      : tag,
  )
}

function onEdit(tag: TagRow): void {
  editing.value = tag
  editorOpen.value = true
}

function onClose(): void {
  editorOpen.value = false
}

async function onSave(payload: {
  name: string
  category: TagCategory
  color: string | null
}): Promise<void> {
  const target = editing.value
  if (!target) return
  const prev = tags.value
  tags.value = tags.value.map((tag) =>
    tag.id === target.id
      ? {
          ...tag,
          name: payload.name,
          category: payload.category,
          color: payload.color ?? undefined,
        }
      : tag,
  )
  onClose()
  try {
    await api.updateTag(target.id, {
      name: payload.name,
      category: payload.category,
      colorOverride: payload.color,
    })
  } catch {
    tags.value = prev
  }
}

// ── Deleting ─────────────────────────────────────────────────────────────────
const { deleteTags: canDelete } = useBackendFeatures()
const { forget: forgetCharacters } = useCharacterSearch()
const deleteOpen = ref(false)

async function deleteTags(ids: string[]): Promise<void> {
  const done = await run(
    ids,
    (id) => api.deleteTag(id),
    (n) => t('selection.tagsDeleted', { n }),
  )
  tags.value = tags.value.filter((tag) => !done.includes(String(tag.id)))
  // A tag of a character takes the character with it.
  if (done.length) forgetCharacters()
}
async function onDelete(): Promise<void> {
  const target = editing.value
  if (!target) return
  onClose()
  await deleteTags([String(target.id)])
}
async function onBatchDelete(): Promise<void> {
  await deleteTags(subjectIds.value)
  deleteOpen.value = false
}

// ── Right click ──────────────────────────────────────────────────────────────
const { toTag, toTags } = useGalleryLink()
const { copyText } = useCopyLink()
const router = useRouter()
const {
  place: menu,
  items: menuItems,
  single,
  open: openMenu,
  close: closeMenu,
  run: ctx,
  runOne: ctxOne,
} = useItemMenu<TagRow>((tag) =>
  selection.selected.value.has(String(tag.id)) ? selectedTags.value : null,
)
function openImagesTab(tag: TagRow): void {
  window.open(router.resolve(toTag(tag.name)).href, '_blank', 'noopener')
}
</script>

<template>
  <SettingsShell fill :tags-count="countLabel">
    <div class="tags" :class="{ 'tags--picked': selection.count.value }">
      <header class="tags__header">
        <div class="tags__eyebrow mono">{{ t('settings.tagsTotal', { n: countLabel }) }}</div>
        <h1 class="tags__title">{{ t('settings.tagsTitle') }}</h1>
        <p class="tags__desc">{{ t('settings.tagsDesc') }}</p>
      </header>

      <div class="tags__toolbar">
        <LSearchField v-model="search" class="tags__search" :placeholder="t('settings.findTag')" />
        <button
          type="button"
          class="tags__pill"
          :class="{ 'tags__pill--active': categoryFilter === null }"
          @click="categoryFilter = null"
        >
          {{ t('settings.all') }}
        </button>
        <button
          v-for="cat in TAG_CATEGORIES"
          :key="cat"
          type="button"
          class="tags__pill tags__pill--cat mono"
          :class="{ 'tags__pill--cat-active': categoryFilter === cat }"
          :style="{
            '--cat-color': colorVarFor(cat),
            background:
              categoryFilter === cat
                ? `color-mix(in srgb, ${colorVarFor(cat)} 13%, transparent)`
                : 'transparent',
            color: categoryFilter === cat ? colorVarFor(cat) : 'var(--color-muted)',
            borderColor:
              categoryFilter === cat
                ? `color-mix(in srgb, ${colorVarFor(cat)} 33%, transparent)`
                : 'var(--color-border)',
          }"
          @click="categoryFilter = cat"
        >
          <span class="tags__pill-dot" :style="{ background: colorVarFor(cat) }" />
          {{ cat }}
        </button>
      </div>

      <LAsyncState :status="status" :error="list.error.value" @retry="list.retry()">
        <TagsTable
          :tags="filtered"
          :selected-ids="selection.selected.value"
          :editable="canManageAnime"
          :has-more="list.hasMore.value"
          :loading-more="list.loadingMore.value"
          @open="onEdit"
          @menu="openMenu"
          @select="onSelect"
          @select-all="onSelectAll"
          @load-more="list.loadMore()"
        />
      </LAsyncState>
    </div>

    <LSelectionBar
      v-if="canManageAnime"
      fixed
      :count="selection.count.value"
      :total="filtered.length"
      @select-all="onSelectAll()"
      @clear="selection.clear()"
    >
      <LSelectionAction
        icon="edit"
        :label="t('selection.editTags')"
        @click="openFor('edit', selectedTags)"
      />
      <LSelectionAction
        v-if="canDelete"
        icon="trash"
        danger
        :label="t('selection.delete')"
        @click="openFor('delete', selectedTags)"
      />
    </LSelectionBar>

    <LConfirm
      :open="deleteOpen"
      :title="t('selection.deleteTagsTitle', { n: subject.length }, subject.length)"
      :body="`${subjectCategories.includes('character') ? t('tagEdit.deleteCharacter') + ' ' : ''}${t('tagEdit.deleteNote')}`"
      :confirm-label="t('common.delete')"
      danger
      :loading="running"
      @confirm="onBatchDelete"
      @cancel="deleteOpen = false"
    />

    <BatchTagModal
      :open="batchOpen"
      :title="t('selection.editTagsTitle')"
      :subtitle="t('selection.appliesToTags', { n: subject.length }, subject.length)"
      :categories="subjectCategories"
      with-category
      :saving="running"
      @save="onBatchEdit"
      @close="batchOpen = false"
    />

    <TagEditModal
      :tag="editing"
      :open="editorOpen"
      :deletable="canDelete"
      @save="onSave"
      @remove="onDelete"
      @close="onClose"
    />

    <LContextMenu :open="menu.open" :x="menu.x" :y="menu.y" @close="closeMenu">
      <div v-if="!single" class="lmenu-count mono">
        {{ t('selection.selected') }}: {{ menuItems.length }}
      </div>
      <template v-if="single">
        <LMenuItem
          icon="grid"
          :disabled="!single.count"
          @select="ctxOne((tag) => navigateTo(toTag(tag.name)))"
          >{{ t('tagEdit.toImages') }}</LMenuItem
        >
        <LMenuItem icon="external" :disabled="!single.count" @select="ctxOne(openImagesTab)">{{
          t('gallery.openInTab')
        }}</LMenuItem>
        <LMenuItem
          v-if="canManageAnime"
          icon="check"
          @select="ctxOne((tag) => selection.toggle(String(tag.id)))"
          >{{
            t(
              selection.selected.value.has(String(single.id))
                ? 'gallery.deselect'
                : 'gallery.select',
            )
          }}</LMenuItem
        >
        <LMenuDivider />
        <LMenuItem icon="copy" @select="ctxOne((tag) => copyText(tag.name))">{{
          t('settings.copyTag')
        }}</LMenuItem>
      </template>
      <LMenuItem
        v-else
        icon="grid"
        @select="ctx((tags) => navigateTo(toTags(tags.map((tag) => tag.name))))"
        >{{ t('gallery.showTogether') }}</LMenuItem
      >
      <template v-if="canManageAnime">
        <LMenuDivider />
        <LMenuItem v-if="single" icon="edit" @select="ctxOne(onEdit)">{{
          t('tagEdit.title')
        }}</LMenuItem>
        <LMenuItem icon="droplet" @select="ctx((tags) => openFor('edit', tags))">{{
          t('selection.editTags')
        }}</LMenuItem>
        <template v-if="canDelete">
          <LMenuDivider />
          <LMenuItem icon="trash" danger @select="ctx((tags) => openFor('delete', tags))">{{
            t('common.delete')
          }}</LMenuItem>
        </template>
      </template>
    </LContextMenu>
  </SettingsShell>
</template>

<style scoped>
/* Room to scroll the last rows out from under the selection bar. */
.tags--picked {
  padding-bottom: 64px;
}
.tags__header {
  margin-bottom: var(--space-6);
}
.tags__eyebrow {
  font-size: 11px;
  color: var(--color-muted);
  letter-spacing: 1.4px;
  margin-bottom: 6px;
}
.tags__title {
  margin: 0;
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.6px;
}
.tags__desc {
  margin: 6px 0 0;
  color: var(--color-muted);
  font-size: 13.5px;
}
.tags__toolbar {
  display: flex;
  gap: 10px;
  margin-bottom: 18px;
  align-items: center;
  flex-wrap: wrap;
}
.tags__search {
  width: 240px;
  max-width: 100%;
}
.tags__pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  font-size: 12px;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-text2);
  font-weight: 500;
  border: 1px solid var(--color-border);
  transition: background var(--dur-fast);
}
.tags__pill--active {
  background: var(--color-accent);
  color: var(--color-accent-contrast);
  font-weight: 600;
  border-color: var(--color-accent);
}
.tags__pill--cat {
  font-size: 11.5px;
  letter-spacing: 0.4px;
  text-transform: uppercase;
}
.tags__pill-dot {
  width: 5px;
  height: 5px;
  border-radius: 3px;
}

@media (max-width: 768px) {
  .tags__search {
    width: 100%;
  }
}
</style>
