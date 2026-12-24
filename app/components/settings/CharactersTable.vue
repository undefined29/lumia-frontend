<script setup lang="ts">
import { computed } from 'vue'
import type { CharacterView } from '~/types/view'
import { formatCount } from '~/utils/format'

const props = withDefaults(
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
  selectAll: []
  clear: []
  loadMore: []
}>()

const { t, locale } = useI18n()

const selectedCount = computed(
  () => props.characters.filter((character) => props.selectedIds.has(character.id)).length,
)
const all = computed(
  () => selectedCount.value > 0 && selectedCount.value === props.characters.length,
)

function select(id: string, event: MouseEvent): void {
  emit('select', id, { shift: event.shiftKey, meta: event.metaKey || event.ctrlKey })
}

// Like the cards: a click opens, but once something is selected it selects.
function onRowClick(character: CharacterView, event: MouseEvent): void {
  if (!props.editable) return
  if (props.selectedIds.size || event.shiftKey || event.metaKey || event.ctrlKey) {
    select(character.id, event)
  } else {
    emit('open', character)
  }
}

const columns = computed(() => {
  const check = props.editable ? '32px ' : ''
  return {
    wide: `${check}minmax(0, 1.3fr) minmax(0, 1fr) 100px 32px`,
    narrow: `${check}minmax(0, 1fr) 52px 32px`,
  }
})
</script>

<template>
  <SettingsTable
    :items="characters"
    :item-key="(character) => character.id"
    :row-height="54"
    :columns="columns.wide"
    :columns-narrow="columns.narrow"
    :has-more="hasMore"
    :loading-more="loadingMore"
    @load-more="emit('loadMore')"
  >
    <template #head>
      <span v-if="editable" role="columnheader">
        <button
          type="button"
          class="ctable__check"
          role="checkbox"
          :aria-checked="all ? 'true' : selectedCount ? 'mixed' : 'false'"
          :aria-label="t('settings.selectAllCharacters')"
          :title="t('settings.selectAllCharacters')"
          @click="all ? emit('clear') : emit('selectAll')"
        >
          <span class="ctable__box" :class="{ 'ctable__box--on': selectedCount }">
            <LIcon v-if="all" name="check" :size="12" :stroke="2.5" />
            <span v-else-if="selectedCount" class="ctable__some" />
          </span>
        </button>
      </span>
      <span role="columnheader">{{ t('settings.character') }}</span>
      <span role="columnheader" class="stable__wide">{{ t('settings.tag') }}</span>
      <span role="columnheader">{{ t('settings.uses') }}</span>
      <span />
    </template>

    <template #row="{ item: character }">
      <div
        class="stable__row ctable__row"
        :class="{
          'ctable__row--editable': editable,
          'ctable__row--selected': selectedIds.has(character.id),
        }"
        role="row"
        :aria-selected="selectedIds.has(character.id)"
        @click="onRowClick(character, $event)"
      >
        <span v-if="editable" role="cell">
          <button
            type="button"
            class="ctable__check"
            role="checkbox"
            :aria-checked="selectedIds.has(character.id)"
            :aria-label="t('settings.selectCharacter')"
            @click.stop="select(character.id, $event)"
          >
            <span class="ctable__box" :class="{ 'ctable__box--on': selectedIds.has(character.id) }">
              <LIcon v-if="selectedIds.has(character.id)" name="check" :size="12" :stroke="2.5" />
            </span>
          </button>
        </span>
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
      </div>
    </template>

    <template #empty>{{ t('state.empty') }}</template>
  </SettingsTable>
</template>

<style scoped>
.ctable__row {
  transition: background var(--dur-fast);
}
.ctable__row--editable {
  cursor: pointer;
}
.ctable__row--editable:hover {
  background: var(--color-surface);
}
.ctable__row--selected,
.ctable__row--selected:hover {
  background: color-mix(in srgb, var(--color-accent) 9%, transparent);
}

/* The button is larger than the box in it: easy to hit, also with a finger. */
.ctable__check {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin: 0 -6px 0 -14px;
}
.stable__head .ctable__check {
  height: 36px;
}
.ctable__box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  border: 1.5px solid var(--color-border-hi);
  background: var(--color-surface2);
  color: var(--color-accent-contrast);
  transition:
    background var(--dur-fast),
    border-color var(--dur-fast);
}
.ctable__check:hover .ctable__box {
  border-color: var(--color-muted);
}
.ctable__box--on,
.ctable__check:hover .ctable__box--on {
  background: var(--color-accent);
  border-color: var(--color-accent);
}
.ctable__some {
  width: 8px;
  height: 2px;
  border-radius: 1px;
  background: currentColor;
}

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
