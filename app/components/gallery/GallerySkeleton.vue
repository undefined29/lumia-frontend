<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { TILE_SHAPES, type GalleryLayout } from '~/utils/galleryLayout'
import { columnCount } from '~/utils/galleryGrid'

// The gallery while it loads, in the view that will show it.

const props = defineProps<{ look: GalleryLayout }>()

const { width: screenWidth } = useBreakpoint()

const host = ref<HTMLElement | null>(null)
const width = ref(0)
let resize: ResizeObserver | null = null
onMounted(() => {
  resize = new ResizeObserver(([entry]) => (width.value = entry!.contentRect.width))
  if (host.value) resize.observe(host.value)
})
onUnmounted(() => resize?.disconnect())

const columns = computed(() =>
  width.value ? columnCount(width.value, screenWidth.value, props.look) : 0,
)
// As pictures come: mostly wide, some tall.
const RATIOS = [16 / 9, 16 / 9, 3 / 4, 16 / 9, 4 / 3, 16 / 9, 2 / 3]
const ROWS = 6
function ratio(column: number, row: number): number {
  return props.look.view === 'uniform'
    ? TILE_SHAPES[props.look.shape]
    : RATIOS[(column * 3 + row) % RATIOS.length]!
}
</script>

<template>
  <div ref="host" class="gskel">
    <LTableSkeleton v-if="look.view === 'table'" :row-height="look.rowHeight" checks />
    <div v-else class="gskel__grid" :style="{ gap: `${look.gap}px` }">
      <div v-for="column in columns" :key="column" :style="{ gap: `${look.gap}px` }">
        <LSkeleton
          v-for="row in ROWS"
          :key="row"
          class="gskel__tile"
          height="auto"
          radius="var(--radius-m)"
          :style="{ aspectRatio: ratio(column, row) }"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.gskel__grid,
.gskel__grid > div {
  display: flex;
}
.gskel__grid > div {
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
</style>
