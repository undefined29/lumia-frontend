<script setup lang="ts">
import type { EpisodeView } from '~/types/view'
import { episodeLabel, formatCount } from '~/utils/format'

withDefaults(
  defineProps<{ episodes: EpisodeView[]; selectedIds: Set<string>; editable?: boolean }>(),
  { editable: false },
)
const emit = defineEmits<{
  open: [EpisodeView]
  edit: [EpisodeView]
  select: [id: string, modifiers: { shift: boolean; meta: boolean }]
  selectAll: [on: boolean]
}>()

const { t, locale } = useI18n()
</script>

<template>
  <LTable
    :items="episodes"
    :item-key="(episode) => episode.id"
    :row-height="58"
    columns="80px 52px minmax(0, 1fr) 120px 32px"
    columns-narrow="64px 40px minmax(0, 1fr) 36px 32px"
    interactive
    :selectable="editable"
    :selected-ids="selectedIds"
    @open="emit('open', $event)"
    @select="(id, mods) => emit('select', id, mods)"
    @select-all="emit('selectAll', $event)"
  >
    <template #head>
      <span />
      <span role="columnheader">№</span>
      <span role="columnheader">{{ t('library.episodeTitleLabel') }}</span>
      <span role="columnheader">
        <span class="stable__wide">{{ t('library.images') }}</span>
      </span>
      <span />
    </template>
    <template #row="{ item: episode }">
      <span class="etable__pic" role="cell">
        <LImage :src="episode.thumbUrl" :hue="episode.hue" alt="" variant="card" />
      </span>
      <span class="etable__num mono" role="cell">{{ episodeLabel(episode.number) }}</span>
      <span
        class="etable__title"
        :class="{ 'etable__title--none': !episode.ownTitle }"
        role="cell"
        >{{ episode.title }}</span
      >
      <span class="etable__num mono" role="cell">
        {{ episode.imagesCount ? formatCount(episode.imagesCount, locale) : '—' }}
      </span>
      <span role="cell">
        <button
          v-if="editable"
          type="button"
          class="etable__edit"
          :aria-label="t('library.editEpisode')"
          @click.stop="emit('edit', episode)"
        >
          <LIcon name="edit" :size="13" />
        </button>
      </span>
    </template>
    <template #empty>{{ t('library.noEpisodes') }}</template>
  </LTable>
</template>

<style scoped>
.etable__pic {
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 4px;
}
.etable__num {
  font-size: 12px;
  color: var(--color-text2);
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
