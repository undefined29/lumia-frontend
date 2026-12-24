<script setup lang="ts">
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
  select: [id: string, modifiers: { shift: boolean; meta: boolean }]
  selectAll: [on: boolean]
  loadMore: []
}>()

const { t, locale } = useI18n()
</script>

<template>
  <SettingsTable
    :items="tags"
    :item-key="(tag) => tag.id"
    :row-height="48"
    columns="minmax(0, 1.8fr) minmax(0, 1fr) 100px 32px"
    columns-narrow="minmax(0, 1fr) 64px 32px"
    :editable="editable"
    :selected-ids="selectedIds"
    :has-more="hasMore"
    :loading-more="loadingMore"
    @open="emit('open', $event)"
    @select="(id, mods) => emit('select', id, mods)"
    @select-all="emit('selectAll', $event)"
    @load-more="emit('loadMore')"
  >
    <template #head>
      <span role="columnheader">{{ t('settings.tag') }}</span>
      <span role="columnheader" class="stable__wide">{{ t('settings.category') }}</span>
      <span role="columnheader">{{ t('settings.uses') }}</span>
      <span />
    </template>

    <template #row="{ item: tag }">
      <span class="tags-table__chip" role="cell">
        <LTagChip :category="tag.category" :color="tag.color" size="md">{{ tag.name }}</LTagChip>
      </span>
      <span class="tags-table__cat stable__wide mono" role="cell">{{ tag.category }}</span>
      <span class="tags-table__uses mono" role="cell">{{ formatCount(tag.count, locale) }}</span>
      <span role="cell">
        <button
          v-if="editable"
          type="button"
          class="tags-table__action"
          :aria-label="t('common.edit')"
          @click.stop="emit('open', tag)"
        >
          <LIcon name="edit" :size="13" />
        </button>
      </span>
    </template>

    <template #empty>{{ t('settings.noTagsMatch') }}</template>
  </SettingsTable>
</template>

<style scoped>
.tags-table__chip {
  display: flex;
  min-width: 0;
}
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
