<script setup lang="ts" generic="T extends string">
// A few exclusive options side by side, equally wide; with a shape, it is drawn above the text.
defineProps<{
  modelValue: T
  options: ReadonlyArray<{ value: T; label: string; aspect?: number }>
  label: string
}>()
const emit = defineEmits<{ 'update:modelValue': [T] }>()
</script>

<template>
  <div>
    <div class="choice__label">{{ label }}</div>
    <div class="choice" role="group" :aria-label="label">
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        class="choice__btn"
        :class="{ 'choice__btn--on': option.value === modelValue }"
        :aria-pressed="option.value === modelValue"
        @click="emit('update:modelValue', option.value)"
      >
        <span v-if="option.aspect" class="choice__pic">
          <span
            class="choice__shape"
            :style="{
              aspectRatio: String(option.aspect),
              [option.aspect > 1 ? 'width' : 'height']: '22px',
            }"
          />
        </span>
        {{ option.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.choice__label {
  margin-bottom: 8px;
  font-size: 13px;
  color: var(--color-text2);
}
.choice {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 3px;
  padding: 3px;
  border-radius: var(--radius-m);
  background: var(--color-surface2);
}
.choice__btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 7px 4px;
  border-radius: calc(var(--radius-m) - 3px);
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--color-muted);
  transition:
    background var(--dur-fast),
    color var(--dur-fast);
}
.choice__btn:hover {
  color: var(--color-text);
}
.choice__btn--on,
.choice__btn--on:hover {
  color: var(--color-accent-contrast);
  background: var(--color-accent);
}
.choice__pic {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 24px;
}
.choice__shape {
  display: block;
  border: 1.5px solid currentColor;
  border-radius: 3px;
}
</style>
