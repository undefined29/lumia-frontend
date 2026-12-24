<script setup lang="ts">
import { computed } from 'vue'
import type { ImageSortDirection, ImageSortType } from '~/types/image'
import { IMAGE_SORTS } from '~/utils/imageSorts'

const props = defineProps<{
  type: ImageSortType
  direction: ImageSortDirection
  /** What the server can sort by. */
  available: readonly ImageSortType[]
}>()
const emit = defineEmits<{ change: [type: ImageSortType, direction: ImageSortDirection] }>()

const { t } = useI18n()
const { isMobile } = useBreakpoint()

const current = computed(() => IMAGE_SORTS[props.type])
const directions = computed<ImageSortDirection[]>(() =>
  current.value.first === 'asc' ? ['asc', 'desc'] : ['desc', 'asc'],
)
</script>

<template>
  <LDropdown align="right">
    <template #trigger="{ open, toggle }">
      <button
        type="button"
        class="sortm"
        :class="{ 'sortm--open': open }"
        :aria-label="t('gallery.sortLabel')"
        @click="toggle"
      >
        <LIcon :name="current.icon" :size="15" class="sortm__icon" />
        <span v-if="!isMobile" class="sortm__label">{{
          t(`gallery.sort.${type}.${type === 'random' ? 'label' : direction}`)
        }}</span>
        <LIcon name="chev" :size="13" class="sortm__chev" />
      </button>
    </template>

    <template #menu="{ close }">
      <button
        v-for="option in available"
        :key="option"
        type="button"
        class="sortm__item"
        :class="{ 'sortm__item--on': option === type }"
        role="option"
        :aria-selected="option === type"
        @click="option === type || emit('change', option, IMAGE_SORTS[option].first)"
      >
        <LIcon :name="IMAGE_SORTS[option].icon" :size="15" />
        {{ t(`gallery.sort.${option}.label`) }}
      </button>

      <LMenuDivider />

      <button
        v-if="type === 'random'"
        type="button"
        class="sortm__item"
        @click="(close(), emit('change', 'random', direction))"
      >
        <LIcon name="refresh" :size="15" />
        {{ t('gallery.sort.random.again') }}
      </button>
      <template v-else>
        <button
          v-for="option in directions"
          :key="option"
          type="button"
          class="sortm__item"
          :class="{ 'sortm__item--on': option === direction }"
          role="option"
          :aria-selected="option === direction"
          @click="(close(), emit('change', type, option))"
        >
          <LIcon :name="option === 'asc' ? 'arrowUp' : 'arrowDown'" :size="15" />
          {{ t(`gallery.sort.${type}.${option}`) }}
        </button>
      </template>
    </template>
  </LDropdown>
</template>

<style scoped>
.sortm {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 34px;
  padding: 0 12px;
  border-radius: var(--radius-m);
  border: 1px solid var(--color-border);
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--color-text2);
  transition:
    background var(--dur-fast),
    border-color var(--dur-fast);
}
.sortm:hover,
.sortm--open {
  background: var(--color-surface2);
  border-color: var(--color-border-hi);
}
.sortm__icon,
.sortm__chev {
  color: var(--color-muted);
}
.sortm__item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 10px;
  border-radius: var(--radius-s);
  font-size: 13px;
  text-align: left;
  white-space: nowrap;
  color: var(--color-text2);
}
.sortm__item:hover {
  background: var(--color-surface2);
}
.sortm__item > svg {
  color: var(--color-muted);
}
.sortm__item--on,
.sortm__item--on > svg {
  color: var(--color-accent-text);
}

/* Header is narrower than the window while the filters are beside it. */
@container (max-width: 760px) {
  .sortm__label {
    display: none;
  }
}
@media (max-width: 480px) {
  .sortm {
    width: 32px;
    height: 32px;
    padding: 0;
    justify-content: center;
  }
  .sortm__chev {
    display: none;
  }
}
</style>
