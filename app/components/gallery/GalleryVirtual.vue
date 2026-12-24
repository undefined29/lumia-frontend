<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import type { ImageView } from '~/types/view'
import { TILE_SHAPES, type GalleryLayout } from '~/stores/galleryLayout'
import { columnCount as countColumns, columnWidth } from '~/utils/galleryGrid'
import { useBreakpoint } from '~/composables/useBreakpoint'
import type { ViewportRect } from '~/composables/useMarqueeSelection'

const props = withDefaults(
  defineProps<{
    images: ImageView[]
    look: GalleryLayout
    selectable?: boolean
    selectedIds?: Set<string>
    scrollEl?: HTMLElement | null
    loadingMore?: boolean
    hasMore?: boolean
    contextEnabled?: boolean
  }>(),
  {
    selectable: false,
    selectedIds: () => new Set(),
    scrollEl: null,
    loadingMore: false,
    hasMore: false,
    contextEnabled: false,
  },
)

const emit = defineEmits<{
  select: [id: string, modifiers: { shift: boolean; meta: boolean }]
  contextmenu: [id: string, position: { x: number; y: number }]
  loadMore: []
  favorite: [id: string, next: boolean]
  /** Width that the columns share. */
  resize: [width: number]
}>()

const OVERSCAN = 600
const COL_EPSILON = 1

const { width: screenWidth } = useBreakpoint()

const root = ref<HTMLElement | null>(null)
const width = ref(0)
const scrollTop = ref(0)
const viewportH = ref(0)
const offsetTop = ref(0)

const columnCount = computed(() => countColumns(width.value, screenWidth.value, props.look))
const colWidth = computed(() => columnWidth(width.value, columnCount.value, props.look.gap))
// Fewer tags where they would cover a small picture.
const tagLimit = computed(() => Math.min(Math.max(Math.floor(colWidth.value / 90), 1), 4))

const layout = computed(() => {
  const cols = columnCount.value
  const cw = colWidth.value
  const { view, shape, gap } = props.look
  const geometry = `${view} ${shape} ${gap} ${cols} ${cw}`
  if (cw <= 0)
    return {
      items: [] as Array<{ image: ImageView; x: number; y: number; h: number }>,
      height: 0,
      geometry,
    }
  const heights = new Array(cols).fill(0)
  const items = props.images.map((image) => {
    let shortest = 0
    for (let i = 1; i < cols; i++) if (heights[i] < heights[shortest] - COL_EPSILON) shortest = i
    const ratio =
      view === 'uniform' ? TILE_SHAPES[shape] : image.aspectRatio > 0 ? image.aspectRatio : 1
    const h = cw / ratio
    const x = shortest * (cw + gap)
    const y = heights[shortest]
    heights[shortest] = y + h + gap
    return { image, x, y, h }
  })
  return { items, height: Math.max(0, ...heights) - gap, geometry }
})

const visible = computed(() => {
  const top = scrollTop.value - offsetTop.value - OVERSCAN
  const bottom = scrollTop.value - offsetTop.value + viewportH.value + OVERSCAN
  return layout.value.items.filter((it) => it.y + it.h >= top && it.y <= bottom)
})

// When cards appear or disappear above the screen (a refresh, a deletion), keep the first
// visible card where it is. Not at the very top: there new cards should come into view.
watch(
  layout,
  (next, prev) => {
    const sc = props.scrollEl
    if (!sc || !root.value || next.geometry !== prev.geometry) return
    const top = sc.scrollTop - root.value.offsetTop
    if (top <= 0) return
    const positions = new Map(next.items.map((it) => [it.image.id, it.y]))
    const anchor = prev.items.find((it) => it.y >= top && positions.has(it.image.id))
    if (!anchor) return
    const moved = positions.get(anchor.image.id)! - anchor.y
    if (!moved) return
    sc.scrollTop += moved
    // Right away, not on the scroll event: the cards for the new place belong to this frame.
    scrollTop.value = sc.scrollTop
  },
  { flush: 'post' },
)

const REVEAL_STAGGER_MS = 35
const REVEAL_MAX_STEPS = 14
const revealed = ref<Set<string>>(new Set())
const revealDelays = ref<Map<string, number>>(new Map())

watch(
  visible,
  (items) => {
    const fresh = items.filter((it) => !revealed.value.has(it.image.id))
    if (!fresh.length) return
    const delays = new Map(revealDelays.value)
    fresh.forEach((it, i) => {
      delays.set(it.image.id, Math.min(i, REVEAL_MAX_STEPS) * REVEAL_STAGGER_MS)
    })
    revealDelays.value = delays
    const ids = fresh.map((it) => it.image.id)
    window.setTimeout(() => {
      const next = new Set(revealed.value)
      for (const id of ids) next.add(id)
      revealed.value = next
    }, 600)
  },
  { immediate: true },
)

function isRevealing(id: string): boolean {
  return !revealed.value.has(id)
}

function hitTest(rect: ViewportRect): string[] {
  const el = root.value
  if (!el) return []
  const r = el.getBoundingClientRect()
  const cw = colWidth.value
  const hits: string[] = []
  for (const it of layout.value.items) {
    const left = r.left + it.x
    const top = r.top + it.y
    const right = left + cw
    const bottom = top + it.h
    if (left < rect.right && right > rect.left && top < rect.bottom && bottom > rect.top) {
      hits.push(it.image.id)
    }
  }
  return hits
}

/** Bring an image into view, in the middle, unless it is. */
async function reveal(id: string): Promise<void> {
  measure()
  await nextTick()
  const sc = props.scrollEl
  const it = layout.value.items.find((item) => item.image.id === id)
  if (!sc || !it || !root.value) return
  const y = root.value.offsetTop + it.y
  if (y + it.h <= sc.scrollTop || y >= sc.scrollTop + sc.clientHeight) {
    sc.scrollTop = y - (sc.clientHeight - it.h) / 2
  }
  scrollTop.value = sc.scrollTop
  // One comes back to them: no entrance animation.
  revealed.value = new Set(props.images.map((image) => image.id))
}

defineExpose({ hitTest, reveal })
function revealDelay(id: string): string {
  return `${revealDelays.value.get(id) ?? 0}ms`
}

function measure(): void {
  if (root.value) width.value = root.value.clientWidth
  const sc = props.scrollEl
  if (sc && root.value) {
    viewportH.value = sc.clientHeight
    offsetTop.value = root.value.offsetTop
  }
}

function onScroll(): void {
  const sc = props.scrollEl
  if (!sc) return
  scrollTop.value = sc.scrollTop
  if (props.hasMore && !props.loadingMore) {
    const remaining = sc.scrollHeight - (sc.scrollTop + sc.clientHeight)
    if (remaining < sc.clientHeight * 1.5) emit('loadMore')
  }
}

let ro: ResizeObserver | null = null

function attachScroll(el: HTMLElement | null): void {
  el?.addEventListener('scroll', onScroll, { passive: true })
}
function detachScroll(el: HTMLElement | null): void {
  el?.removeEventListener('scroll', onScroll)
}

watch(
  () => props.scrollEl,
  (el, prev) => {
    detachScroll(prev ?? null)
    attachScroll(el ?? null)
    nextTick(measure)
  },
)

watch([() => props.look, () => props.images.length], () => nextTick(measure))
watch(width, (value) => emit('resize', value))

onMounted(() => {
  measure()
  attachScroll(props.scrollEl ?? null)
  if (root.value) {
    ro = new ResizeObserver(() => measure())
    ro.observe(root.value)
  }
})
onUnmounted(() => {
  detachScroll(props.scrollEl ?? null)
  ro?.disconnect()
})
</script>

<template>
  <div ref="root" class="vgrid" :style="{ height: `${layout.height}px` }">
    <div
      v-for="it in visible"
      :key="it.image.id"
      class="vgrid__cell"
      :style="{
        transform: `translate(${it.x}px, ${it.y}px)`,
        width: `${colWidth}px`,
        height: `${it.h}px`,
      }"
    >
      <GalleryCard
        :image="it.image"
        :uniform="look.view === 'uniform'"
        :labels="look.labels"
        :tag-limit="tagLimit"
        :selectable="selectable"
        :context-enabled="contextEnabled"
        :selected="selectedIds.has(it.image.id)"
        :class="{ reveal: isRevealing(it.image.id) }"
        :style="{ '--reveal-delay': revealDelay(it.image.id) }"
        @select="(id, mods) => emit('select', id, mods)"
        @contextmenu="(id, pos) => emit('contextmenu', id, pos)"
        @favorite="(id, next) => emit('favorite', id, next)"
      />
    </div>
  </div>
</template>

<style scoped>
.vgrid {
  position: relative;
  width: 100%;
}
.vgrid__cell {
  position: absolute;
  top: 0;
  left: 0;
  will-change: transform;
}
.vgrid__cell :deep(.gcard) {
  width: 100%;
  height: 100%;
}
</style>
