<script setup lang="ts">
import { computed } from 'vue'
import type { TagRow } from '~/types/view'
import { formatCount } from '~/utils/format'

withDefaults(
  defineProps<{
    tags: TagRow[]
    selectedIds: Set<string>
    /** Editing and selecting are allowed. */
    editable?: boolean
    hasMore?: boolean
    loadingMore?: boolean
  }>(),
  { editable: false, hasMore: false, loadingMore: false },
)
const emit = defineEmits<{
  open: [tag: TagRow]
  menu: [tag: TagRow, position: { x: number; y: number }]
  select: [id: string, modifiers: { shift: boolean; meta: boolean }]
  selectAll: [on: boolean]
  loadMore: []
}>()

const { t, locale } = useI18n()

function onContextMenu(tag: TagRow, event: MouseEvent): void {
  event.preventDefault()
  emit('menu', tag, { x: event.clientX, y: event.clientY })
}

const columns = computed(() => [
  {
    key: 'tag',
    label: t('settings.tag'),
    grow: 1.8,
    min: 120,
    narrow: 'minmax(0, 1fr)',
    required: true,
  },
  { key: 'category', label: t('settings.category') },
  { key: 'uses', label: t('settings.uses'), width: 100, narrow: '64px' },
])
</script>

<template>
  <LTable
    :items="tags"
    :item-key="(tag) => tag.id"
    :row-height="48"
    name="tags"
    :columns="columns"
    :interactive="editable"
    :selected-ids="selectedIds"
    :has-more="hasMore"
    :loading-more="loadingMore"
    @open="emit('open', $event)"
    @contextmenu="onContextMenu"
    @select="(id, mods) => emit('select', id, mods)"
    @select-all="emit('selectAll', $event)"
    @load-more="emit('loadMore')"
  >
    <template #cell-tag="{ item: tag }">
      <LTagChip :category="tag.category" :color="tag.color" size="md">{{ tag.name }}</LTagChip>
    </template>
    <template #cell-category="{ item: tag }">
      <span class="tags-table__cat mono">{{ tag.category }}</span>
    </template>
    <template #cell-uses="{ item: tag }">
      <span class="tags-table__uses mono">{{ formatCount(tag.count, locale) }}</span>
    </template>
    <template #actions="{ item: tag }">
      <button
        v-if="editable"
        type="button"
        class="tags-table__action"
        :aria-label="t('common.edit')"
        @click.stop="emit('open', tag)"
      >
        <LIcon name="edit" :size="13" />
      </button>
    </template>

    <template #empty>{{ t('settings.noTagsMatch') }}</template>
  </LTable>
</template>

<style scoped>
.tags-table__cat {
  font-size: 11px;
  color: var(--color-muted);
  letter-spacing: 0.6px;
  text-transform: uppercase;
}
.tags-table__uses {
  font-size: 12px;
  color: var(--color-text2);
}
.tags-table__action {
  color: var(--color-muted);
  padding: 9px;
  border-radius: var(--radius-s);
  display: inline-flex;
  transition: background var(--dur-fast);
}
.tags-table__action:hover {
  background: var(--color-surface2);
  color: var(--color-text2);
}
</style>
