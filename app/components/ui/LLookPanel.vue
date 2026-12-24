<script setup lang="ts">
// The panel under a "how it looks" button: a title with the way back to the start, and controls.
defineProps<{ title: string; changed: boolean }>()
const emit = defineEmits<{ reset: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="look">
    <div class="look__head">
      <span class="look__title">{{ title }}</span>
      <button type="button" class="look__reset" :disabled="!changed" @click="emit('reset')">
        <LIcon name="refresh" :size="13" />
        {{ t('common.reset') }}
      </button>
    </div>
    <slot />
  </div>
</template>

<style scoped>
.look {
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: min(312px, calc(100vw - 40px));
  padding: 10px 12px 14px;
}
.look__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 30px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--color-border);
}
.look__title {
  font-size: 14px;
  font-weight: 600;
}
.look__reset {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  margin-right: -8px;
  border-radius: var(--radius-s);
  font-size: 12.5px;
  color: var(--color-text2);
}
.look__reset:hover:not(:disabled) {
  background: var(--color-surface2);
  color: var(--color-text);
}
.look__reset:disabled {
  visibility: hidden;
}
</style>
