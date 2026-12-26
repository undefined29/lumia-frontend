<script setup lang="ts">
import { computed } from 'vue'
import type { EpisodeView } from '~/types/view'
import { episodeLabel, formatCount } from '~/utils/format'

withDefaults(
  defineProps<{ episodes: EpisodeView[]; selectedIds: Set<string>; editable?: boolean }>(),
  { editable: false },
)
const emit = defineEmits<{
  open: [EpisodeView]
  edit: [EpisodeView]
  menu: [episode: EpisodeView, position: { x: number; y: number }]
  select: [id: string, modifiers: { shift: boolean; meta: boolean }]
  selectAll: [on: boolean]
}>()

const { t, locale } = useI18n()
const { isMobile } = useBreakpoint()

function onContextMenu(episode: EpisodeView, event: MouseEvent): void {
  event.preventDefault()
  emit('menu', episode, { x: event.clientX, y: event.clientY })
}

function details({ number, imagesCount: n }: EpisodeView): string {
  const images = n ? ` / ${t('library.imagesCount', { n }, n).toLowerCase()}` : ''
  return episodeLabel(number) + images
}

const columns = computed(() => [
  { key: 'picture', label: t('library.frame'), width: 80, narrow: '64px' },
  { key: 'number', label: '№', width: 52 },
  {
    key: 'title',
    label: t('library.episodeTitleLabel'),
    min: 120,
    narrow: 'minmax(0, 1fr)',
    required: true,
  },
  { key: 'images', label: t('library.column.images'), width: 120 },
])
</script>

<template>
  <LTable
    :items="episodes"
    :item-key="(episode) => episode.id"
    :row-height="58"
    name="episodes"
    :columns="columns"
    interactive
    :selectable="editable"
    :selected-ids="selectedIds"
    @open="emit('open', $event)"
    @contextmenu="onContextMenu"
    @select="(id, mods) => emit('select', id, mods)"
    @select-all="emit('selectAll', $event)"
  >
    <template #cell-picture="{ item: episode }">
      <span class="etable__pic">
        <LImage :src="episode.thumbUrl" :hue="episode.hue" alt="" variant="card" />
      </span>
    </template>
    <template #cell-number="{ item: episode }">
      <span class="etable__num mono">{{ episodeLabel(episode.number) }}</span>
    </template>
    <template #cell-title="{ item: episode }">
      <span class="etable__text">
        <span class="etable__title" :class="{ 'etable__title--none': !episode.ownTitle }">{{
          episode.title
        }}</span>
        <!-- A phone has no room for these columns. -->
        <span v-if="isMobile" class="etable__sub mono">{{ details(episode) }}</span>
      </span>
    </template>
    <template #cell-images="{ item: episode }">
      <span class="etable__num mono">
        {{ episode.imagesCount ? formatCount(episode.imagesCount, locale) : '—' }}
      </span>
    </template>
    <template #actions="{ item: episode }">
      <button
        v-if="editable"
        type="button"
        class="etable__edit"
        :aria-label="t('library.editEpisode')"
        @click.stop="emit('edit', episode)"
      >
        <LIcon name="edit" :size="13" />
      </button>
    </template>
    <template #empty>{{ t('library.noEpisodes') }}</template>
  </LTable>
</template>

<style scoped>
.etable__pic {
  width: 100%;
  min-width: 48px;
  max-width: 80px;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 4px;
}
.etable__num {
  font-size: 12px;
  color: var(--color-text2);
}
.etable__text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.etable__sub {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 10.5px;
  color: var(--color-muted);
}
.etable__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13.5px;
  font-weight: 500;
}
.etable__title--none {
  font-weight: 400;
  color: var(--color-muted);
}
.etable__edit {
  display: inline-flex;
  padding: 9px;
  border-radius: var(--radius-s);
  color: var(--color-muted);
}
.etable__edit:hover {
  background: var(--color-surface2);
  color: var(--color-text2);
}
</style>
