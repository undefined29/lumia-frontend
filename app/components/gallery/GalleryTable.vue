<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ImageView } from '~/types/view'
import type { ImageSortDirection, ImageSortType } from '~/types/image'
import {
  COLUMN_SORTS,
  TABLE_COLUMNS,
  type GalleryLayout,
  type TableColumn,
} from '~/utils/galleryLayout'
import type { ViewportRect } from '~/composables/useMarqueeSelection'
import { episodeLabel, formatBytes, formatDate, formatDateTime, padId } from '~/utils/format'
import { formatTimecode } from '~/utils/timecode'

// The gallery as a list of files with their details.

const props = withDefaults(
  defineProps<{
    images: ImageView[]
    look: GalleryLayout
    selectedIds: Set<string>
    sortType: ImageSortType
    sortDirection: ImageSortDirection
    /** What the server can sort by. */
    sortable: readonly ImageSortType[]
    loadingMore?: boolean
    hasMore?: boolean
    contextEnabled?: boolean
  }>(),
  { loadingMore: false, hasMore: false, contextEnabled: false },
)
const emit = defineEmits<{
  select: [id: string, modifiers: { shift: boolean; meta: boolean }]
  selectAll: [on: boolean]
  contextmenu: [id: string, position: { x: number; y: number }]
  loadMore: []
  favorite: [id: string, next: boolean]
  sort: [ImageSortType]
}>()

const { t, locale } = useI18n()
const localePath = useLocalePath()
const { isMobile, width: screenWidth } = useBreakpoint()

const columns = useGalleryColumns(() => props.sortable)
const sorted = computed(() => {
  const column = Object.entries(COLUMN_SORTS).find(([, type]) => type === props.sortType)
  return column ? { key: column[0], descending: props.sortDirection === 'desc' } : null
})
/** Columns that are one short text. */
const PLAIN = TABLE_COLUMNS.filter((column) => column !== 'series')
// Every picture gets the same place, as wide as a screenshot, so that the texts line up.
const picture = computed(() => {
  const width = ((props.look.rowHeight - 10) * 16) / 9
  // A phone needs the room for the texts as well.
  const shown = Math.round(isMobile.value ? Math.min(width, screenWidth.value * 0.23) : width)
  return { height: Math.round((shown * 9) / 16), width: shown }
})
const twoLines = computed(() => props.look.rowHeight >= 52)

const shownCharacters = computed(() => (isMobile.value ? 1 : 2))
function characters(image: ImageView) {
  return image.tagGroups.character ?? []
}
function seasonLabel(image: ImageView): string {
  if (image.seasonNumber === null || image.episodeNumber === null) return ''
  return `S${image.seasonNumber} · ${episodeLabel(image.episodeNumber)}`
}
function details(image: ImageView): string {
  if (!isMobile.value) return padId(image.id)
  return [image.seriesTitle, formatDate(image.createdAt, locale.value)].filter(Boolean).join(' · ')
}
function cell(column: TableColumn, image: ImageView): string {
  switch (column) {
    case 'tags':
      return String(image.tags.length)
    case 'date':
      return formatDate(image.createdAt, locale.value)
    case 'timecode':
      return image.timestampSeconds === null ? '—' : formatTimecode(image.timestampSeconds)
    case 'dimensions':
      return `${image.width}×${image.height}`
    case 'fileSize':
      return formatBytes(image.fileSize, locale.value)
    case 'format':
      return image.format.toUpperCase()
    case 'type':
      return t(`image.type_${image.sourceType}`)
    default:
      return ''
  }
}

// A real link, for a new tab. While selecting, the row takes the click.
function onLink(event: MouseEvent): void {
  if (props.selectedIds.size || event.shiftKey || event.metaKey || event.ctrlKey) {
    event.preventDefault()
  } else {
    event.stopPropagation()
    void navigateTo((event.currentTarget as HTMLAnchorElement).pathname)
    event.preventDefault()
  }
}
function onContextMenu(image: ImageView, event: MouseEvent): void {
  if (!props.contextEnabled) return
  event.preventDefault()
  emit('contextmenu', image.id, { x: event.clientX, y: event.clientY })
}

const table = ref<{
  hitTest: (rect: ViewportRect) => string[]
  reveal: (id: string) => Promise<void>
} | null>(null)
defineExpose({
  hitTest: (rect: ViewportRect) => table.value?.hitTest(rect) ?? [],
  reveal: async (id: string) => table.value?.reveal(id),
})
</script>

<template>
  <LTable
    ref="table"
    class="gtable"
    :items="images"
    :item-key="(image) => image.id"
    :row-height="look.rowHeight"
    name="gallery"
    :columns="columns"
    :sort="sorted"
    interactive
    :selected-ids="selectedIds"
    :has-more="hasMore"
    :loading-more="loadingMore"
    @sort="emit('sort', COLUMN_SORTS[$event as TableColumn]!)"
    @open="(image) => navigateTo(localePath(`/image/${image.id}`))"
    @select="(id, mods) => emit('select', id, mods)"
    @select-all="emit('selectAll', $event)"
    @contextmenu="onContextMenu"
    @load-more="emit('loadMore')"
  >
    <template #cell-image="{ item: image }">
      <a :href="localePath(`/image/${image.id}`)" class="gtable__main" @click="onLink">
        <span class="gtable__slot" :style="{ width: `${picture.width}px` }">
          <span
            class="gtable__pic"
            :style="{
              height: `${picture.height}px`,
              width: `${Math.min(picture.height * image.aspectRatio, picture.width)}px`,
            }"
          >
            <LImage :src="image.thumbUrl || null" :hue="image.hue" alt="" variant="card" />
          </span>
        </span>
        <span class="gtable__text">
          <span class="gtable__chips">
            <LTagChip
              v-for="tag in characters(image).slice(0, shownCharacters)"
              :key="tag.name"
              category="character"
              :color="tag.color"
              size="sm"
            >
              {{ tag.name }}
            </LTagChip>
            <span v-if="characters(image).length > shownCharacters" class="gtable__muted mono">
              +{{ characters(image).length - shownCharacters }}
            </span>
            <span v-if="!characters(image).length" class="gtable__muted">
              {{ t('galleryLook.noCharacters') }}
            </span>
          </span>
          <span v-if="twoLines" class="gtable__details mono">{{ details(image) }}</span>
        </span>
      </a>
    </template>
    <template #cell-series="{ item: image }">
      <span class="gtable__series">
        <span class="gtable__line">{{ image.seriesTitle ?? '—' }}</span>
        <span v-if="twoLines && seasonLabel(image)" class="gtable__details mono">
          {{ seasonLabel(image) }}
        </span>
      </span>
    </template>
    <template v-for="column in PLAIN" :key="column" #[`cell-${column}`]="{ item: image }">
      <span
        class="gtable__cell mono"
        :title="column === 'date' ? formatDateTime(image.createdAt, locale) : undefined"
      >
        {{ cell(column, image) }}
      </span>
    </template>
    <template #actions="{ item: image }">
      <button
        type="button"
        class="gtable__fav"
        :class="{ 'gtable__fav--on': image.favorite }"
        :aria-pressed="image.favorite"
        :aria-label="t('gallery.favorite')"
        @click.stop="emit('favorite', image.id, !image.favorite)"
      >
        <LIcon name="star" :size="15" :stroke="image.favorite ? 0 : 1.6" />
      </button>
    </template>
  </LTable>
</template>

<style scoped>
/* The gallery scrolls under its own header: the titles stick to the top of the scrolled area. */
.gtable {
  --stable-top: -22px;
}
.gtable__main {
  flex: 1;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
  height: 100%;
}
.gtable__slot {
  display: flex;
  justify-content: center;
  flex-shrink: 0;
}
.gtable__pic {
  overflow: hidden;
  border-radius: 5px;
}
.gtable__text {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.gtable__chips {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.gtable__chips > .chip {
  min-width: 0;
}
.gtable__chips > .gtable__muted {
  flex-shrink: 0;
}
.gtable__muted {
  font-size: 12px;
  color: var(--color-muted);
}
.gtable__details {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 10.5px;
  color: var(--color-muted);
}
.gtable__series {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.gtable__line {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
}
.gtable__cell {
  font-size: 12px;
  color: var(--color-text2);
  white-space: nowrap;
}
.gtable__fav {
  display: inline-flex;
  padding: 10px;
  margin: 0 -10px;
  color: var(--color-mute2);
  transition: color var(--dur-fast);
}
.gtable__fav:hover {
  color: var(--color-text2);
}
.gtable__fav--on,
.gtable__fav--on:hover {
  color: var(--color-warn);
}
.gtable__fav--on :deep(svg) {
  fill: var(--color-warn);
}
</style>
