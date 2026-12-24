<script setup lang="ts" generic="T">
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import type { ViewportRect } from '~/composables/useMarqueeSelection'

// A table of any length. It is as long as its rows and scrolls with the page or with an element
// around it; with a height of its own, as inside <SettingsShell fill>, it scrolls itself. The
// column titles stay in view either way.
//
// Only the rows on the screen are rendered: there are thousands of tags. The "head" and "row"
// slots are the cells, as many as there are columns.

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
    /** Rows open with a click and get a checkbox on the left. */
    interactive?: boolean
    /** With false, no checkboxes: the rows only open. */
    selectable?: boolean
    selectedIds?: Set<string>
    hasMore?: boolean
    loadingMore?: boolean
  }>(),
  {
    interactive: false,
    selectable: true,
    selectedIds: () => new Set(),
    hasMore: false,
    loadingMore: false,
  },
)
const emit = defineEmits<{
  open: [item: T]
  select: [id: string, modifiers: { shift: boolean; meta: boolean }]
  /** The checkbox in the head: select all rows of the table, or none of them. */
  selectAll: [on: boolean]
  contextmenu: [item: T, event: MouseEvent]
  loadMore: []
}>()

const { t } = useI18n()

// ── Selection ────────────────────────────────────────────────────────────────
const CHECK_COLUMN = '32px '

const checks = computed(() => props.interactive && props.selectable)
const selectedCount = computed(() =>
  props.selectedIds.size
    ? props.items.filter((item) => props.selectedIds.has(idOf(item))).length
    : 0,
)
const allSelected = computed(
  () => selectedCount.value > 0 && selectedCount.value === props.items.length,
)

function idOf(item: T): string {
  return String(props.itemKey(item))
}
function select(item: T, event: MouseEvent): void {
  emit('select', idOf(item), { shift: event.shiftKey, meta: event.metaKey || event.ctrlKey })
}
// A click opens the row, but once something is selected it selects, as in the gallery.
function onRowClick(item: T, event: MouseEvent): void {
  if (!props.interactive) return
  if (!props.selectable) emit('open', item)
  else if (props.selectedIds.size || event.shiftKey || event.metaKey || event.ctrlKey) {
    select(item, event)
  } else {
    emit('open', item)
  }
}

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
watch([() => props.items.length, () => props.rowHeight], measure, { flush: 'post' })

/** Ids of the rows that a rectangle on the screen touches, also of those not rendered. */
function hitTest(rect: ViewportRect): string[] {
  const box = body.value?.getBoundingClientRect()
  if (!box || rect.right < box.left || rect.left > box.right) return []
  const from = Math.max(Math.floor((rect.top - box.top) / props.rowHeight), 0)
  const to = Math.max(Math.ceil((rect.bottom - box.top) / props.rowHeight), 0)
  return props.items.slice(from, to).map(idOf)
}

/** Bring a row into view, in the middle, unless it is. */
async function reveal(id: string): Promise<void> {
  const index = props.items.findIndex((item) => idOf(item) === id)
  if (index < 0) return
  first.value = Math.max(index - OVERSCAN, 0)
  last.value = index + OVERSCAN
  await nextTick()
  const row = body.value?.children[index - first.value]
  row?.scrollIntoView({ block: isInView(row) ? 'nearest' : 'center' })
  measure()
}
function isInView(row: Element): boolean {
  const box = row.getBoundingClientRect()
  return box.top >= 0 && box.bottom <= window.innerHeight
}
defineExpose({ hitTest, reveal })

// ── Loading more ─────────────────────────────────────────────────────────────
// Reaches up from the end of the rows, so that the next ones load before the end is in view.
const sentinel = ref<HTMLElement | null>(null)
useLoadMore(
  sentinel,
  () => props.hasMore && !props.loadingMore,
  () => emit('loadMore'),
)
</script>

<template>
  <div
    ref="root"
    class="stable"
    role="table"
    :aria-rowcount="hasMore ? -1 : items.length + 1"
    :style="{
      '--cols': (checks ? CHECK_COLUMN : '') + columns,
      '--cols-narrow': (checks ? CHECK_COLUMN : '') + columnsNarrow,
    }"
  >
    <div class="stable__head mono" role="row">
      <span v-if="checks" role="columnheader">
        <button
          type="button"
          class="stable__check"
          role="checkbox"
          :aria-checked="allSelected ? 'true' : selectedCount ? 'mixed' : 'false'"
          :aria-label="t('settings.selectAllRows')"
          :title="t('settings.selectAllRows')"
          @click="emit('selectAll', !allSelected)"
        >
          <span class="stable__box" :class="{ 'stable__box--on': selectedCount }">
            <LIcon v-if="allSelected" name="check" :size="12" :stroke="2.5" />
            <span v-else-if="selectedCount" class="stable__some" />
          </span>
        </button>
      </span>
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
        class="stable__row"
        :class="{
          'stable__row--last': index === items.length - 1,
          'stable__row--interactive': interactive,
          'stable__row--selected': selectedIds.has(idOf(item)),
        }"
        :style="{ height: `${rowHeight}px` }"
        role="row"
        :aria-selected="checks ? selectedIds.has(idOf(item)) : undefined"
        @click="onRowClick(item, $event)"
        @contextmenu="emit('contextmenu', item, $event)"
      >
        <span v-if="checks" role="cell">
          <button
            type="button"
            class="stable__check"
            role="checkbox"
            :aria-checked="selectedIds.has(idOf(item))"
            :aria-label="t('settings.selectRow')"
            @click.stop="select(item, $event)"
          >
            <span class="stable__box" :class="{ 'stable__box--on': selectedIds.has(idOf(item)) }">
              <LIcon v-if="selectedIds.has(idOf(item))" name="check" :size="12" :stroke="2.5" />
            </span>
          </button>
        </span>
        <slot name="row" :item="item" />
      </div>
    </div>
    <div v-if="items.length === 0" class="stable__empty"><slot name="empty" /></div>
    <div v-if="loadingMore" class="stable__more" role="status"><LSpinner :size="18" /></div>
    <span v-if="hasMore" ref="sentinel" class="stable__sentinel" aria-hidden="true" />
  </div>
</template>

<!-- Not scoped: the cells are written in the components that use the table. -->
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
  /* Where the top of the scrolled area is covered by something. */
  top: var(--stable-top, var(--topnav-h));
  z-index: 1;
  min-height: 36px;
  border-radius: var(--radius-m) var(--radius-m) 0 0;
  font-size: 10px;
  color: var(--color-muted);
  letter-spacing: 1px;
  text-transform: uppercase;
  background: var(--color-bg);
}
.stable__row {
  font-size: 13px;
  transition: background var(--dur-fast);
}
.stable__row--last {
  border-bottom: 0;
  border-radius: 0 0 var(--radius-m) var(--radius-m);
}
.stable__row--interactive {
  cursor: pointer;
}
.stable__row--interactive:hover {
  background: var(--color-surface);
}
.stable__row--selected,
.stable__row--selected:hover {
  background: color-mix(in srgb, var(--color-accent) 9%, transparent);
}

/* The button is larger than the box in it: easy to hit, also with a finger. */
.stable__check {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin: 0 -6px 0 -14px;
}
.stable__head .stable__check {
  height: 36px;
}
.stable__box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  border: 1.5px solid var(--color-border-hi);
  background: var(--color-surface2);
  color: var(--color-accent-contrast);
  transition:
    background var(--dur-fast),
    border-color var(--dur-fast);
}
.stable__check:hover .stable__box {
  border-color: var(--color-muted);
}
.stable__box--on,
.stable__check:hover .stable__box--on {
  background: var(--color-accent);
  border-color: var(--color-accent);
}
.stable__some {
  width: 8px;
  height: 2px;
  border-radius: 1px;
  background: currentColor;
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
