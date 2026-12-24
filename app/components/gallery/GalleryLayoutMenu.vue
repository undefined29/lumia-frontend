<script setup lang="ts">
import { computed } from 'vue'
import {
  DEFAULT_LAYOUT,
  LABEL_MODES,
  LAYOUT_LIMITS,
  TILE_SHAPES,
  type GalleryLayout,
  type TileShape,
} from '~/utils/galleryLayout'
import { columnCount, columnWidth, maxColumns } from '~/utils/galleryGrid'

// "Density": how large the pictures are and what is shown with them, for the current view.

const props = defineProps<{
  look: GalleryLayout
  /** Width that the columns of the grid share. */
  gridWidth: number
}>()
const emit = defineEmits<{ change: [Partial<GalleryLayout>]; reset: [] }>()

const { t } = useI18n()
const { width: screenWidth, isMobile } = useBreakpoint()

const isTable = computed(() => props.look.view === 'table')

// The slider goes by the number in a row: every step shows. Stored is the width that makes it,
// so that a wider window gets more pictures instead of larger ones.
const perRow = computed(() => columnCount(props.gridWidth, screenWidth.value, props.look))
function setPerRow(columns: number): void {
  const width = Math.round(columnWidth(props.gridWidth, columns, props.look.gap))
  emit('change', props.look.view === 'uniform' ? { uniformWidth: width } : { masonryWidth: width })
}

const shapes = computed(() =>
  (Object.keys(TILE_SHAPES) as TileShape[]).map((value) => ({
    value,
    label: t(`galleryLook.shapes.${value}`),
    aspect: TILE_SHAPES[value],
  })),
)
const labelModes = computed(() =>
  LABEL_MODES.map((value) => ({ value, label: t(`galleryLook.labelModes.${value}`) })),
)

const title = computed(() =>
  t(
    {
      masonry: 'gallery.viewMasonry',
      uniform: 'gallery.viewUniform',
      table: 'gallery.viewTable',
    }[props.look.view],
  ),
)
// Whether there is something to go back from, among what this panel shows.
const changed = computed(() => {
  const { look } = props
  if (isTable.value) {
    const { order, shown, widths } = table.setting.value
    return (
      look.rowHeight !== DEFAULT_LAYOUT.rowHeight ||
      order.length + Object.keys(shown).length + Object.keys(widths).length > 0
    )
  }
  const width = look.view === 'uniform' ? look.uniformWidth : look.masonryWidth
  return (
    width !== null ||
    look.gap !== DEFAULT_LAYOUT.gap ||
    look.labels !== DEFAULT_LAYOUT.labels ||
    (look.view === 'uniform' && look.shape !== DEFAULT_LAYOUT.shape)
  )
})

// The same arrangement as in the head of the table.
const table = useTableColumns('gallery', useGalleryColumns())
const choices = computed(() => table.ordered.value.filter((column) => !column.required))

function reset(): void {
  emit('reset')
  if (isTable.value) table.reset()
}
</script>

<template>
  <LLookPanel :title="title" :changed="changed" @reset="reset">
    <template v-if="isTable">
      <LRange
        :model-value="look.rowHeight"
        :min="LAYOUT_LIMITS.rowHeight.min"
        :max="LAYOUT_LIMITS.rowHeight.max"
        :step="4"
        :label="t('galleryLook.rowHeight')"
        @update:model-value="emit('change', { rowHeight: $event })"
      />
      <!-- A phone has no room for them. -->
      <div v-if="!isMobile">
        <div class="lookm__label">{{ t('galleryLook.columns') }}</div>
        <div class="lookm__columns">
          <button
            v-for="column in choices"
            :key="column.key"
            type="button"
            class="lookm__column"
            role="checkbox"
            :aria-checked="table.isShown(column)"
            @click="table.toggle(column)"
          >
            <span class="stable__box" :class="{ 'stable__box--on': table.isShown(column) }">
              <LIcon v-if="table.isShown(column)" name="check" :size="12" :stroke="2.5" />
            </span>
            {{ column.label }}
          </button>
        </div>
      </div>
    </template>

    <template v-else>
      <LRange
        :model-value="perRow"
        :min="1"
        :max="maxColumns(gridWidth, look.gap)"
        :label="t('galleryLook.perRow')"
        @update:model-value="setPerRow"
      />
      <LRange
        :model-value="look.gap"
        :min="LAYOUT_LIMITS.gap.min"
        :max="LAYOUT_LIMITS.gap.max"
        :step="2"
        :label="t('galleryLook.gap')"
        @update:model-value="emit('change', { gap: $event })"
      />
      <LChoice
        v-if="look.view === 'uniform'"
        :model-value="look.shape"
        :options="shapes"
        :label="t('galleryLook.shape')"
        @update:model-value="emit('change', { shape: $event })"
      />
      <LChoice
        :model-value="look.labels"
        :options="labelModes"
        :label="t('galleryLook.labels')"
        @update:model-value="emit('change', { labels: $event })"
      />
    </template>
  </LLookPanel>
</template>

<style scoped>
.lookm__label {
  margin-bottom: 6px;
  font-size: 13px;
  color: var(--color-text2);
}
.lookm__columns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  margin: 0 -8px;
}
.lookm__column {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 8px;
  border-radius: var(--radius-s);
  font-size: 13px;
  text-align: left;
  color: var(--color-text2);
}
.lookm__column:hover {
  background: var(--color-surface2);
  color: var(--color-text);
}
</style>
