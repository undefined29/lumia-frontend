<script setup lang="ts">
defineProps<{ modelValue: string; placeholder: string; loading?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [string] }>()

const { t } = useI18n()
</script>

<template>
  <div class="search">
    <LSpinner v-if="loading" :size="14" class="search__icon" />
    <LIcon v-else name="search" :size="14" class="search__icon" />
    <input
      type="search"
      class="search__input"
      :value="modelValue"
      :placeholder="placeholder"
      :aria-label="placeholder"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    />
    <button
      v-if="modelValue"
      type="button"
      class="search__clear"
      :aria-label="t('common.clear')"
      @click="emit('update:modelValue', '')"
    >
      <LIcon name="x" :size="12" :stroke="2" />
    </button>
  </div>
</template>

<style scoped>
.search {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  height: 36px;
  padding: 0 12px;
  background: var(--color-surface2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-m);
}
.search:focus-within {
  border-color: var(--color-border-hi);
}
.search__icon {
  color: var(--color-muted);
  flex-shrink: 0;
}
.search__input {
  flex: 1;
  min-width: 0;
  background: transparent;
  border: 0;
  color: var(--color-text);
  font-size: 13px;
}
.search__input:focus {
  outline: none;
}
/* The browser draws its own cross; ours works everywhere. */
.search__input::-webkit-search-cancel-button {
  display: none;
}
.search__clear {
  display: inline-flex;
  padding: 6px;
  margin-right: -6px;
  color: var(--color-muted);
}
.search__clear:hover {
  color: var(--color-text);
}
</style>
