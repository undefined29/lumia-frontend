<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import { formatCount } from '~/utils/format'

// In the dialogs of a tag and a character: on how many images it is, and the way to them.
defineProps<{ count: number; to: RouteLocationRaw }>()

const { t, locale } = useI18n()
</script>

<template>
  <div class="usage">
    <span class="usage__badge mono">{{ formatCount(count, locale) }}</span>
    <div class="usage__text">
      <span class="usage__title">{{ t('tagEdit.usedIn', { count }) }}</span>
      <span class="usage__sub mono">{{ t('tagEdit.usedInSub') }}</span>
    </div>
    <NuxtLink :to="to" class="usage__link">
      {{ t('tagEdit.toImages') }}
      <LIcon name="arrowR" :size="13" />
    </NuxtLink>
  </div>
</template>

<style scoped>
.usage {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: var(--radius-s);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
}
.usage__badge {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 26px;
  height: 26px;
  padding: 0 8px;
  border-radius: 13px;
  background: color-mix(in srgb, var(--cat-character) 13%, transparent);
  color: var(--cat-character);
  font-weight: 700;
  font-size: 11px;
  white-space: nowrap;
  flex-shrink: 0;
}
.usage__text {
  display: flex;
  flex-direction: column;
  flex: 1;
}
.usage__title {
  font-size: 12.5px;
  white-space: nowrap;
}
.usage__sub {
  font-size: 10.5px;
  color: var(--color-muted);
  letter-spacing: 0.4px;
}
.usage__link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  height: 36px;
  border-radius: var(--radius-s);
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--color-text);
  background: var(--color-surface2);
  border: 1px solid var(--color-border-hi);
  transition: background var(--dur-fast);
}
.usage__link:hover {
  background: var(--color-surface3);
}
</style>
