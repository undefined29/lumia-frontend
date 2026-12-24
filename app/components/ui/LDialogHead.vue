<script setup lang="ts">
defineProps<{ titleId: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
</script>

<template>
  <header class="dhead">
    <h2 :id="titleId" class="dhead__title"><slot /></h2>
    <button
      type="button"
      class="dhead__close"
      :aria-label="t('common.close')"
      @click="emit('close')"
    >
      <LIcon name="x" :size="18" :stroke="2" />
    </button>
  </header>
</template>

<style scoped>
.dhead {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 22px;
  border-bottom: 1px solid var(--color-border);
}
.dhead__title {
  min-width: 0;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.2px;
}
.dhead__close {
  display: inline-flex;
  margin-left: auto;
  padding: 8px;
  border-radius: var(--radius-s);
  color: var(--color-muted);
}
.dhead__close:hover {
  background: var(--color-surface2);
  color: var(--color-text);
}
</style>
