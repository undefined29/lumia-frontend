<script setup lang="ts" generic="T">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'

// Frame of the tables in the settings. Inside <SettingsShell fill> it takes the height that is
// left in the window and scrolls inside; otherwise it is as long as its rows and the page
// scrolls. The column titles stay in view either way.
//
// Only the rows on the screen are rendered: there are thousands of tags. The "row" slot is an
// element with the class "stable__row" and as many children as there are columns.

const props = withDefaults(
  defineProps<{
    items: T[]
    itemKey: (item: T) => string | number
    /** Height of every row in px. */
    rowHeight: number
    /** grid-template-columns of the titles and the rows. */
    columns: string
    /** The same for phones; hide the cells that do not fit with "stable__wide". */
    columnsNarrow: string
    hasMore?: boolean
    loadingMore?: boolean
  }>(),
  { hasMore: false, loadingMore: false },
)
const emit = defineEmits<{ loadMore: [] }>()

// ── Rows on the screen ───────────────────────────────────────────────────────
const OVERSCAN = 10
// The range moves in steps, not with every row.
const STEP = 5

const root = ref<HTMLElement | null>(null)
const body = ref<HTMLElement | null>(null)
const first = ref(0)
const last = ref(40)

const visible = computed(() =>
  props.items.slice(first.value, last.value).map((item, i) => ({ item, index: first.value + i })),
)

function measure(): void {
  if (!root.value || !body.value) return
  // What shows of the table, whether it scrolls itself or with the page.
  const frame = root.value.getBoundingClientRect()
  const top = Math.max(frame.top, 0)
  const bottom = Math.min(frame.bottom, window.innerHeight)
  const start = body.value.getBoundingClientRect().top
  const from = Math.floor((top - start) / props.rowHeight / STEP) * STEP - OVERSCAN
  const to = Math.ceil((bottom - start) / props.rowHeight / STEP) * STEP + OVERSCAN
  first.value = Math.min(Math.max(from, 0), props.items.length)
  last.value = Math.max(to, first.value)
}

let resize: ResizeObserver | null = null
onMounted(() => {
  measure()
  // Scroll events do not bubble: capture them from the table and from the page.
  window.addEventListener('scroll', measure, { capture: true, passive: true })
  window.addEventListener('resize', measure, { passive: true })
  resize = new ResizeObserver(measure)
  if (root.value) resize.observe(root.value)
})
onUnmounted(() => {
  window.removeEventListener('scroll', measure, { capture: true })
  window.removeEventListener('resize', measure)
  resize?.disconnect()
})
// A shorter list may end above the place that was scrolled to.
watch(() => props.items.length, measure, { flush: 'post' })

// ── Loading more ─────────────────────────────────────────────────────────────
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
  () => [props.items.length, props.hasMore, props.loadingMore],
  () => void nextTick(observe),
)
</script>

<template>
  <div
    ref="root"
    class="stable"
    role="table"
    :aria-rowcount="hasMore ? -1 : items.length + 1"
    :style="{ '--cols': columns, '--cols-narrow': columnsNarrow }"
  >
    <div class="stable__head mono" role="row">
      <slot name="head" />
    </div>
    <div
      ref="body"
      role="rowgroup"
      :style="{
        paddingTop: `${first * rowHeight}px`,
        paddingBottom: `${Math.max(items.length - last, 0) * rowHeight}px`,
      }"
    >
      <div
        v-for="{ item, index } in visible"
        :key="itemKey(item)"
        class="stable__item"
        :class="{ 'stable__item--last': index === items.length - 1 }"
        :style="{ height: `${rowHeight}px` }"
        role="presentation"
      >
        <slot name="row" :item="item" />
      </div>
    </div>
    <div v-if="items.length === 0" class="stable__empty"><slot name="empty" /></div>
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
  height: 100%;
  font-size: 13px;
}
.stable__item--last .stable__row {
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
