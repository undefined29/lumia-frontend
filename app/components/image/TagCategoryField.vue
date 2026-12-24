<script setup lang="ts">
import type { TagCategory } from '~/types/tag'
import { TAG_CATEGORIES } from '~/types/tag'
import { categoryColorVar } from '~/utils/tags'

const props = defineProps<{
  modelValue: TagCategory | null
  /** A second click takes the choice back. */
  optional?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [TagCategory | null] }>()

const { t } = useI18n()

function choose(category: TagCategory): void {
  emit('update:modelValue', props.optional && category === props.modelValue ? null : category)
}
</script>

<template>
  <div>
    <span class="tcf__label mono">{{ t('tagEdit.categoryLabel') }}</span>
    <div class="tcf__cats">
      <button
        v-for="category in TAG_CATEGORIES"
        :key="category"
        type="button"
        class="tcf__cat mono"
        :class="{ 'tcf__cat--active': category === modelValue }"
        :style="{ '--cat-color': categoryColorVar(category) }"
        :aria-pressed="category === modelValue"
        @click="choose(category)"
      >
        {{ t(`tagEdit.category.${category}`) }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.tcf__label {
  display: block;
  font-size: 10px;
  color: var(--color-muted);
  letter-spacing: 0.8px;
  text-transform: uppercase;
  margin-bottom: 6px;
}
.tcf__cats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}
.tcf__cat {
  padding: 4px 9px;
  font-size: 11px;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border);
  color: var(--color-muted);
}
.tcf__cat:hover {
  color: var(--color-text2);
}
.tcf__cat--active,
.tcf__cat--active:hover {
  color: var(--cat-color);
  background: color-mix(in srgb, var(--cat-color) 13%, transparent);
  border-color: color-mix(in srgb, var(--cat-color) 33%, transparent);
}
</style>
