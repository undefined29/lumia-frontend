<script setup lang="ts">
import { computed } from 'vue'
import {
  LABEL_MODES,
  LAYOUT_LIMITS,
  TABLE_COLUMNS,
  TILE_SHAPES,
  type GalleryLayout,
  type TableColumn,
  type TileShape,
} from '~/stores/galleryLayout'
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

const shapes = Object.keys(TILE_SHAPES) as TileShape[]

function toggleColumn(column: TableColumn): void {
  const { columns } = props.look
  emit('change', {
    columns: TABLE_COLUMNS.filter((c) => (c === column) !== columns.includes(c)),
  })
}
</script>

<template>
  <div class="lookm">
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
        <div class="lookm__chips">
          <button
            v-for="column in TABLE_COLUMNS"
            :key="column"
            type="button"
            class="lookm__chip"
            :class="{ 'lookm__chip--on': look.columns.includes(column) }"
            :aria-pressed="look.columns.includes(column)"
            @click="toggleColumn(column)"
          >
            {{ t(`galleryLook.column.${column}`) }}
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
      <div v-if="look.view === 'uniform'">
        <div class="lookm__label">{{ t('galleryLook.shape') }}</div>
        <div class="lookm__chips">
          <button
            v-for="shape in shapes"
            :key="shape"
            type="button"
            class="lookm__chip lookm__chip--shape"
            :class="{ 'lookm__chip--on': look.shape === shape }"
            :aria-pressed="look.shape === shape"
            @click="emit('change', { shape })"
          >
            <span class="lookm__tile" :style="{ aspectRatio: String(TILE_SHAPES[shape]) }" />
            {{ t(`galleryLook.shapes.${shape}`) }}
          </button>
        </div>
      </div>
      <div>
        <div class="lookm__label">{{ t('galleryLook.labels') }}</div>
        <div class="lookm__chips">
          <button
            v-for="mode in LABEL_MODES"
            :key="mode"
            type="button"
            class="lookm__chip"
            :class="{ 'lookm__chip--on': look.labels === mode }"
            :aria-pressed="look.labels === mode"
            @click="emit('change', { labels: mode })"
          >
            {{ t(`galleryLook.labelModes.${mode}`) }}
          </button>
        </div>
      </div>
    </template>

    <button type="button" class="lookm__reset" @click="emit('reset')">
      {{ t('galleryLook.reset') }}
    </button>
  </div>
</template>

<style scoped>
.lookm {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 264px;
  padding: 10px;
}
.lookm__label {
  margin-bottom: var(--space-2);
  font-size: 12.5px;
  color: var(--color-text2);
}
.lookm__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.lookm__chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  font-size: 12px;
  border-radius: var(--radius-s);
  border: 1px solid var(--color-border);
  color: var(--color-muted);
  transition:
    background var(--dur-fast),
    color var(--dur-fast);
}
.lookm__chip:hover {
  color: var(--color-text);
}
.lookm__chip--on,
.lookm__chip--on:hover {
  color: var(--color-text);
  background: var(--color-surface3);
  border-color: var(--color-border-hi);
}
.lookm__tile {
  display: block;
  height: 12px;
  border: 1.5px solid currentColor;
  border-radius: 2px;
}
.lookm__reset {
  align-self: flex-start;
  padding: 0;
  font-size: 12px;
  color: var(--color-muted);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.lookm__reset:hover {
  color: var(--color-text);
}
</style>
