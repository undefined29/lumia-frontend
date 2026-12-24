<script setup lang="ts">
import type { LibraryItem } from '~/types/view'
import type { LibrarySort } from '~/utils/libraryLayout'
import { formatCount } from '~/utils/format'

defineProps<{ items: LibraryItem[]; sort: LibrarySort; descending: boolean }>()
const emit = defineEmits<{
  open: [LibraryItem]
  menu: [item: LibraryItem, position: { x: number; y: number }]
  sort: [LibrarySort]
}>()

const { t, locale } = useI18n()
const localePath = useLocalePath()

const COLUMNS: LibrarySort[] = ['year', 'seasons', 'episodes', 'images', 'rating']

// A real link, for a new tab; otherwise the row does it.
function onLink(event: MouseEvent): void {
  if (event.metaKey || event.ctrlKey || event.shiftKey) event.stopPropagation()
  else event.preventDefault()
}
function onMenuButton(item: LibraryItem, event: MouseEvent): void {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  emit('menu', item, { x: box.left, y: box.bottom + 4 })
}
function onContextMenu(item: LibraryItem, event: MouseEvent): void {
  event.preventDefault()
  emit('menu', item, { x: event.clientX, y: event.clientY })
}
</script>

<template>
  <LTable
    :items="items"
    :item-key="(item) => item.id"
    :row-height="68"
    columns="minmax(220px, 1fr) 96px 80px 80px 104px 84px 36px"
    columns-narrow="minmax(0, 1fr) 40px 36px"
    interactive
    :selectable="false"
    @open="emit('open', $event)"
    @contextmenu="onContextMenu"
  >
    <template #head>
      <span
        v-for="column in ['title', ...COLUMNS] as LibrarySort[]"
        :key="column"
        role="columnheader"
        :class="{ stable__wide: column !== 'title' && column !== 'rating' }"
        :aria-sort="column !== sort ? undefined : descending ? 'descending' : 'ascending'"
      >
        <button
          type="button"
          class="atable__sort mono"
          :class="{ 'atable__sort--on': column === sort }"
          @click="emit('sort', column)"
        >
          <span :class="{ stable__wide: column === 'rating' }">{{
            t(`library.column.${column}`)
          }}</span>
          <LIcon v-if="column === 'rating'" name="star" :size="11" class="atable__short" />
          <LIcon
            v-if="column === sort"
            :name="descending ? 'arrowDown' : 'arrowUp'"
            :size="11"
            :stroke="2"
          />
        </button>
      </span>
      <span />
    </template>

    <template #row="{ item }">
      <a :href="localePath(`/library/${item.id}`)" class="atable__main" role="cell" @click="onLink">
        <span class="atable__pic">
          <LImage :src="item.coverUrl" :hue="item.hue" alt="" variant="card" />
        </span>
        <span class="atable__text">
          <span class="atable__title">{{ item.title }}</span>
          <span class="atable__sub">
            <span v-if="item.isOngoing" class="atable__ongoing">{{ t('library.ongoing') }} · </span>
            {{ item.titleSecondary }}
          </span>
        </span>
      </a>
      <span class="atable__cell stable__wide mono" role="cell">{{ item.year ?? '—' }}</span>
      <span class="atable__cell stable__wide mono" role="cell">{{ item.seasonsCount }}</span>
      <span class="atable__cell stable__wide mono" role="cell">{{ item.episodesCount }}</span>
      <span class="atable__cell stable__wide mono" role="cell">
        {{ formatCount(item.imagesCount, locale) }}
      </span>
      <span class="atable__cell atable__rating mono" role="cell">
        {{ item.rating != null ? item.rating.toFixed(1) : '—' }}
      </span>
      <span role="cell">
        <button
          type="button"
          class="atable__more"
          :aria-label="t('selection.more')"
          aria-haspopup="menu"
          @click.stop="onMenuButton(item, $event)"
        >
          <LIcon name="more" :size="16" :stroke="2.5" />
        </button>
      </span>
    </template>
  </LTable>
</template>

<style scoped>
.atable__main {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
  height: 100%;
  color: inherit;
}
.atable__pic {
  flex-shrink: 0;
  width: 92px;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 5px;
}
.atable__text {
  min-width: 0;
}
.atable__title,
.atable__sub {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.atable__title {
  font-size: 14px;
  font-weight: 500;
}
.atable__sub {
  margin-top: 3px;
  font-size: 12px;
  color: var(--color-muted);
}
.atable__ongoing {
  color: var(--color-ok);
}
.atable__cell {
  font-size: 12.5px;
  color: var(--color-text2);
  white-space: nowrap;
}
.atable__rating {
  color: var(--color-warn);
}
.atable__sort {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 0;
  letter-spacing: inherit;
  text-transform: inherit;
}
.atable__sort:hover,
.atable__sort--on {
  color: var(--color-text);
}
.atable__short {
  display: none;
}
.atable__more {
  display: inline-flex;
  padding: 10px;
  margin: 0 -10px;
  color: var(--color-muted);
}
.atable__more:hover {
  color: var(--color-text);
}
@media (max-width: 768px) {
  .atable__pic {
    width: 72px;
  }
  .atable__short {
    display: block;
  }
}
</style>
