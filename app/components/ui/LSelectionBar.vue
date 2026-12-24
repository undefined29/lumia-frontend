<script setup lang="ts">
// Bar at the bottom of a page with what can be done to the selected items. The slot takes
// <LSelectionAction>s, "Select all" and "Clear" are always there.
withDefaults(
  defineProps<{
    count: number
    total: number
    /** At the bottom of the window instead of the parent. */
    fixed?: boolean
  }>(),
  { fixed: false },
)
const emit = defineEmits<{ selectAll: []; clear: [] }>()

const { t } = useI18n()
</script>

<template>
  <Transition name="select-bar">
    <div v-if="count > 0" class="selbar" :class="{ 'selbar--fixed': fixed }">
      <div class="selbar__panel" role="toolbar" :aria-label="t('selection.label')">
        <div class="selbar__count">
          <span class="selbar__num mono">{{ count }}</span>
          <span class="selbar__count-text">{{ t('selection.selected') }}</span>
        </div>

        <span class="selbar__divider" />
        <LSelectionAction
          icon="grid"
          :label="t('selection.selectAll', { n: total }, total)"
          @click="emit('selectAll')"
        />
        <slot />
        <span class="selbar__divider" />
        <LSelectionAction icon="x" quiet :label="t('selection.clear')" @click="emit('clear')" />
      </div>
    </div>
  </Transition>
</template>

<style scoped>
/* As wide as the page, so that the actions can tell how much room there is; only the panel
   takes clicks. */
.selbar {
  position: absolute;
  bottom: 22px;
  left: 0;
  right: 0;
  z-index: var(--z-sticky);
  display: flex;
  justify-content: center;
  padding: 0 16px;
  pointer-events: none;
  container: selbar / inline-size;
}
.selbar--fixed {
  position: fixed;
}
.selbar__panel {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 26px;
  background: var(--glass-bg);
  backdrop-filter: blur(16px);
  border: 1px solid var(--color-border-hi);
  box-shadow: var(--shadow-modal);
  pointer-events: auto;
}
.selbar__count {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 0 8px 0 6px;
}
.selbar__num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 7px;
  border-radius: var(--radius-pill);
  background: var(--color-accent);
  color: var(--color-accent-contrast);
  font-size: 12px;
  font-weight: 700;
}
.selbar__count-text {
  font-size: 12.5px;
  color: var(--color-text2);
}
.selbar__divider {
  width: 1px;
  height: 20px;
  background: var(--color-border);
}

.select-bar-enter-active,
.select-bar-leave-active {
  transition:
    opacity var(--dur-base) var(--ease-out),
    transform var(--dur-base) var(--ease-out);
}
.select-bar-enter-from,
.select-bar-leave-to {
  opacity: 0;
  transform: translateY(12px);
}

@container selbar (max-width: 768px) {
  .selbar__count-text {
    display: none;
  }
}
</style>
