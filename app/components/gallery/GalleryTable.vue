<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ImageView } from '~/types/view'
import type { ImageSortDirection, ImageSortType } from '~/types/image'
import type { GalleryLayout, TableColumn } from '~/stores/galleryLayout'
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
const { isMobile } = useBreakpoint()

const WIDTHS: Record<TableColumn, string> = {
  series: 'minmax(120px, 1.1fr)',
  tags: '56px',
  date: '112px',
  timecode: '84px',
  dimensions: '104px',
  fileSize: '84px',
  format: '64px',
  type: '88px',
}
const SORT_BY: Partial<Record<TableColumn, ImageSortType>> = {
  date: 'createdAt',
  timecode: 'timestampSeconds',
  dimensions: 'resolution',
  fileSize: 'fileSize',
}

const columns = computed(
  () => `minmax(200px, 1.5fr) ${props.look.columns.map((column) => WIDTHS[column]).join(' ')} 36px`,
)
// Every picture gets the same place, as wide as a screenshot, so that the texts line up.
const picture = computed(() => ({
  height: props.look.rowHeight - 10,
  width: Math.round(((props.look.rowHeight - 10) * 16) / 9),
}))
const twoLines = computed(() => props.look.rowHeight >= 52)

const MAX_CHARACTERS = 2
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

function sortOf(column: TableColumn): ImageSortType | undefined {
  const type = SORT_BY[column]
  return type && props.sortable.includes(type) ? type : undefined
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
    :columns="columns"
    columns-narrow="minmax(0, 1fr) 36px"
    interactive
    :selected-ids="selectedIds"
    :has-more="hasMore"
    :loading-more="loadingMore"
    @open="(image) => navigateTo(localePath(`/image/${image.id}`))"
    @select="(id, mods) => emit('select', id, mods)"
    @select-all="emit('selectAll', $event)"
    @contextmenu="onContextMenu"
    @load-more="emit('loadMore')"
  >
    <template #head>
      <span role="columnheader">{{ t('galleryLook.image') }}</span>
      <span
        v-for="column in look.columns"
        :key="column"
        role="columnheader"
        class="stable__wide"
        :aria-sort="
          sortOf(column) !== sortType
            ? undefined
            : sortDirection === 'asc'
              ? 'ascending'
              : 'descending'
        "
      >
        <button
          v-if="sortOf(column)"
          type="button"
          class="gtable__sort mono"
          :class="{ 'gtable__sort--on': sortOf(column) === sortType }"
          @click="emit('sort', sortOf(column)!)"
        >
          {{ t(`galleryLook.column.${column}`) }}
          <LIcon
            v-if="sortOf(column) === sortType"
            :name="sortDirection === 'asc' ? 'arrowUp' : 'arrowDown'"
            :size="11"
            :stroke="2"
          />
        </button>
        <template v-else>{{ t(`galleryLook.column.${column}`) }}</template>
      </span>
      <span />
    </template>

    <template #row="{ item: image }">
      <a :href="localePath(`/image/${image.id}`)" class="gtable__main" role="cell" @click="onLink">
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
              v-for="tag in characters(image).slice(0, MAX_CHARACTERS)"
              :key="tag.name"
              category="character"
              :color="tag.color"
              size="sm"
            >
              {{ tag.name }}
            </LTagChip>
            <span v-if="characters(image).length > MAX_CHARACTERS" class="gtable__muted mono">
              +{{ characters(image).length - MAX_CHARACTERS }}
            </span>
            <span v-if="!characters(image).length" class="gtable__muted">
              {{ t('galleryLook.noCharacters') }}
            </span>
          </span>
          <span v-if="twoLines" class="gtable__details mono">{{ details(image) }}</span>
        </span>
      </a>

      <template v-for="column in look.columns" :key="column">
        <span v-if="column === 'series'" class="gtable__series stable__wide" role="cell">
          <span class="gtable__line">{{ image.seriesTitle ?? '—' }}</span>
          <span v-if="twoLines && seasonLabel(image)" class="gtable__details mono">
            {{ seasonLabel(image) }}
          </span>
        </span>
        <span
          v-else
          class="gtable__cell stable__wide mono"
          role="cell"
          :title="column === 'date' ? formatDateTime(image.createdAt, locale) : undefined"
        >
          {{ cell(column, image) }}
        </span>
      </template>

      <span role="cell">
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
      </span>
    </template>
  </LTable>
</template>

<style scoped>
/* The gallery scrolls under its own header: the titles stick to the top of the scrolled area. */
.gtable {
  --stable-top: -22px;
}
.gtable__main {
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
.gtable__sort {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 0;
  letter-spacing: inherit;
  text-transform: inherit;
}
.gtable__sort:hover,
.gtable__sort--on {
  color: var(--color-text);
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
