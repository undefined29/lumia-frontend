<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted, nextTick } from 'vue'

// Frame of the tables in the settings. Inside <SettingsShell fill> it takes the height that is
// left in the window and scrolls inside; otherwise it is as long as its rows and the page
// scrolls. The column titles stay in view either way.
//
// Rows are elements with the class "stable__row" and as many children as there are columns.

const props = withDefaults(
  defineProps<{
    /** grid-template-columns of the titles and the rows. */
    columns: string
    /** The same for phones; hide the cells that do not fit with "stable__wide". */
    columnsNarrow: string
    hasMore?: boolean
    loadingMore?: boolean
    /** Number of rows: more are loaded until they reach past the bottom of the screen. */
    count: number
  }>(),
  { hasMore: false, loadingMore: false },
)
const emit = defineEmits<{ loadMore: [] }>()

// Reaches up from the end of the rows, so that the next ones load before the end is in view.
const sentinel = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null

function observe(): void {
  observer?.disconnect()
  if (!props.hasMore || !sentinel.value) return
  observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting) && !props.loadingMore) emit('loadMore')
  })
  observer.observe(sentinel.value)
}
onMounted(observe)
onUnmounted(() => observer?.disconnect())
// Observing anew reports the current state: after a short page there may be room for another.
watch(
  () => [props.count, props.hasMore, props.loadingMore],
  () => void nextTick(observe),
)
</script>

<template>
  <div class="stable" role="table" :style="{ '--cols': columns, '--cols-narrow': columnsNarrow }">
    <div class="stable__head mono" role="row">
      <slot name="head" />
    </div>
    <slot />
    <div v-if="count === 0" class="stable__empty"><slot name="empty" /></div>
    <div v-if="loadingMore" class="stable__more" role="status"><LSpinner :size="18" /></div>
    <span v-if="hasMore" ref="sentinel" class="stable__sentinel" aria-hidden="true" />
  </div>
</template>

<!-- Not scoped: the rows are written in the components that use the table. -->
<style>
.stable {
  position: relative;
  border-radius: var(--radius-m);
  border: 1px solid var(--color-border);
  background: var(--color-bg2);
}
.stable__head,
.stable__row {
  display: grid;
  grid-template-columns: var(--cols);
  align-items: center;
  column-gap: var(--space-3);
  padding: 0 16px;
  border-bottom: 1px solid var(--color-border);
}
.stable__head {
  position: sticky;
  top: var(--topnav-h);
  z-index: 1;
  min-height: 36px;
  border-radius: var(--radius-m) var(--radius-m) 0 0;
  font-size: 10px;
  color: var(--color-muted);
  letter-spacing: 1px;
  background: var(--color-bg);
}
.stable__row {
  min-height: 48px;
  font-size: 13px;
  /* Rows outside the screen are not laid out, so long lists stay fast. */
  content-visibility: auto;
  contain-intrinsic-size: auto 48px;
}
.stable__row:last-child {
  border-bottom: 0;
  border-radius: 0 0 var(--radius-m) var(--radius-m);
}
.stable__empty {
  padding: 40px 16px;
  text-align: center;
  color: var(--color-muted);
  font-size: 13px;
}
.stable__more {
  display: flex;
  justify-content: center;
  padding: 14px;
  color: var(--color-muted);
}
/* In the flow after the last row, reaching up over the rows without taking any room. */
.stable__sentinel {
  display: block;
  width: 1px;
  height: 900px;
  margin-top: -900px;
  pointer-events: none;
}

@media (max-width: 768px) {
  .stable__head,
  .stable__row {
    grid-template-columns: var(--cols-narrow);
    padding: 0 12px;
  }
  .stable__wide {
    display: none !important;
  }
}
</style>
