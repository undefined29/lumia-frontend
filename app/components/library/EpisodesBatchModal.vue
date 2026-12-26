<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import type { EpisodeView } from '~/types/view'
import type { SeasonResponseDto } from '~/types/season'
import type { SeriesResponseDto } from '~/types/series'

// New numbers for the selected episodes, or another season.

const props = withDefaults(
  defineProps<{
    mode: 'renumber' | 'move' | null
    selected: EpisodeView[]
    siblings: EpisodeView[]
    seriesId: string
    seasonId: string | null
    saving?: boolean
  }>(),
  { saving: false },
)
const emit = defineEmits<{ renumber: [Map<string, number>]; move: [seasonId: string]; close: [] }>()

const { t } = useI18n()
const { api } = useApi()
const { toSeasonView } = useAdapters()

const first = ref<number | ''>(1)
const allSeries = ref<SeriesResponseDto[]>([])
const seasons = ref<SeasonResponseDto[]>([])
const targetSeries = ref('')
const targetSeason = ref('')

const ordered = computed(() => [...props.selected].sort((a, b) => a.number - b.number))
const choices = computed(() => seasons.value.filter((season) => season.id !== props.seasonId))

watch(
  () => props.mode,
  (mode) => {
    if (!mode) return
    first.value = ordered.value[0]?.number ?? 1
    targetSeason.value = ''
    if (mode === 'move') {
      targetSeries.value = props.seriesId
      void loadSeasons(props.seriesId)
      api
        .listAllSeries()
        .then((list) => (allSeries.value = list))
        .catch(() => {})
    }
  },
)
async function loadSeasons(seriesId: string): Promise<void> {
  seasons.value = []
  targetSeason.value = ''
  const list = await api.listSeasons(seriesId).catch(() => [])
  if (targetSeries.value !== seriesId) return
  seasons.value = list
  targetSeason.value = choices.value[0]?.id ?? ''
}

const numbers = computed(
  () => new Map(ordered.value.map((episode, i) => [episode.id, Number(first.value) + i])),
)
const clash = computed(() => {
  const wanted = new Set(numbers.value.values())
  return props.siblings.some((e) => !numbers.value.has(e.id) && wanted.has(e.number))
})
const validFirst = computed(() => Number.isInteger(first.value) && Number(first.value) >= 1)
const canSubmit = computed(() =>
  props.mode === 'move' ? !!targetSeason.value : validFirst.value && !clash.value,
)
const last = computed(() => Number(first.value) + props.selected.length - 1)

function submit(): void {
  if (props.mode === 'move') emit('move', targetSeason.value)
  else emit('renumber', numbers.value)
}
</script>

<template>
  <LFormModal
    :open="!!mode"
    :title="mode === 'move' ? t('library.moveEpisodes') : t('library.renumber')"
    :submit-label="mode === 'move' ? t('library.move') : t('common.save')"
    :can-submit="canSubmit"
    :saving="saving"
    @submit="submit"
    @close="emit('close')"
  >
    <template v-if="mode === 'move'">
      <LField :label="t('library.inAnime')">
        <select
          v-model="targetSeries"
          class="finput"
          name="series"
          :aria-label="t('library.inAnime')"
          @change="loadSeasons(targetSeries)"
        >
          <option v-for="series in allSeries" :key="series.id" :value="series.id">
            {{ series.titleRus }}
          </option>
        </select>
      </LField>
      <LField
        :label="t('library.season')"
        :hint="choices.length ? t('library.moveEpisodesHint') : t('library.noOtherSeason')"
      >
        <select
          v-model="targetSeason"
          class="finput"
          name="season"
          :disabled="!choices.length"
          :aria-label="t('library.season')"
        >
          <option v-for="season in choices" :key="season.id" :value="season.id">
            {{ season.number }} – {{ toSeasonView(season).title }}
          </option>
        </select>
      </LField>
    </template>
    <LField
      v-else
      :label="t('library.firstNumber')"
      :hint="
        clash
          ? t('library.numbersTaken')
          : validFirst
            ? t('library.renumberHint', { from: first, to: last })
            : undefined
      "
    >
      <input
        v-model.number="first"
        type="number"
        min="1"
        name="first"
        class="finput"
        :aria-label="t('library.firstNumber')"
      />
    </LField>
  </LFormModal>
</template>
