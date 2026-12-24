<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue: number
    min: number
    max: number
    step?: number
    label: string
    /** What to show for the value, when not the number itself. */
    display?: string
  }>(),
  { step: 1, display: undefined },
)
const emit = defineEmits<{ 'update:modelValue': [number] }>()

const filled = computed(() => {
  const span = props.max - props.min
  return span > 0 ? `${((props.modelValue - props.min) / span) * 100}%` : '100%'
})
</script>

<template>
  <label class="range">
    <span class="range__head">
      <span class="range__label">{{ label }}</span>
      <span class="range__value mono">{{ display ?? modelValue }}</span>
    </span>
    <input
      type="range"
      class="range__input"
      :min="min"
      :max="max"
      :step="step"
      :value="modelValue"
      :disabled="min >= max"
      :style="{ '--filled': filled }"
      @input="emit('update:modelValue', Number(($event.target as HTMLInputElement).value))"
    />
  </label>
</template>

<style scoped>
.range {
  display: block;
}
.range__head {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
  margin-bottom: 6px;
  font-size: 12.5px;
}
.range__label {
  color: var(--color-text2);
}
.range__value {
  color: var(--color-muted);
}
.range__input {
  display: block;
  width: 100%;
  height: 18px;
  margin: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}
.range__input:disabled {
  cursor: default;
  opacity: 0.5;
}
.range__input::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 2px;
  background: linear-gradient(
    to right,
    var(--color-accent) var(--filled),
    var(--color-surface3) var(--filled)
  );
}
.range__input::-moz-range-track {
  height: 4px;
  border-radius: 2px;
  background: linear-gradient(
    to right,
    var(--color-accent) var(--filled),
    var(--color-surface3) var(--filled)
  );
}
.range__input::-webkit-slider-thumb {
  appearance: none;
  width: 16px;
  height: 16px;
  margin-top: -6px;
  border-radius: 50%;
  background: var(--color-text);
  border: 3px solid var(--color-surface);
  box-shadow: 0 0 0 1px var(--color-border-hi);
}
.range__input::-moz-range-thumb {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--color-text);
  border: 3px solid var(--color-surface);
  box-shadow: 0 0 0 1px var(--color-border-hi);
}
@media (hover: none) and (pointer: coarse) {
  .range__input {
    height: 28px;
  }
  .range__input::-webkit-slider-thumb {
    width: 22px;
    height: 22px;
    margin-top: -9px;
  }
}
</style>
