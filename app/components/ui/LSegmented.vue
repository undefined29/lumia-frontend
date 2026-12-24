<script setup lang="ts" generic="T extends string">
// A few exclusive options as a row of icon buttons.
defineProps<{
  modelValue: T
  options: ReadonlyArray<{ value: T; icon: string; label: string }>
  label: string
}>()
const emit = defineEmits<{ 'update:modelValue': [T] }>()
</script>

<template>
  <div class="segmented" role="group" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="segmented__btn"
      :class="{ 'segmented__btn--active': option.value === modelValue }"
      :aria-pressed="option.value === modelValue"
      :aria-label="option.label"
      :title="option.label"
      @click="emit('update:modelValue', option.value)"
    >
      <LIcon :name="option.icon" :size="15" />
    </button>
  </div>
</template>

<style scoped>
.segmented {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 38px;
  padding: 4px;
  background: var(--color-surface2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-m);
}
.segmented__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 0 10px;
  border-radius: var(--radius-s);
  color: var(--color-muted);
  transition:
    background var(--dur-fast),
    color var(--dur-fast);
}
.segmented__btn:hover {
  color: var(--color-text2);
}
.segmented__btn--active,
.segmented__btn--active:hover {
  background: var(--color-surface3);
  color: var(--color-text);
}
</style>
