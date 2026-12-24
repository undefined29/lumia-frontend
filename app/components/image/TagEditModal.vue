<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { TagCategory } from '~/types/tag'
import type { TagView } from '~/types/view'
import { categoryColorVar } from '~/utils/tags'

const props = withDefaults(
  defineProps<{
    tag: TagView | null
    open: boolean
    /** How often it is used, and with that its id, are not known yet. */
    loading?: boolean
    /** Opened from an image: offer to take the tag off it, not to delete the tag. */
    fromImage?: boolean
    /** Whether the tag itself can be deleted, from everywhere. */
    deletable?: boolean
  }>(),
  { loading: false, fromImage: false, deletable: false },
)
const emit = defineEmits<{
  save: [{ name: string; category: TagCategory; color: string | null }]
  remove: []
  close: []
}>()

const { t } = useI18n()
const { toTag } = useGalleryLink()

const name = ref('')
const category = ref<TagCategory>('general')
const color = ref<string | null>(null)
const confirming = ref(false)

watch(
  () => [props.open, props.tag?.name] as const,
  ([isOpen]) => {
    if (!isOpen || !props.tag) return
    name.value = props.tag.name
    category.value = props.tag.category
    color.value = props.tag.color ?? null
    confirming.value = false
  },
  { immediate: true },
)

const effectiveColor = computed(() => color.value || categoryColorVar(category.value))

function onRemove(): void {
  // Taking it off one image is undone in a moment; deleting it from all of them is not.
  if (props.fromImage) emit('remove')
  else confirming.value = true
}
function onClose(): void {
  if (confirming.value) confirming.value = false
  else emit('close')
}
function onSave(): void {
  const trimmed = name.value.trim()
  if (!trimmed || props.loading) return
  emit('save', { name: trimmed, category: category.value, color: color.value })
}
</script>

<template>
  <LModal
    :open="open"
    :max-width="460"
    labelled-by="tageditor-title"
    @close="onClose"
    @submit="onSave"
  >
    <header class="tem__head">
      <span
        class="tem__dot"
        :style="{ background: effectiveColor, boxShadow: `0 0 8px ${effectiveColor}` }"
      />
      <span id="tageditor-title" class="tem__eyebrow mono" :style="{ color: effectiveColor }">
        {{ t('tagEdit.title') }}
      </span>
      <button
        type="button"
        class="tem__close"
        :aria-label="t('common.close')"
        @click="emit('close')"
      >
        <LIcon name="x" :size="16" :stroke="2" />
      </button>
    </header>

    <div class="tem__body">
      <LField :label="t('tagEdit.nameLabel')">
        <input v-model="name" class="tem__input mono" :aria-label="t('tagEdit.nameLabel')" />
      </LField>

      <TagCategoryField
        :model-value="category"
        @update:model-value="category = $event ?? category"
      />

      <LColorField
        :model-value="color"
        :default-color="categoryColorVar(category)"
        @update:model-value="color = $event ?? null"
      />

      <div class="tem__preview">
        <span class="tem__label mono">{{ t('tagEdit.preview') }}</span>
        <LTagChip :category="category" :color="color ?? undefined" size="md">
          {{ name || '—' }}
        </LTagChip>
      </div>

      <LSkeleton v-if="loading" height="54px" radius="var(--radius-s)" />
      <TagUsage v-else-if="tag" :count="tag.count ?? 0" :to="toTag(tag.name)" />
    </div>

    <footer v-if="confirming" class="tem__footer tem__footer--question">
      <p class="tem__question">
        {{ t('tagEdit.deleteQuestion', { name: tag?.name ?? '' }) }}
        {{ tag?.category === 'character' ? t('tagEdit.deleteCharacter') : '' }}
        {{ t('tagEdit.deleteNote') }}
      </p>
      <LButton variant="ghost" @click="confirming = false">{{ t('common.cancel') }}</LButton>
      <LButton variant="danger" icon="trash" @click="emit('remove')">
        {{ t('common.delete') }}
      </LButton>
    </footer>
    <footer v-else class="tem__footer">
      <LButton
        v-if="fromImage || deletable"
        variant="danger"
        size="sm"
        :icon="fromImage ? 'x' : 'trash'"
        @click="onRemove"
      >
        {{ fromImage ? t('tagEdit.takeOff') : t('tagEdit.deleteTag') }}
      </LButton>
      <span class="tem__spacer" />
      <LButton variant="ghost" @click="emit('close')">{{ t('common.cancel') }}</LButton>
      <LButton variant="primary" icon="check" :disabled="loading" @click="onSave">
        {{ t('common.save') }}
      </LButton>
    </footer>
  </LModal>
</template>

<style scoped>
.tem__head {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: 16px 22px;
  border-bottom: 1px solid var(--color-border);
}
.tem__dot {
  width: 8px;
  height: 8px;
  border-radius: 4px;
  flex-shrink: 0;
}
.tem__eyebrow {
  font-size: 10.5px;
  letter-spacing: 1.2px;
  text-transform: uppercase;
}
.tem__close {
  margin-left: auto;
  color: var(--color-muted);
  padding: 6px;
  border-radius: var(--radius-s);
}
.tem__close:hover {
  color: var(--color-text);
}
.tem__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: 22px;
  overflow-y: auto;
}
.tem__input {
  width: 100%;
  height: 38px;
  padding: 0 12px;
  background: var(--color-surface2);
  border: 1px solid var(--color-border-hi);
  border-radius: var(--radius-m);
  color: var(--color-text);
  font-size: 14px;
}
.tem__input:focus {
  outline: none;
  border-color: var(--color-accent-text);
}
.tem__label {
  font-size: 10px;
  color: var(--color-muted);
  letter-spacing: 0.8px;
  text-transform: uppercase;
}
.tem__preview {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  padding: 10px 12px;
  border-radius: var(--radius-s);
  border: 1px dashed var(--color-border);
}
.tem__footer {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 22px;
  border-top: 1px solid var(--color-border);
}
.tem__spacer {
  flex: 1;
}
.tem__question {
  flex: 1;
  font-size: 13px;
  line-height: 1.4;
  color: var(--color-text2);
}
@media (max-width: 768px) {
  /* Three buttons do not fit in a row: saving gets one of its own. */
  .tem__footer {
    flex-wrap: wrap-reverse;
  }
  .tem__spacer {
    display: none;
  }
  .tem__footer > * {
    flex: 1 0 40%;
  }
  .tem__footer--question {
    flex-wrap: wrap;
  }
  .tem__question {
    flex-basis: 100%;
  }
}
</style>
