<script setup lang="ts" generic="T">
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import type { ViewportRect } from '~/composables/useMarqueeSelection'
import { MIN_COLUMN, resizeColumns, type TableColumnDef } from '~/utils/tableColumns'

// A table of any length. It is as long as its rows and scrolls with the page or with an element
// around it; with a height of its own, as inside <SettingsShell fill>, it scrolls itself. The
// column titles stay in view either way.
//
// Only the rows on the screen are rendered: there are thousands of tags. The cells are slots,
// "cell-<key of the column>"; "actions" is a narrow cell at the end.
//
// The user arranges the columns: drags their edges and titles, and hides them in the menu.

const props = withDefaults(
  defineProps<{
    items: T[]
    itemKey: (item: T) => string | number
    /** Height of every row in px. */
    rowHeight: number
    /** What the arrangement of the columns is stored under. */
    name: string
    columns: TableColumnDef[]
    /** The column that the rows are sorted by. */
    sort?: { key: string; descending: boolean } | null
    /** Rows open with a click and get a checkbox on the left. */
    interactive?: boolean
    /** With false, no checkboxes: the rows only open. */
    selectable?: boolean
    selectedIds?: Set<string>
    hasMore?: boolean
    loadingMore?: boolean
  }>(),
  {
    sort: null,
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
  sort: [key: string]
  loadMore: []
}>()
defineSlots<{
  [cell: `cell-${string}`]: (props: { item: T }) => unknown
  actions?: (props: { item: T }) => unknown
  empty?: () => unknown
}>()

const { t } = useI18n()

// ── Selection ────────────────────────────────────────────────────────────────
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
  tableWidth.value = root.value.clientWidth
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

// ── Columns ──────────────────────────────────────────────────────────────────
const CHECK_TRACK = '32px'
const ACTIONS_TRACK = '36px'

const { isMobile } = useBreakpoint()
const arrangement = useTableColumns(
  props.name,
  computed(() => props.columns),
)
// A phone has room for a few columns only, and those are given.
const shown = computed(() => {
  if (isMobile.value) return props.columns.filter((column) => column.narrow)
  const chosen = arrangement.ordered.value.filter(arrangement.isShown)
  return tableWidth.value ? dropToFit(chosen, tableWidth.value) : chosen
})

const tableWidth = ref(0)
const CELL_GAP = 12
/** Padding of a row, and the cell for the actions. */
const ROW_EXTRA = 2 * 16 + 36
const CHECK_EXTRA = 32 + CELL_GAP
/** In a window too narrow for all columns the last ones are left out until it is wider. */
function dropToFit(columns: TableColumnDef[], width: number): TableColumnDef[] {
  const { widths } = arrangement.setting.value
  // One that the user has made narrower needs no more than that.
  const need = (column: TableColumnDef): number =>
    Math.min(widths[column.key] ?? Infinity, column.width ?? minOf(column)) + CELL_GAP
  let rest = width - ROW_EXTRA - (checks.value ? CHECK_EXTRA : 0)
  for (const column of columns) rest -= need(column)
  const result = [...columns]
  for (let i = result.length - 1; i >= 0 && rest < 0; i--) {
    if (result[i]!.required) continue
    rest += need(result[i]!)
    result.splice(i, 1)
  }
  return result
}

/** Widths while an edge is dragged. */
const draft = ref<Record<string, number>>({})
function widthOf(column: TableColumnDef): number | undefined {
  return draft.value[column.key] ?? arrangement.setting.value.widths[column.key] ?? column.width
}
function minOf(column: TableColumnDef): number {
  return column.min ?? MIN_COLUMN
}
// With no column left that takes the free room, an empty one does.
const hasFiller = computed(
  () => !isMobile.value && shown.value.every((column) => widthOf(column) !== undefined),
)
function tracks(widths: Record<string, number | string> = {}): string {
  const list = shown.value.map((column) => {
    if (isMobile.value) return column.narrow
    const width = widths[column.key] ?? widthOf(column)
    if (typeof width === 'string') return width
    // In a narrower window they give way down to their minimum.
    return `minmax(${minOf(column)}px, ${width === undefined ? `${column.grow ?? 1}fr` : `${width}px`})`
  })
  return [checks.value && CHECK_TRACK, ...list, hasFiller.value && 'minmax(0, 1fr)', ACTIONS_TRACK]
    .filter(Boolean)
    .join(' ')
}

const head = ref<HTMLElement | null>(null)
function headCell(key: string): HTMLElement | null {
  return head.value?.querySelector<HTMLElement>(`[data-column="${key}"]`) ?? null
}
const widthNow = (el: Element | null | undefined): number => el?.getBoundingClientRect().width ?? 0

/** Follows a pressed pointer until it is let go; Escape and the like cancel. */
function follow(
  onMove: (event: PointerEvent) => void,
  onEnd: (completed: boolean, event?: PointerEvent) => void,
): void {
  const controller = new AbortController()
  const { signal } = controller
  const finish = (completed: boolean, event?: PointerEvent): void => {
    if (signal.aborted) return
    controller.abort()
    onEnd(completed, event)
  }
  window.addEventListener('pointermove', onMove, { signal })
  window.addEventListener('pointerup', (event) => finish(true, event), { signal })
  window.addEventListener('pointercancel', () => finish(false), { signal })
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      finish(false)
    },
    { signal, capture: true },
  )
  stopFollowing = () => finish(false)
}
let stopFollowing = (): void => {}
onUnmounted(() => stopFollowing())

const resizing = ref<string | null>(null)
async function onEdgeDown(column: TableColumnDef, event: PointerEvent): Promise<void> {
  if (event.button !== 0 || resizing.value) return
  event.preventDefault()
  const startX = event.clientX
  const list = [...shown.value]
  const index = list.indexOf(column)
  const start = list.map((other) => widthNow(headCell(other.key)))
  const mins = list.map(minOf)
  const flexible = list.map((other) => other !== column && widthOf(other) === undefined)
  const spare =
    widthNow(head.value?.querySelector('.stable__filler')) +
    list.reduce((sum, _, i) => sum + (flexible[i] ? Math.max(start[i]! - mins[i]!, 0) : 0), 0)

  const fixed = (widths: number[]): Record<string, number> =>
    Object.fromEntries(list.flatMap((other, i) => (flexible[i] ? [] : [[other.key, widths[i]!]])))
  let widths = start
  resizing.value = column.key
  // As they are now: the dragged column may have been a flexible one.
  draft.value = fixed(start)

  follow(
    (move) => {
      widths = resizeColumns(start, mins, flexible, index, move.clientX - startX, spare)
      // Past Vue: it would render every row for each step.
      root.value?.style.setProperty('--cols', tracks(fixed(widths)))
    },
    (completed) => {
      if (completed && widths !== start) {
        const changed = list.filter((_, i) => i === index || widths[i] !== start[i])
        arrangement.setWidths(
          Object.fromEntries(changed.map((other) => [other.key, widths[list.indexOf(other)]!])),
        )
      }
      draft.value = {}
      resizing.value = null
      root.value?.style.setProperty('--cols', tracks())
    },
  )
}

/** As wide as the longest of what is on the screen. */
function fit(columns: TableColumnDef[]): void {
  const el = root.value
  if (!el) return
  const widths: Record<string, number> = {}
  for (const column of columns) {
    el.style.setProperty('--cols', tracks({ [column.key]: 'max-content' }))
    const cells = [...el.querySelectorAll(`[data-column="${column.key}"]`)]
    widths[column.key] = Math.max(Math.ceil(Math.max(...cells.map(widthNow))), minOf(column))
  }
  el.style.setProperty('--cols', tracks())
  arrangement.setWidths(widths)
}

const moving = ref<string | null>(null)
/** Where the moved column would go: before this one, or null for the end. */
const target = ref<string | null>(null)
const MOVE_THRESHOLD = 6
function onTitleDown(column: TableColumnDef, event: PointerEvent): void {
  // A finger scrolls the page.
  if (event.button !== 0 || event.pointerType === 'touch' || isMobile.value) return
  const startX = event.clientX
  follow(
    (move) => {
      if (!moving.value && Math.abs(move.clientX - startX) < MOVE_THRESHOLD) return
      moving.value = column.key
      const next = shown.value.find((other) => {
        const box = headCell(other.key)!.getBoundingClientRect()
        return move.clientX < box.left + box.width / 2
      })
      target.value = next?.key ?? null
    },
    (completed) => {
      if (!moving.value) return
      if (completed) {
        arrangement.move(moving.value, target.value)
        // The click that follows would sort.
        window.addEventListener('click', swallow, { capture: true })
        setTimeout(() => window.removeEventListener('click', swallow, { capture: true }))
      }
      moving.value = null
    },
  )
}
function swallow(event: MouseEvent): void {
  event.preventDefault()
  event.stopPropagation()
}

const menu = ref({ open: false, x: 0, y: 0 })
function openMenu(event: MouseEvent): void {
  if (isMobile.value) return
  event.preventDefault()
  menu.value = { open: true, x: event.clientX, y: event.clientY }
}
function closeMenu(): void {
  menu.value = { ...menu.value, open: false }
}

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
    :class="{ 'stable--resizing': resizing, 'stable--moving': moving }"
    :style="{ '--cols': tracks() }"
  >
    <div ref="head" class="stable__head mono" role="row" @contextmenu="openMenu">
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
      <span
        v-for="column in shown"
        :key="column.key"
        role="columnheader"
        class="stable__title"
        :class="{
          'stable__title--moving': moving === column.key,
          'stable__title--target': moving && target === column.key,
          'stable__title--end': moving && target === null && column === shown.at(-1),
        }"
        :data-column="column.key"
        :aria-sort="
          sort?.key !== column.key ? undefined : sort.descending ? 'descending' : 'ascending'
        "
        @pointerdown="onTitleDown(column, $event)"
      >
        <button
          v-if="column.sortable"
          type="button"
          class="stable__sort mono"
          :class="{ 'stable__sort--on': sort?.key === column.key }"
          :title="column.label"
          @click="emit('sort', column.key)"
        >
          <span class="stable__label">{{ column.label }}</span>
          <LIcon
            v-if="sort?.key === column.key"
            :name="sort.descending ? 'arrowDown' : 'arrowUp'"
            :size="11"
            :stroke="2"
          />
        </button>
        <span v-else class="stable__label" :title="column.label">{{ column.label }}</span>
        <span
          v-if="!isMobile"
          class="stable__edge"
          :class="{ 'stable__edge--on': resizing === column.key }"
          :title="t('table.edgeHint')"
          @pointerdown.stop="onEdgeDown(column, $event)"
          @click.stop
          @dblclick.stop="fit([column])"
        />
      </span>
      <span v-if="hasFiller" class="stable__filler" />
      <span>
        <button
          v-if="!isMobile"
          type="button"
          class="stable__setup"
          :aria-label="t('table.setup')"
          :title="t('table.setup')"
          aria-haspopup="menu"
          @click="openMenu"
        >
          <LIcon name="sliders" :size="13" />
        </button>
      </span>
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
        <span
          v-for="column in shown"
          :key="column.key"
          class="stable__cell"
          role="cell"
          :data-column="column.key"
        >
          <slot :name="`cell-${column.key}`" :item="item" />
        </span>
        <span v-if="hasFiller" />
        <span role="cell"><slot name="actions" :item="item" /></span>
      </div>
    </div>
    <div v-if="items.length === 0" class="stable__empty"><slot name="empty" /></div>
    <div v-if="loadingMore" class="stable__more" role="status"><LSpinner :size="18" /></div>
    <span v-if="hasMore" ref="sentinel" class="stable__sentinel" aria-hidden="true" />

    <LContextMenu :open="menu.open" :x="menu.x" :y="menu.y" @close="closeMenu">
      <button
        v-for="column in arrangement.ordered.value"
        :key="column.key"
        type="button"
        class="stable__option"
        role="menuitemcheckbox"
        :aria-checked="arrangement.isShown(column)"
        :disabled="column.required"
        @click="arrangement.toggle(column)"
      >
        <span class="stable__box" :class="{ 'stable__box--on': arrangement.isShown(column) }">
          <LIcon v-if="arrangement.isShown(column)" name="check" :size="12" :stroke="2.5" />
        </span>
        {{ column.label }}
      </button>
      <LMenuDivider />
      <LMenuItem icon="expand" @select="(closeMenu(), fit(shown))">{{
        t('table.fitAll')
      }}</LMenuItem>
      <LMenuItem icon="refresh" @select="(closeMenu(), arrangement.reset())">{{
        t('table.reset')
      }}</LMenuItem>
    </LContextMenu>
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
/* Titles: a drag of the text moves the column, a drag of the edge resizes it. */
.stable__title {
  position: relative;
  display: flex;
  align-items: center;
  align-self: stretch;
  min-width: 0;
  user-select: none;
}
.stable__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.stable__sort {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  padding: 6px 0;
  letter-spacing: inherit;
  text-transform: inherit;
}
.stable__sort > svg {
  flex-shrink: 0;
}
.stable__sort:hover,
.stable__sort--on {
  color: var(--color-text);
}
/* In the gap between two columns. */
.stable__edge {
  position: absolute;
  top: 0;
  bottom: 0;
  right: calc(var(--space-3) / -2 - 6px);
  z-index: 1;
  width: 12px;
  cursor: col-resize;
  touch-action: none;
}
.stable__edge::after {
  content: '';
  position: absolute;
  top: 9px;
  bottom: 9px;
  left: 5px;
  width: 2px;
  border-radius: 1px;
  background: var(--color-border-hi);
  opacity: 0;
  transition: opacity var(--dur-fast);
}
.stable__head:hover .stable__edge::after {
  opacity: 1;
}
.stable__edge:hover::after,
.stable__edge--on::after {
  top: 4px;
  bottom: 4px;
  background: var(--color-accent);
  opacity: 1;
}
.stable--resizing,
.stable--resizing * {
  cursor: col-resize !important;
}
.stable--moving,
.stable--moving * {
  cursor: grabbing !important;
}
.stable__title--moving {
  opacity: 0.4;
}
.stable__title--target::before,
.stable__title--end::before {
  content: '';
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: calc(var(--space-3) / -2 - 1px);
  width: 2px;
  background: var(--color-accent);
}
.stable__title--end::before {
  left: auto;
  right: calc(var(--space-3) / -2 - 1px);
}
.stable__setup {
  display: inline-flex;
  padding: 9px;
  margin: 0 -4px;
  color: var(--color-muted);
}
.stable__setup:hover {
  color: var(--color-text);
}
.stable__option {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 7px 10px;
  border-radius: var(--radius-s);
  font-size: 13px;
  text-align: left;
  color: var(--color-text2);
}
.stable__option::first-letter {
  text-transform: uppercase;
}
.stable__option:hover:not(:disabled) {
  background: var(--color-surface2);
  color: var(--color-text);
}
.stable__option:disabled {
  opacity: 0.5;
}
.stable__cell {
  display: flex;
  align-items: center;
  min-width: 0;
  height: 100%;
  overflow: hidden;
  white-space: nowrap;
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
    padding: 0 12px;
  }
}
</style>
