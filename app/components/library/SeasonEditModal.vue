<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import type { SeasonResponseDto, SeasonStatus, UpdateSeasonDto } from '~/types/season'
import type { SeriesResponseDto } from '~/types/series'

const props = withDefaults(
  defineProps<{
    open: boolean
    /** null for a new one. */
    season: SeasonResponseDto | null
    /** All seasons of the anime. */
    siblings: SeasonResponseDto[]
    episodesCount: number
    imagesCount: number
    saving?: boolean
    deleting?: boolean
    error?: string | null
  }>(),
  { saving: false, deleting: false, error: null },
)
const emit = defineEmits<{
  submit: [payload: UpdateSeasonDto & { number: number }]
  delete: []
  close: []
}>()

const { t } = useI18n()
const { api } = useApi()
const { animeEditing } = useBackendFeatures()

const STATUSES: SeasonStatus[] = ['anons', 'ongoing', 'released']

const number = ref<number | ''>(1)
const title = ref('')
const status = ref<SeasonStatus | ''>('')
const episodes = ref<number | ''>('')
const airedOn = ref('')
const releasedOn = ref('')
const seriesId = ref('')
const unlink = ref(false)

const allSeries = ref<SeriesResponseDto[]>([])

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const { season } = props
    number.value = season?.number ?? Math.max(0, ...props.siblings.map((s) => s.number)) + 1
    title.value = season?.title ?? ''
    status.value = season?.status ?? ''
    episodes.value = season?.episodesCount ?? ''
    airedOn.value = season?.airedOn ?? ''
    releasedOn.value = season?.releasedOn ?? ''
    seriesId.value = season?.seriesId ?? ''
    unlink.value = false
    if (season && animeEditing.value) {
      api
        .listAllSeries()
        .then((list) => (allSeries.value = list))
        .catch(() => {})
    }
  },
)

const moved = computed(() => !!props.season && seriesId.value !== props.season.seriesId)
const takenBy = computed(() =>
  moved.value
    ? undefined
    : props.siblings.find((s) => s.id !== props.season?.id && s.number === number.value),
)
const isNumber = (value: unknown, min: number): boolean =>
  Number.isInteger(value) && Number(value) >= min
const canSubmit = computed(
  () => isNumber(number.value, 1) && (episodes.value === '' || isNumber(episodes.value, 0)),
)
const numberHint = computed(() => {
  if (!takenBy.value) return undefined
  return t(props.season ? 'library.numberSwap' : 'library.numberTaken')
})

function submit(): void {
  const { season } = props
  const payload: UpdateSeasonDto & { number: number } = {
    number: Number(number.value),
    title: title.value.trim() || null,
  }
  if (season && animeEditing.value) {
    payload.status = status.value || null
    payload.episodesCount = episodes.value === '' ? null : Number(episodes.value)
    payload.airedOn = airedOn.value || null
    payload.releasedOn = releasedOn.value || null
    if (unlink.value) payload.shikimoriId = null
    if (moved.value) payload.seriesId = seriesId.value
  }
  emit('submit', payload)
}

const deleteQuestion = computed(() => {
  const { episodesCount: e, imagesCount: i } = props
  return [
    t('library.deleteSeasonConfirm'),
    e
      ? t('library.deleteEpisodesInside', { episodes: t('library.episodesCount', { n: e }, e) })
      : '',
    i ? t('library.imagesStay', { n: i }, i) : '',
  ]
    .filter(Boolean)
    .join(' ')
})
</script>

<template>
  <LFormModal
    :open="open"
    :title="season ? t('library.editSeason') : t('library.newSeason')"
    :submit-label="season ? t('common.save') : t('common.add')"
    :submit-icon="season ? 'check' : 'plus'"
    :can-submit="canSubmit"
    :saving="saving"
    :error="error"
    :delete-label="season ? t('library.deleteSeason') : undefined"
    :delete-question="deleteQuestion"
    :deleting="deleting"
    :max-width="500"
    @submit="submit"
    @delete="emit('delete')"
    @close="emit('close')"
  >
    <div class="sem__main">
      <LField :label="t('library.seasonNumber')">
        <input
          v-model.number="number"
          type="number"
          min="1"
          name="number"
          class="finput"
          :aria-label="t('library.seasonNumber')"
        />
      </LField>
      <LField :label="t('library.seasonTitleOptional')">
        <input
          v-model="title"
          class="finput"
          name="title"
          maxlength="255"
          :placeholder="t('library.seasonTitlePlaceholder')"
          :aria-label="t('library.seasonTitleOptional')"
        />
      </LField>
    </div>
    <p v-if="numberHint" class="sem__hint">{{ numberHint }}</p>

    <template v-if="season && animeEditing">
      <div class="frow">
        <LField :label="t('library.status')">
          <select v-model="status" class="finput" name="status" :aria-label="t('library.status')">
            <option value="">—</option>
            <option v-for="option in STATUSES" :key="option" :value="option">
              {{ t(`library.seasonStatus.${option}`) }}
            </option>
          </select>
        </LField>
        <LField :label="t('library.episodesTotal')">
          <input
            v-model.number="episodes"
            type="number"
            min="0"
            name="episodes"
            class="finput"
            :aria-label="t('library.episodesTotal')"
          />
        </LField>
      </div>
      <div class="frow">
        <LField :label="t('library.airedOn')">
          <input
            v-model="airedOn"
            type="date"
            class="finput"
            name="airedOn"
            :aria-label="t('library.airedOn')"
          />
        </LField>
        <LField :label="t('library.releasedOn')">
          <input
            v-model="releasedOn"
            type="date"
            class="finput"
            name="releasedOn"
            :aria-label="t('library.releasedOn')"
          />
        </LField>
      </div>
      <LField
        v-if="allSeries.length > 1"
        :label="t('library.inAnime')"
        :hint="moved ? t('library.moveSeasonHint') : undefined"
      >
        <select v-model="seriesId" class="finput" name="series" :aria-label="t('library.inAnime')">
          <option v-for="series in allSeries" :key="series.id" :value="series.id">
            {{ series.titleRus }}
          </option>
        </select>
      </LField>
      <label v-if="season.shikimoriId" class="sem__unlink">
        <input v-model="unlink" type="checkbox" name="unlink" />
        <span>
          {{ t('library.unlinkShikimori') }}
          <span class="sem__hint">{{ t('library.unlinkShikimoriHint') }}</span>
        </span>
      </label>
    </template>
  </LFormModal>
</template>

<style scoped>
.sem__main {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  gap: 14px;
}
.sem__hint {
  display: block;
  font-size: 12px;
  line-height: 1.45;
  color: var(--color-muted);
}
.sem__unlink {
  display: flex;
  gap: 10px;
  font-size: 13px;
  cursor: pointer;
}
.sem__unlink input {
  flex-shrink: 0;
  margin: 2px 0 0;
  accent-color: var(--color-accent);
}
</style>
