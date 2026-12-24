<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { parseHex, resolveColor } from '~/utils/color'
import { TAG_COLOR_PRESETS } from '~/utils/tags'

// The colour of a tag: the category's own (null), a preset or any other.
const props = defineProps<{
  /** undefined: nothing chosen yet. */
  modelValue: string | null | undefined
  /** Colour of the category: "#rrggbb" or "var(--token)". */
  defaultColor: string
}>()
const emit = defineEmits<{ 'update:modelValue': [string | null] }>()

const { t } = useI18n()

const isCustom = computed(() => !!props.modelValue && !TAG_COLOR_PRESETS.includes(props.modelValue))
// With no colour of its own the picker starts from the one that is visible.
const pickerValue = computed(() => props.modelValue ?? resolveColor(props.defaultColor) ?? '')

const hexText = ref('')
watch(
  () => props.modelValue,
  (color) => {
    if (parseHex(hexText.value) !== color) hexText.value = color ?? ''
  },
  { immediate: true },
)
function onHexInput(value: string): void {
  hexText.value = value
  const hex = parseHex(value)
  if (hex) emit('update:modelValue', hex)
  else if (!value.trim()) emit('update:modelValue', null)
}
</script>

<template>
  <div class="cfield">
    <div class="cfield__head">
      <span class="cfield__label mono">{{ t('tagEdit.colorLabel') }}</span>
      <button
        type="button"
        class="cfield__default mono"
        :class="{ 'cfield__default--on': modelValue }"
        @click="emit('update:modelValue', null)"
      >
        {{ t('tagEdit.useCategoryDefault') }}
      </button>
    </div>

    <div class="cfield__swatches">
      <LColorSwatch
        :color="defaultColor"
        :active="modelValue === null"
        :label="t('tagEdit.categoryDefault')"
        @select="emit('update:modelValue', null)"
      />
      <LColorSwatch
        v-for="preset in TAG_COLOR_PRESETS"
        :key="preset"
        :color="preset"
        :active="modelValue === preset"
        :label="preset"
        @select="emit('update:modelValue', preset)"
      />
      <LColorPicker
        :model-value="pickerValue"
        :label="t('tagEdit.customColor')"
        @update:model-value="emit('update:modelValue', $event)"
      >
        <template #trigger="{ open, toggle }">
          <button
            type="button"
            class="cfield__custom"
            :class="{ 'cfield__custom--active': isCustom, 'cfield__custom--open': open }"
            :title="t('tagEdit.customColor')"
            :aria-label="t('tagEdit.customColor')"
            :aria-expanded="open"
            @click="toggle"
          >
            <span
              class="cfield__custom-fill"
              :style="isCustom ? { background: modelValue! } : undefined"
            >
              <LIcon v-if="!isCustom" name="plus" :size="14" :stroke="2.5" />
            </span>
          </button>
        </template>
      </LColorPicker>
    </div>

    <input
      class="cfield__hex mono"
      :value="hexText"
      :placeholder="t('tagEdit.hexPlaceholder')"
      :aria-label="t('tagEdit.customColor')"
      spellcheck="false"
      autocapitalize="off"
      @input="onHexInput(($event.target as HTMLInputElement).value)"
      @blur="hexText = modelValue ?? ''"
    />
  </div>
</template>

<style scoped>
.cfield__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}
.cfield__label {
  font-size: 10px;
  color: var(--color-muted);
  letter-spacing: 0.8px;
  text-transform: uppercase;
}
.cfield__default {
  font-size: 10px;
  letter-spacing: 0.6px;
  color: var(--color-muted);
  text-transform: uppercase;
}
.cfield__default--on {
  color: var(--color-accent-text);
}
.cfield__swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
/* All in one row on a phone. */
@media (max-width: 480px) {
  .cfield__swatches {
    gap: 4px;
    justify-content: space-between;
  }
}
.cfield__custom {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-s);
  border: 1.5px dashed var(--color-border-hi);
  padding: 3px;
  display: inline-flex;
  color: var(--color-muted);
  transition:
    border-color var(--dur-fast),
    color var(--dur-fast);
}
.cfield__custom:hover,
.cfield__custom--open {
  border-color: var(--color-muted);
  color: var(--color-text);
}
.cfield__custom--active {
  border-style: solid;
}
.cfield__custom-fill {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  border-radius: 4px;
}
.cfield__hex {
  margin-top: 8px;
  width: 100%;
  height: 30px;
  padding: 0 10px;
  background: var(--color-surface2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-s);
  color: var(--color-text);
  font-size: 12px;
}
.cfield__hex:focus {
  outline: none;
  border-color: var(--color-border-hi);
}
@media (max-width: 370px) {
  .cfield__swatches {
    justify-content: flex-start;
  }
}
</style>
