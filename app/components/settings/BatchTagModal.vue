<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { TagCategory, UpdateTagDto } from '~/types/tag'
import { categoryColorVar } from '~/utils/tags'

// Colour, and category, for many tags at once. What is not chosen stays as it is.

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    subtitle: string
    /** The categories the selected tags have now. */
    categories: TagCategory[]
    /** Offer to change the category too. */
    withCategory?: boolean
    saving?: boolean
  }>(),
  { withCategory: false, saving: false },
)
const emit = defineEmits<{ save: [UpdateTagDto]; close: [] }>()

const { t } = useI18n()

const category = ref<TagCategory | null>(null)
const color = ref<string | null>()
watch(
  () => props.open,
  () => {
    category.value = null
    color.value = undefined
  },
)

// "The category's colour" has no single colour when there are several categories.
const defaultColor = computed(() => {
  const only = category.value ?? (props.categories.length === 1 ? props.categories[0] : undefined)
  return only ? categoryColorVar(only) : 'var(--color-muted)'
})

const patch = computed(() => {
  const dto: UpdateTagDto = {}
  if (category.value) dto.category = category.value
  if (color.value !== undefined) dto.colorOverride = color.value
  return dto
})
const canSave = computed(() => Object.keys(patch.value).length > 0 && !props.saving)

function onSave(): void {
  if (canSave.value) emit('save', patch.value)
}
</script>

<template>
  <LModal
    :open="open"
    :max-width="420"
    labelled-by="batch-tag-title"
    @close="emit('close')"
    @submit="onSave"
  >
    <header class="btm__header">
      <div>
        <h2 id="batch-tag-title" class="btm__title">{{ title }}</h2>
        <p class="btm__sub mono">{{ subtitle }}</p>
      </div>
      <button
        type="button"
        class="btm__icon"
        :aria-label="t('common.close')"
        @click="emit('close')"
      >
        <LIcon name="x" :size="18" :stroke="2" />
      </button>
    </header>

    <div class="btm__body">
      <TagCategoryField v-if="withCategory" v-model="category" optional />
      <LColorField v-model="color" :default-color="defaultColor" />
    </div>

    <footer class="btm__footer">
      <LButton variant="ghost" @click="emit('close')">{{ t('common.cancel') }}</LButton>
      <LButton
        variant="primary"
        icon="check"
        :disabled="!canSave"
        :loading="saving"
        @click="onSave"
      >
        {{ t('selection.apply') }}
      </LButton>
    </footer>
  </LModal>
</template>

<style scoped>
.btm__header {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 18px 22px;
  border-bottom: 1px solid var(--color-border);
}
.btm__title {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.2px;
}
.btm__sub {
  font-size: 11px;
  color: var(--color-muted);
  letter-spacing: 0.6px;
  margin-top: 3px;
}
.btm__icon {
  margin-left: auto;
  display: inline-flex;
  padding: 8px;
  border-radius: var(--radius-s);
  color: var(--color-muted);
}
.btm__icon:hover {
  background: var(--color-surface2);
  color: var(--color-text);
}
.btm__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  padding: 20px 22px;
}
.btm__footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 22px;
  border-top: 1px solid var(--color-border);
}
</style>
