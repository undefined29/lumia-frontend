<script setup lang="ts">
import { computed } from 'vue'
import type { CharacterView } from '~/types/view'
import { formatCount } from '~/utils/format'

withDefaults(
  defineProps<{
    characters: CharacterView[]
    selectedIds: Set<string>
    /** Editing and selecting are allowed. */
    editable?: boolean
    hasMore?: boolean
    loadingMore?: boolean
  }>(),
  { editable: false, hasMore: false, loadingMore: false },
)
const emit = defineEmits<{
  open: [character: CharacterView]
  menu: [character: CharacterView, position: { x: number; y: number }]
  select: [id: string, modifiers: { shift: boolean; meta: boolean }]
  selectAll: [on: boolean]
  loadMore: []
}>()

const { t, locale } = useI18n()

function onContextMenu(character: CharacterView, event: MouseEvent): void {
  event.preventDefault()
  emit('menu', character, { x: event.clientX, y: event.clientY })
}

const columns = computed(() => [
  {
    key: 'name',
    label: t('settings.character'),
    grow: 1.3,
    min: 140,
    narrow: 'minmax(0, 1fr)',
    required: true,
  },
  { key: 'tag', label: t('settings.tag') },
  { key: 'uses', label: t('settings.uses'), width: 100, narrow: '52px' },
])
</script>

<template>
  <LTable
    :items="characters"
    :item-key="(character) => character.id"
    :row-height="54"
    name="characters"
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
    <template #cell-name="{ item: character }">
      <span class="ctable__who">
        <LAvatar
          :name="character.displayName"
          :src="character.avatarUrl"
          :hue="character.hue"
          :size="36"
          class="ctable__avatar"
        />
        <span class="ctable__names">
          <span class="ctable__name">{{ character.displayName }}</span>
          <span class="ctable__tag mono">{{ character.tagName }}</span>
        </span>
      </span>
    </template>
    <template #cell-tag="{ item: character }">
      <LTagChip category="character" :color="character.color ?? undefined" size="md">
        {{ character.tagName }}
      </LTagChip>
    </template>
    <template #cell-uses="{ item: character }">
      <span class="ctable__uses mono">{{ formatCount(character.usedInCount, locale) }}</span>
    </template>
    <template #actions="{ item: character }">
      <button
        v-if="editable"
        type="button"
        class="ctable__edit"
        :aria-label="t('common.edit')"
        @click.stop="emit('open', character)"
      >
        <LIcon name="edit" :size="13" />
      </button>
    </template>

    <template #empty>{{ t('settings.noCharactersMatch') }}</template>
  </LTable>
</template>

<style scoped>
.ctable__who {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
}
.ctable__avatar {
  border-radius: var(--radius-s);
}
.ctable__names {
  min-width: 0;
}
.ctable__name,
.ctable__tag {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ctable__name {
  font-size: 13.5px;
  font-weight: 500;
}
/* The tag has its own column where there is room for one. */
.ctable__tag {
  display: none;
  font-size: 10.5px;
  color: var(--color-muted);
}
.ctable__uses {
  font-size: 12px;
  color: var(--color-text2);
}
.ctable__edit {
  color: var(--color-muted);
  padding: 9px;
  border-radius: var(--radius-s);
  display: inline-flex;
  transition: background var(--dur-fast);
}
.ctable__edit:hover {
  background: var(--color-surface2);
  color: var(--color-text2);
}

@media (max-width: 768px) {
  .ctable__tag {
    display: block;
  }
}
</style>
