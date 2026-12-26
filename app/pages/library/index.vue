<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, useTemplateRef } from 'vue'
import type { LibraryItem } from '~/types/view'
import type { SeasonResponseDto, UpdateSeasonDto } from '~/types/season'
import type { SeriesResponseDto } from '~/types/series'
import { ApiError } from '~/types/api'
import { deriveSeriesAggregates } from '~/utils/adapters'
import { imageUrlFromKey, shikimoriUrl, thumbUrlFromKey } from '~/utils/format'
import {
  CARD_SHAPES,
  LIBRARY_SORTS,
  cardWidth,
  cardsPerRow,
  maxCards,
  parseLibraryLayout,
  type CardShape,
  type LibrarySort,
} from '~/utils/libraryLayout'

const { t, locale } = useI18n()
const localePath = useLocalePath()
const config = useRuntimeConfig()
const { api } = useApi()
const adapters = useAdapters()
const { canManageAnime } = usePermissions()
const { toSeries } = useGalleryLink()

const baseCdnUrl = config.public.baseCdnUrl as string

type FilterKey = 'all' | 'ongoing' | 'finished' | 'hasGallery' | 'empty'
const FILTERS: FilterKey[] = ['all', 'ongoing', 'finished', 'hasGallery', 'empty']

const search = ref('')
const activeFilter = ref<FilterKey>('all')

const resource = useAsyncResource<LibraryItem[]>(
  async () => {
    const [series, facets] = await Promise.all([
      api.listAllSeries(),
      api.gallerySeries().catch(() => ({ series: [] })),
    ])
    const images = new Map(facets.series.map((s) => [s.seriesId, s.imagesCount]))
    return Promise.all(series.map((dto) => loadItem(dto, images.get(dto.id) ?? 0)))
  },
  // An empty library shows its own page, with the button to add the first anime.
  { isEmpty: () => false },
)
async function loadItem(dto: SeriesResponseDto, imagesCount: number): Promise<LibraryItem> {
  const [seasons, cover] = await Promise.all([
    api.listSeasons(dto.id).catch(() => [] as SeasonResponseDto[]),
    dto.coverImageId ? api.getImage(dto.coverImageId).catch(() => null) : null,
  ])
  return {
    ...adapters.toAnimeView({ ...dto, ...deriveSeriesAggregates(seasons) }),
    coverUrl: thumbUrlFromKey(cover?.storageKey, baseCdnUrl, true) || null,
    coverFullUrl: imageUrlFromKey(cover?.storageKey, baseCdnUrl) || null,
    imagesCount,
    shikimoriId: seasons.find((season) => season.shikimoriId)?.shikimoriId ?? null,
    dto,
  }
}

// ── Look ─────────────────────────────────────────────────────────────────────
const { value: layout, change } = useScreenSetting('library', parseLibraryLayout)

const VIEWS = computed(() => [
  { value: 'cards' as const, icon: 'grid', label: t('library.viewCards') },
  { value: 'table' as const, icon: 'list', label: t('library.viewTable') },
])
const shapes = computed(() =>
  (Object.keys(CARD_SHAPES) as CardShape[]).map((value) => ({
    value,
    label: t(`library.shapes.${value}`),
    aspect: CARD_SHAPES[value],
  })),
)

const gridHost = ref<HTMLElement | null>(null)
const gridWidth = ref(0)
let resize: ResizeObserver | null = null
onMounted(() => {
  resize = new ResizeObserver(([entry]) => (gridWidth.value = entry!.contentRect.width))
  if (gridHost.value) resize.observe(gridHost.value)
})
onUnmounted(() => resize?.disconnect())

const columns = computed(() => cardsPerRow(gridWidth.value, layout.value))
const cardPx = computed(() => cardWidth(gridWidth.value, columns.value))
const gridStyle = computed(() => ({
  '--columns': columns.value,
  '--aspect': CARD_SHAPES[layout.value.shape],
}))
function setPerRow(count: number): void {
  change({ cardWidth: Math.round(cardWidth(gridWidth.value, count)) })
}

// ── Order and filters ────────────────────────────────────────────────────────
// Names from A to Z, everything else from the most.
const descending = computed(() => (layout.value.sort === 'title') === layout.value.reversed)

function sortBy(sort: LibrarySort): void {
  change({ sort, reversed: sort === layout.value.sort ? !layout.value.reversed : false })
}

const SORT_VALUES: Record<Exclude<LibrarySort, 'title'>, (item: LibraryItem) => number> = {
  recent: (item) => new Date(item.dto.createdAt).getTime(),
  rating: (item) => item.rating ?? 0,
  year: (item) => Number(item.year?.slice(-4) ?? 0),
  seasons: (item) => item.seasonsCount,
  episodes: (item) => item.episodesCount,
  images: (item) => item.imagesCount,
}

function matchesFilter(item: LibraryItem): boolean {
  switch (activeFilter.value) {
    case 'ongoing':
      return item.isOngoing
    case 'finished':
      return !item.isOngoing
    case 'hasGallery':
      return item.imagesCount > 0
    case 'empty':
      return item.imagesCount === 0
    default:
      return true
  }
}

const visible = computed<LibraryItem[]>(() => {
  const term = search.value.trim().toLowerCase()
  const { sort } = layout.value
  const direction = descending.value ? -1 : 1
  return (resource.data.value ?? [])
    .filter(
      (item) =>
        matchesFilter(item) &&
        [item.dto.titleRus, item.dto.titleEng, item.dto.titleJap].some((title) =>
          title?.toLowerCase().includes(term),
        ),
    )
    .sort(
      (a, b) =>
        direction *
        (sort === 'title'
          ? a.title.localeCompare(b.title, locale.value)
          : SORT_VALUES[sort](a) - SORT_VALUES[sort](b)),
    )
})

const totalCount = computed(() => resource.data.value?.length ?? 0)
const showFilters = ref(true)

// ── Actions ──────────────────────────────────────────────────────────────────
const menu = ref<{ open: boolean; x: number; y: number; item: LibraryItem | null }>({
  open: false,
  x: 0,
  y: 0,
  item: null,
})
function openMenu(item: LibraryItem, position: { x: number; y: number }): void {
  menu.value = { open: true, ...position, item }
}
function closeMenu(): void {
  menu.value = { ...menu.value, open: false }
}

/** Closes the menu and does it with the anime it was about. */
function ctx(action: (item: LibraryItem) => unknown): void {
  closeMenu()
  if (menu.value.item) action(menu.value.item)
}
const { copyLink, copyText } = useCopyLink()
const hrefOf = (item: LibraryItem): string => localePath(`/library/${item.id}`)
function openTab(url: string): void {
  window.open(url, '_blank', 'noopener')
}

const editor = useTemplateRef('editor')
function openEditor(how: 'edit' | 'pickCover' | 'askDelete', item: LibraryItem): void {
  editor.value?.[how](item.dto, item.coverUrl, {
    seasons: item.seasonsCount,
    episodes: item.episodesCount,
    images: item.imagesCount,
  })
}
async function onSaved(dto: SeriesResponseDto): Promise<void> {
  const old = resource.data.value?.find((item) => item.id === dto.id)
  const item = await loadItem(dto, old?.imagesCount ?? 0)
  resource.data.value = (resource.data.value ?? []).map((other) =>
    other.id === item.id ? item : other,
  )
}
function onDeleted(id: string): void {
  resource.data.value = (resource.data.value ?? []).filter((item) => item.id !== id)
}

// ── New seasons ──────────────────────────────────────────────────────────────
const seasonOpen = ref(false)
const seasonFor = ref<{ dto: SeriesResponseDto; seasons: SeasonResponseDto[] } | null>(null)
const savingSeason = ref(false)
const seasonError = ref<string | null>(null)

async function openNewSeason({ dto }: LibraryItem): Promise<void> {
  // Their numbers are needed for the next one.
  const seasons = await api.listSeasons(dto.id).catch(() => null)
  if (!seasons) return
  seasonFor.value = { dto, seasons }
  seasonError.value = null
  seasonOpen.value = true
}
async function createSeason(payload: UpdateSeasonDto & { number: number }): Promise<void> {
  const target = seasonFor.value
  if (!target) return
  savingSeason.value = true
  try {
    const { number, title } = payload
    await api.createSeason(target.dto.id, { number, title: title ?? undefined })
    seasonOpen.value = false
    await onSaved(target.dto)
  } catch (error: unknown) {
    seasonError.value =
      error instanceof ApiError && error.message ? error.message : t('library.createSeasonFailed')
  } finally {
    savingSeason.value = false
  }
}

/** The anime that gets the imported season; null to import a new anime. */
const importInto = ref<SeriesResponseDto | null>(null)
const importOpen = ref(false)
const importing = ref(false)
const importError = ref<string | null>(null)

function openImport(into: SeriesResponseDto | null = null): void {
  importInto.value = into
  importError.value = null
  importOpen.value = true
}

async function submitImport(url: string): Promise<void> {
  importing.value = true
  importError.value = null
  try {
    const into = importInto.value
    if (into) await api.importSeason(into.id, url)
    else await api.importSeries(url)
    importOpen.value = false
    if (into) await onSaved(into)
    else await resource.retry()
  } catch (error: unknown) {
    importError.value = error instanceof ApiError ? error.message : t('library.importFailed')
  } finally {
    importing.value = false
  }
}

useSeoMeta({
  title: () => t('seo.libraryTitle'),
  description: () => t('seo.libraryDescription'),
})
</script>

<template>
  <div class="library">
    <header class="library__head">
      <div class="library__heading">
        <div class="library__label mono">
          {{ t('library.titlesCount', { n: totalCount }, totalCount) }}
        </div>
        <h1 class="library__title">{{ t('library.yourAnime') }}</h1>
      </div>

      <div class="library__tools">
        <label class="library__search">
          <LIcon name="search" :size="16" class="library__search-icon" />
          <input
            v-model="search"
            type="search"
            class="library__search-input"
            :placeholder="t('library.searchTitles')"
            :aria-label="t('library.searchTitles')"
          />
        </label>
        <LButton
          variant="secondary"
          icon="filter"
          :aria-pressed="showFilters"
          @click="showFilters = !showFilters"
          >{{ t('library.filters') }}</LButton
        >
        <LDropdown v-if="canManageAnime" align="right">
          <template #trigger="{ open, toggle }">
            <LButton variant="primary" icon="plus" :aria-expanded="open" @click="toggle">{{
              t('library.addTitle')
            }}</LButton>
          </template>
          <template #menu="{ close }">
            <LMenuItem icon="download" @select="(close(), openImport())">{{
              t('library.importShikimori')
            }}</LMenuItem>
            <LMenuItem icon="edit" @select="(close(), editor?.create())">{{
              t('library.createByHand')
            }}</LMenuItem>
          </template>
        </LDropdown>
      </div>
    </header>

    <div v-if="showFilters" class="library__bar">
      <span class="library__bar-label mono">{{ t('library.filter') }}</span>
      <button
        v-for="key in FILTERS"
        :key="key"
        type="button"
        class="pill"
        :class="{ 'pill--active': activeFilter === key }"
        :aria-pressed="activeFilter === key"
        @click="activeFilter = key"
      >
        {{ t(`library.${key}`) }}
      </button>
      <span class="library__bar-spacer" />
      <LDropdown align="right">
        <template #trigger="{ toggle }">
          <button
            type="button"
            class="pill pill--sort"
            :aria-label="t('gallery.sortLabel')"
            @click="toggle"
          >
            <LIcon :name="descending ? 'arrowDown' : 'arrowUp'" :size="12" />
            {{ t(`library.sort_${layout.sort}`) }}
            <LIcon name="chev" :size="12" />
          </button>
        </template>
        <template #menu>
          <button
            v-for="key in LIBRARY_SORTS"
            :key="key"
            type="button"
            class="menu-item"
            :class="{ 'menu-item--active': layout.sort === key }"
            @click="sortBy(key)"
          >
            {{ t(`library.sort_${key}`) }}
            <LIcon
              v-if="layout.sort === key"
              :name="descending ? 'arrowDown' : 'arrowUp'"
              :size="13"
            />
          </button>
        </template>
      </LDropdown>
      <LSegmented
        :model-value="layout.view"
        :options="VIEWS"
        :label="t('gallery.view')"
        @update:model-value="change({ view: $event })"
      />
      <LDropdown v-if="layout.view === 'cards'" align="right" panel>
        <template #trigger="{ open, toggle }">
          <LButton
            variant="ghost"
            size="sm"
            icon="sliders"
            :aria-label="t('gallery.density')"
            :title="t('gallery.density')"
            :aria-expanded="open"
            @click="toggle"
          />
        </template>
        <template #menu>
          <LLookPanel
            :title="t('library.viewCards')"
            :changed="layout.cardWidth !== null || layout.shape !== 'wide'"
            @reset="change({ cardWidth: null, shape: 'wide' })"
          >
            <LRange
              :model-value="columns"
              :min="1"
              :max="maxCards(gridWidth)"
              :label="t('library.perRow')"
              @update:model-value="setPerRow"
            />
            <LChoice
              :model-value="layout.shape"
              :options="shapes"
              :label="t('library.shape')"
              @update:model-value="change({ shape: $event, cardWidth: null })"
            />
          </LLookPanel>
        </template>
      </LDropdown>
    </div>

    <div ref="gridHost" :style="gridStyle">
      <LAsyncState
        :status="resource.status.value"
        :error="resource.error.value"
        @retry="resource.retry"
      >
        <template #loading>
          <LTableSkeleton v-if="layout.view === 'table'" :row-height="68" :rows="10" />
          <div v-else class="library__grid">
            <LSkeleton
              v-for="n in columns * 2"
              :key="n"
              height="0"
              radius="var(--radius-m)"
              class="library__skeleton"
            />
          </div>
        </template>

        <div v-if="!visible.length" class="library__empty">
          <span class="library__empty-text">{{
            totalCount ? t('library.noMatches') : t('library.noAnime')
          }}</span>
        </div>
        <AnimeTable
          v-else-if="layout.view === 'table'"
          :items="visible"
          :sort="layout.sort"
          :descending="descending"
          @open="navigateTo(localePath(`/library/${$event.id}`))"
          @menu="openMenu"
          @sort="sortBy"
        />
        <div v-else class="library__grid">
          <AnimeCard
            v-for="anime in visible"
            :key="anime.id"
            v-reveal
            :anime="anime"
            :aspect="CARD_SHAPES[layout.shape]"
            :width="cardPx"
            @menu="openMenu(anime, $event)"
          />
        </div>
      </LAsyncState>
    </div>

    <LContextMenu :open="menu.open" :x="menu.x" :y="menu.y" @close="closeMenu">
      <LMenuItem icon="external" @select="ctx((item) => openTab(hrefOf(item)))">{{
        t('gallery.openInTab')
      }}</LMenuItem>
      <LMenuItem
        icon="grid"
        :disabled="!menu.item?.imagesCount"
        @select="ctx((item) => navigateTo(toSeries(item)))"
        >{{ t('tagEdit.toImages') }}</LMenuItem
      >
      <LMenuItem
        v-if="menu.item?.shikimoriId"
        icon="globe"
        @select="ctx((item) => openTab(shikimoriUrl(item.shikimoriId!)))"
        >{{ t('library.openShikimori') }}</LMenuItem
      >
      <LMenuDivider />
      <LMenuItem icon="link" @select="ctx((item) => copyLink(hrefOf(item)))">{{
        t('image.copyLink')
      }}</LMenuItem>
      <LMenuItem icon="copy" @select="ctx((item) => copyText(item.title))">{{
        t('library.copyTitle')
      }}</LMenuItem>
      <template v-if="canManageAnime">
        <LMenuDivider />
        <LMenuItem icon="edit" @select="ctx((item) => openEditor('edit', item))">{{
          t('library.editSeries')
        }}</LMenuItem>
        <LMenuItem icon="picture" @select="ctx((item) => openEditor('pickCover', item))">{{
          t('library.pickCover')
        }}</LMenuItem>
        <LMenuDivider />
        <LMenuItem icon="plus" @select="ctx(openNewSeason)">{{ t('library.newSeason') }}</LMenuItem>
        <LMenuItem icon="download" @select="ctx((item) => openImport(item.dto))">{{
          t('library.importSeasonTitle')
        }}</LMenuItem>
        <LMenuDivider />
        <LMenuItem icon="trash" danger @select="ctx((item) => openEditor('askDelete', item))">{{
          t('library.deleteSeries')
        }}</LMenuItem>
      </template>
    </LContextMenu>

    <SeriesEditor
      ref="editor"
      @saved="onSaved"
      @created="navigateTo(localePath(`/library/${$event.id}`))"
      @deleted="onDeleted"
    />
    <SeasonEditModal
      :open="seasonOpen"
      :season="null"
      :siblings="seasonFor?.seasons ?? []"
      :episodes-count="0"
      :images-count="0"
      :saving="savingSeason"
      :error="seasonError"
      @submit="createSeason"
      @close="seasonOpen = false"
    />
    <ImportShikimoriModal
      :open="importOpen"
      :title="t(importInto ? 'library.importSeasonTitle' : 'library.importTitle')"
      :saving="importing"
      :error="importError"
      @submit="submitImport"
      @close="importOpen = false"
    />
  </div>
</template>

<style scoped>
.library {
  padding: var(--space-8) var(--space-8) var(--space-7);
}
.library__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-4);
  margin-bottom: var(--space-6);
  flex-wrap: wrap;
}
.library__label {
  font-size: 11px;
  letter-spacing: 1.4px;
  color: var(--color-muted);
  margin-bottom: 6px;
}
.library__title {
  font-size: 30px;
  font-weight: 600;
  letter-spacing: -0.7px;
}
.library__tools {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  flex-wrap: wrap;
}
.library__search {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  height: 38px;
  width: 280px;
  max-width: 100%;
  padding: 0 14px;
  background: var(--color-surface2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-m);
}
.library__search:focus-within {
  border-color: var(--color-border-hi);
}
.library__search-icon {
  color: var(--color-muted);
  flex-shrink: 0;
}
.library__search-input {
  flex: 1;
  min-width: 0;
  background: none;
  border: 0;
  outline: none;
  font-size: 13.5px;
  color: var(--color-text);
}
.library__search-input::placeholder {
  color: var(--color-muted);
}
.library__bar {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
  margin-bottom: var(--space-6);
}
.library__bar-label {
  font-size: 11px;
  letter-spacing: 1px;
  color: var(--color-muted);
  margin-right: var(--space-1);
}
.library__bar-spacer {
  flex: 1;
}
.pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: var(--radius-pill);
  font-size: 12.5px;
  font-weight: 500;
  color: var(--color-text2);
  background: transparent;
  border: 1px solid var(--color-border);
  transition: background var(--dur-fast);
}
.pill:hover:not(.pill--active) {
  background: var(--color-surface2);
}
.pill--active {
  background: var(--color-accent);
  color: var(--color-accent-contrast);
  border-color: var(--color-accent);
  font-weight: 600;
}
.pill--sort {
  background: var(--color-surface2);
}
.menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  text-align: left;
  padding: 8px 10px;
  border-radius: var(--radius-s);
  font-size: 13px;
  color: var(--color-text2);
}
.menu-item:hover {
  background: var(--color-surface2);
  color: var(--color-text);
}
.menu-item--active {
  color: var(--color-accent);
}
.library__grid {
  display: grid;
  grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
  gap: 16px;
}
.library__skeleton {
  aspect-ratio: var(--aspect);
  height: auto !important;
}
.library__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
}
.library__empty-text {
  font-size: 13.5px;
  color: var(--color-muted);
}

@media (max-width: 768px) {
  .library {
    padding: var(--space-5) var(--space-4) var(--space-6);
  }
  .library__tools,
  .library__search {
    width: 100%;
  }
  .library__bar-label,
  .library__bar-spacer {
    display: none;
  }
}
</style>
