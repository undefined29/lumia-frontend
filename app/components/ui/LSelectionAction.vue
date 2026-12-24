<script setup lang="ts">
withDefaults(
  defineProps<{
    icon: string
    label: string
    danger?: boolean
    quiet?: boolean
    /** Goes down to its icon first when the bar gets narrow. */
    secondary?: boolean
    loading?: boolean
  }>(),
  { danger: false, quiet: false, secondary: false, loading: false },
)
</script>

<template>
  <button
    type="button"
    class="selbar__btn"
    :class="{
      'selbar__btn--danger': danger,
      'selbar__btn--quiet': quiet,
      'selbar__btn--secondary': secondary,
    }"
    :aria-label="label"
    :title="label"
    :disabled="loading"
  >
    <LSpinner v-if="loading" :size="14" />
    <LIcon v-else :name="icon" :size="14" />
    <span class="selbar__label">{{ label }}</span>
  </button>
</template>

<style scoped>
.selbar__btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--color-text);
  background: var(--color-surface2);
  border: 1px solid var(--color-border);
  transition:
    background var(--dur-fast),
    color var(--dur-fast);
}
.selbar__btn:hover:not(:disabled) {
  background: var(--color-surface3);
}
.selbar__btn:disabled {
  cursor: default;
  color: var(--color-text2);
}
.selbar__btn--danger {
  color: var(--color-err);
  background: color-mix(in srgb, var(--color-err) 12%, transparent);
  border-color: color-mix(in srgb, var(--color-err) 30%, transparent);
}
.selbar__btn--danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--color-err) 20%, transparent);
}
.selbar__btn--quiet {
  background: transparent;
  color: var(--color-muted);
  border-color: transparent;
}
.selbar__btn--quiet:hover:not(:disabled) {
  color: var(--color-text);
  background: var(--color-surface2);
}

@container selbar (max-width: 1240px) {
  .selbar__btn--secondary .selbar__label {
    display: none;
  }
}
@container selbar (max-width: 1000px) {
  .selbar__label {
    display: none;
  }
}
@container selbar (max-width: 340px) {
  .selbar__btn {
    padding: 0 9px;
  }
}
</style>
