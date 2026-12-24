<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import type { EpisodeView } from '~/types/view'

const props = withDefaults(
  defineProps<{
    open: boolean
    /** null to add new ones. */
    episode: EpisodeView | null
    /** All episodes of the season. */
    siblings: EpisodeView[]
    saving?: boolean
    deleting?: boolean
    error?: string | null
  }>(),
  { saving: false, deleting: false, error: null },
)
const emit = defineEmits<{
  submit: [payload: { number: number; title: string | null }]
  /** New episodes with these numbers; a title only when it is one. */
  create: [numbers: number[], title: string | null]
  delete: []
  close: []
}>()

const { t } = useI18n()

const MAX_NEW = 100
const number = ref<number | ''>(1)
const count = ref<number | ''>(1)
const title = ref('')

watch(
  () => props.open,
  (open) => {
    if (!open) return
    number.value = props.episode?.number ?? Math.max(0, ...props.siblings.map((e) => e.number)) + 1
    title.value = props.episode?.ownTitle ?? ''
    count.value = 1
  },
)

const taken = computed(
  () => new Set(props.siblings.filter((e) => e.id !== props.episode?.id).map((e) => e.number)),
)
const wanted = computed(() =>
  Array.from({ length: Number(count.value) || 0 }, (_, i) => Number(number.value) + i),
)
// What is there already is left alone.
const missing = computed(() => wanted.value.filter((n) => !taken.value.has(n)))
const canSubmit = computed(
  () =>
    Number.isInteger(number.value) &&
    Number(number.value) >= 1 &&
    (props.episode
      ? true
      : Number(count.value) >= 1 && Number(count.value) <= MAX_NEW && missing.value.length > 0),
)
const hint = computed(() => {
  if (props.episode) {
    return taken.value.has(Number(number.value)) ? t('library.numberSwap') : undefined
  }
  const skipped = wanted.value.length - missing.value.length
  return skipped ? t('library.episodesSkipped', { n: skipped }) : undefined
})

function submit(): void {
  const name = title.value.trim() || null
  if (props.episode) emit('submit', { number: Number(number.value), title: name })
  else emit('create', missing.value, count.value === 1 ? name : null)
}

const deleteQuestion = computed(() => {
  const n = props.episode?.imagesCount ?? 0
  return [t('library.deleteEpisodeQuestion'), n ? t('library.imagesStay', { n }, n) : '']
    .filter(Boolean)
    .join(' ')
})
</script>

<template>
  <LFormModal
    :open="open"
    :title="episode ? t('library.editEpisode') : t('library.newEpisodes')"
    :submit-label="episode ? t('common.save') : t('common.add')"
    :submit-icon="episode ? 'check' : 'plus'"
    :can-submit="canSubmit"
    :saving="saving"
    :error="error"
    :delete-label="episode ? t('library.deleteEpisode') : undefined"
    :delete-question="deleteQuestion"
    :deleting="deleting"
    @submit="submit"
    @delete="emit('delete')"
    @close="emit('close')"
  >
    <div class="frow">
      <LField :label="episode ? t('library.seasonNumber') : t('library.fromNumber')">
        <input
          v-model.number="number"
          type="number"
          min="1"
          name="number"
          class="finput"
          :aria-label="episode ? t('library.seasonNumber') : t('library.fromNumber')"
        />
      </LField>
      <LField v-if="!episode" :label="t('library.howMany')">
        <input
          v-model.number="count"
          type="number"
          min="1"
          :max="MAX_NEW"
          name="count"
          class="finput"
          :aria-label="t('library.howMany')"
        />
      </LField>
    </div>
    <p v-if="hint" class="eem__hint">{{ hint }}</p>
    <LField v-if="episode || count === 1" :label="t('library.episodeTitleLabel')">
      <input
        v-model="title"
        class="finput"
        name="title"
        maxlength="255"
        :placeholder="t('library.episodeTitlePlaceholder')"
        :aria-label="t('library.episodeTitleLabel')"
      />
    </LField>
  </LFormModal>
</template>

<style scoped>
.eem__hint {
  font-size: 12px;
  line-height: 1.45;
  color: var(--color-muted);
}
</style>
