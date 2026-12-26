<script setup lang="ts">
import { ref, computed } from 'vue'
import type { SeriesResponseDto, UpdateSeriesDto } from '~/types/series'
import type { AvatarChoice } from '~/types/view'
import { ApiError } from '~/types/api'
import { hueFromId } from '~/utils/hue'

// Creating, editing and deleting an anime, for the library and the page of the anime.

interface Contents {
  seasons: number
  episodes: number
  images: number
}
const emit = defineEmits<{
  saved: [SeriesResponseDto]
  created: [SeriesResponseDto]
  deleted: [string]
}>()

const { t } = useI18n()
const { api } = useApi()
const toasts = useToasts()

const open = ref(false)
const target = ref<SeriesResponseDto | null>(null)
const contents = ref<Contents>({ seasons: 0, episodes: 0, images: 0 })
const saving = ref(false)
const deleting = ref(false)
const error = ref<string | null>(null)
const picking = ref(false)
/** Opened for one thing only, without the form. */
const only = ref<'cover' | 'delete' | null>(null)
const pickerTitle = useId()

const titleRus = ref('')
const titleEng = ref('')
const titleJap = ref('')
const rating = ref<number | ''>('')
const cover = ref<AvatarChoice | null>(null)

const validRating = computed(
  () => rating.value === '' || (Number(rating.value) >= 0 && Number(rating.value) <= 10),
)
const canSubmit = computed(() => !!titleRus.value.trim() && validRating.value)

function start(series: SeriesResponseDto | null): void {
  target.value = series
  titleRus.value = series?.titleRus ?? ''
  titleEng.value = series?.titleEng ?? ''
  titleJap.value = series?.titleJap ?? ''
  rating.value = series?.rating && !Number.isNaN(Number(series.rating)) ? Number(series.rating) : ''
  cover.value = null
  picking.value = false
  only.value = null
  error.value = null
  open.value = true
}
function edit(series: SeriesResponseDto, coverUrl: string | null, inside: Contents): void {
  start(series)
  contents.value = inside
  if (series.coverImageId) cover.value = { imageId: series.coverImageId, url: coverUrl ?? '' }
}
function pickCover(series: SeriesResponseDto, coverUrl: string | null, inside: Contents): void {
  edit(series, coverUrl, inside)
  only.value = 'cover'
  picking.value = true
}
function askDelete(series: SeriesResponseDto, coverUrl: string | null, inside: Contents): void {
  edit(series, coverUrl, inside)
  only.value = 'delete'
}
defineExpose({ create: () => start(null), edit, pickCover, askDelete })

function closePicker(): void {
  picking.value = false
  if (only.value === 'cover') open.value = false
}
async function onPick(choice: AvatarChoice): Promise<void> {
  cover.value = choice
  if (only.value !== 'cover' || !target.value) {
    picking.value = false
    return
  }
  try {
    emit('saved', await api.updateSeries(target.value.id, { coverImageId: choice.imageId }))
    toasts.push(t('library.coverChanged'), { tone: 'success' })
  } catch {
    toasts.push(t('library.saveFailed'), { tone: 'error' })
  }
  closePicker()
}

async function submit(): Promise<void> {
  saving.value = true
  error.value = null
  const fields: UpdateSeriesDto & { titleRus: string } = {
    titleRus: titleRus.value.trim(),
    titleEng: titleEng.value.trim() || null,
    titleJap: titleJap.value.trim() || null,
    rating: rating.value === '' ? null : String(rating.value),
    coverImageId: cover.value?.imageId ?? null,
  }
  try {
    if (target.value) {
      emit('saved', await api.updateSeries(target.value.id, fields))
    } else {
      // When creating, the server takes no null.
      const given = Object.entries(fields).filter(([, value]) => value !== null)
      emit(
        'created',
        await api.createSeries({ titleRus: fields.titleRus, ...Object.fromEntries(given) }),
      )
    }
    open.value = false
  } catch (e: unknown) {
    error.value = e instanceof ApiError && e.message ? e.message : t('library.saveFailed')
  } finally {
    saving.value = false
  }
}

const deleteQuestion = computed(() => {
  const { seasons, episodes, images } = contents.value
  const inside = seasons
    ? t('library.deleteInside', {
        seasons: t('library.seasonsCount', { n: seasons }, seasons),
        episodes: t('library.episodesCount', { n: episodes }, episodes),
      })
    : ''
  const stay = images ? t('library.imagesStay', { n: images }, images) : ''
  return [t('library.deleteSeriesQuestion', { title: target.value?.titleRus ?? '' }), inside, stay]
    .filter(Boolean)
    .join(' ')
})
async function remove(): Promise<void> {
  const series = target.value
  if (!series) return
  deleting.value = true
  error.value = null
  try {
    await api.deleteSeries(series.id)
    open.value = false
    toasts.push(t('library.seriesDeleted', { title: series.titleRus }), { tone: 'success' })
    emit('deleted', series.id)
  } catch (e: unknown) {
    error.value =
      (e as { status?: number }).status === 409
        ? t('library.seriesHasSeasons')
        : t('library.deleteFailed')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <LFormModal
    :open="open && !picking && !only"
    :title="target ? t('library.editSeries') : t('library.newSeries')"
    :submit-label="target ? t('common.save') : t('common.add')"
    :submit-icon="target ? 'check' : 'plus'"
    :can-submit="canSubmit"
    :saving="saving"
    :error="error"
    :delete-label="target ? t('library.deleteSeries') : undefined"
    :delete-question="deleteQuestion"
    :deleting="deleting"
    :max-width="520"
    @submit="submit"
    @delete="remove"
    @close="open = false"
  >
    <div class="sed__cover">
      <button
        type="button"
        class="sed__preview"
        :aria-label="t('library.pickCover')"
        @click="picking = true"
      >
        <LImage
          :key="cover?.imageId"
          variant="poster"
          :src="cover?.url || null"
          :hue="hueFromId(target?.id ?? '0')"
          alt=""
        />
      </button>
      <div class="sed__coveracts">
        <LButton variant="secondary" size="sm" icon="picture" @click="picking = true">
          {{ t('library.pickCover') }}
        </LButton>
        <LButton v-if="cover" variant="ghost" size="sm" icon="x" @click="cover = null">
          {{ t('library.removeCover') }}
        </LButton>
      </div>
    </div>
    <LField :label="t('library.titleRus')">
      <input
        v-model="titleRus"
        class="finput"
        name="titleRus"
        maxlength="255"
        :aria-label="t('library.titleRus')"
      />
    </LField>
    <LField :label="t('library.titleEng')">
      <input
        v-model="titleEng"
        class="finput"
        name="titleEng"
        maxlength="255"
        :aria-label="t('library.titleEng')"
      />
    </LField>
    <div class="frow">
      <LField :label="t('library.titleJap')">
        <input
          v-model="titleJap"
          class="finput"
          name="titleJap"
          maxlength="255"
          :aria-label="t('library.titleJap')"
        />
      </LField>
      <LField :label="t('library.ratingLabel')">
        <input
          v-model.number="rating"
          type="number"
          min="0"
          max="10"
          step="0.01"
          class="finput"
          name="rating"
          :aria-label="t('library.ratingLabel')"
        />
      </LField>
    </div>
  </LFormModal>

  <LModal :open="open && picking" :max-width="720" :labelled-by="pickerTitle" @close="closePicker">
    <LDialogHead :title-id="pickerTitle" @close="closePicker">
      {{ t('library.pickCover') }}
    </LDialogHead>
    <ImagePicker
      :query="{}"
      :narrowed="target ? { seriesId: target.id } : {}"
      :narrow-label="t('library.onlyThisAnime')"
      :narrow="!!target && contents.images > 0"
      :pick-label="t('library.pickCover')"
      :current-id="cover?.imageId ?? null"
      :aspect="16 / 9"
      @pick="onPick"
    />
  </LModal>

  <LConfirm
    :open="open && only === 'delete'"
    :title="t('library.deleteSeries')"
    :body="error ?? deleteQuestion"
    :confirm-label="t('common.delete')"
    danger
    :loading="deleting"
    @confirm="remove"
    @cancel="open = false"
  />
</template>

<style scoped>
.sed__cover {
  display: flex;
  align-items: center;
  gap: 16px;
}
.sed__preview {
  flex-shrink: 0;
  width: 208px;
  aspect-ratio: 16 / 9;
  padding: 0;
  overflow: hidden;
  border-radius: var(--radius-m);
}
.sed__coveracts {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}
@media (max-width: 480px) {
  .sed__cover {
    flex-wrap: wrap;
  }
  .sed__preview {
    width: 150px;
  }
}
</style>
