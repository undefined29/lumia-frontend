<script setup lang="ts">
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
  select: [id: string, modifiers: { shift: boolean; meta: boolean }]
  selectAll: [on: boolean]
  loadMore: []
}>()

const { t, locale } = useI18n()
</script>

<template>
  <SettingsTable
    :items="characters"
    :item-key="(character) => character.id"
    :row-height="54"
    columns="minmax(0, 1.3fr) minmax(0, 1fr) 100px 32px"
    columns-narrow="minmax(0, 1fr) 52px 32px"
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
      <span role="columnheader">{{ t('settings.character') }}</span>
      <span role="columnheader" class="stable__wide">{{ t('settings.tag') }}</span>
      <span role="columnheader">{{ t('settings.uses') }}</span>
      <span />
    </template>

    <template #row="{ item: character }">
      <span class="ctable__who" role="cell">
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
      <span class="ctable__chip stable__wide" role="cell">
        <LTagChip category="character" :color="character.color ?? undefined" size="md">
          {{ character.tagName }}
        </LTagChip>
      </span>
      <span class="ctable__uses mono" role="cell">
        {{ formatCount(character.usedInCount, locale) }}
      </span>
      <span role="cell">
        <button
          v-if="editable"
          type="button"
          class="ctable__edit"
          :aria-label="t('common.edit')"
          @click.stop="emit('open', character)"
        >
          <LIcon name="edit" :size="13" />
        </button>
      </span>
    </template>

    <template #empty>{{ t('settings.noCharactersMatch') }}</template>
  </SettingsTable>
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
.ctable__chip {
  display: flex;
  min-width: 0;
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
