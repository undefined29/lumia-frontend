<script setup lang="ts">
import { computed } from 'vue'
import type { LibraryItem } from '~/types/view'
import type { LibrarySort } from '~/utils/libraryLayout'
import type { TableColumnDef } from '~/utils/tableColumns'
import { formatCount, formatDate } from '~/utils/format'

defineProps<{ items: LibraryItem[]; sort: LibrarySort; descending: boolean }>()
const emit = defineEmits<{
  open: [LibraryItem]
  menu: [item: LibraryItem, position: { x: number; y: number }]
  sort: [LibrarySort]
}>()

const { t, locale } = useI18n()
const localePath = useLocalePath()
const { isMobile } = useBreakpoint()

const columns = computed(() => {
  const column = (key: LibrarySort, extra: Partial<TableColumnDef>): TableColumnDef => ({
    key,
    label: t(`library.column.${key}`),
    sortable: true,
    ...extra,
  })
  return [
    column('title', { min: 220, narrow: 'minmax(0, 1fr)', required: true }),
    column('year', { width: 96 }),
    column('seasons', { width: 80 }),
    column('episodes', { width: 80 }),
    column('images', { width: 104 }),
    column('rating', { width: 84 }),
    column('recent', { width: 120, hidden: true }),
  ]
})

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
    name="library"
    :columns="columns"
    :sort="{ key: sort, descending }"
    interactive
    :selectable="false"
    @open="emit('open', $event)"
    @sort="emit('sort', $event as LibrarySort)"
    @contextmenu="onContextMenu"
  >
    <template #cell-title="{ item }">
      <a :href="localePath(`/library/${item.id}`)" class="atable__main" @click="onLink">
        <span class="atable__pic">
          <LImage :src="item.coverUrl" :hue="item.hue" alt="" variant="card" />
        </span>
        <span class="atable__text">
          <span class="atable__title">{{ item.title }}</span>
          <span class="atable__sub">
            <span v-if="item.isOngoing" class="atable__ongoing">{{ t('library.ongoing') }} / </span>
            <span v-if="isMobile && item.rating != null" class="atable__rating">
              ★ {{ item.rating.toFixed(1) }} /
            </span>
            {{ item.titleSecondary }}
          </span>
        </span>
      </a>
    </template>
    <template #cell-year="{ item }">
      <span class="atable__cell mono">{{ item.year ?? '—' }}</span>
    </template>
    <template #cell-seasons="{ item }">
      <span class="atable__cell mono">{{ item.seasonsCount }}</span>
    </template>
    <template #cell-episodes="{ item }">
      <span class="atable__cell mono">{{ item.episodesCount }}</span>
    </template>
    <template #cell-images="{ item }">
      <span class="atable__cell mono">{{ formatCount(item.imagesCount, locale) }}</span>
    </template>
    <template #cell-rating="{ item }">
      <span class="atable__cell atable__rating mono">
        {{ item.rating != null ? item.rating.toFixed(1) : '—' }}
      </span>
    </template>
    <template #cell-recent="{ item }">
      <span class="atable__cell mono">{{ formatDate(item.dto.createdAt, locale) }}</span>
    </template>
    <template #actions="{ item }">
      <button
        type="button"
        class="atable__more"
        :aria-label="t('selection.more')"
        aria-haspopup="menu"
        @click.stop="onMenuButton(item, $event)"
      >
        <LIcon name="more" :size="16" :stroke="2.5" />
      </button>
    </template>
  </LTable>
</template>

<style scoped>
.atable__main {
  flex: 1;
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
}
</style>
