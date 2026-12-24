<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ImageSortType, ImageSortDirection } from '~/types/image'
import { useUpload } from '~/composables/useUpload'
import { formatCount } from '~/utils/format'
import type { GalleryLayout } from '~/stores/galleryLayout'

const props = defineProps<{
  count: number
  look: GalleryLayout
  /** Width that the columns of the grid share. */
  gridWidth: number
  sortType: ImageSortType
  sortDirection: ImageSortDirection
  sorts: readonly ImageSortType[]
  refreshing?: boolean
}>()
const emit = defineEmits<{
  look: [Partial<GalleryLayout>]
  resetLook: []
  sort: [type: ImageSortType, direction: ImageSortDirection]
  toggleSidebar: []
  refresh: []
}>()

const { t, locale } = useI18n()
const { isMobile } = useBreakpoint()
const { pickFiles } = useUpload()
const { canUpload } = usePermissions()

const countLabel = computed(() =>
  t('gallery.imagesCount', { n: formatCount(props.count, locale.value) }, props.count),
)

const views = computed(() => [
  { value: 'masonry' as const, icon: 'masonry', label: t('gallery.viewMasonry') },
  { value: 'uniform' as const, icon: 'grid', label: t('gallery.viewUniform') },
  { value: 'table' as const, icon: 'list', label: t('gallery.viewTable') },
])

const refreshSpin = ref(false)
function onRefresh(): void {
  emit('refresh')
  refreshSpin.value = true
}
// Whole turns only: stop at the end of the one during which the refresh has finished.
function onRefreshTurn(): void {
  if (!props.refreshing) refreshSpin.value = false
}
</script>

<template>
  <header class="ghead">
    <button
      v-if="isMobile"
      type="button"
      class="ghead__filter-btn"
      :aria-label="t('gallery.filters')"
      @click="emit('toggleSidebar')"
    >
      <LIcon name="filter" :size="18" />
    </button>

    <div class="ghead__titles">
      <h1 class="ghead__title">{{ t('gallery.title') }}</h1>
      <p class="ghead__sub mono">{{ countLabel }}</p>
    </div>

    <span class="ghead__spacer" />

    <GallerySortMenu
      :type="sortType"
      :direction="sortDirection"
      :available="sorts"
      @change="(type, direction) => emit('sort', type, direction)"
    />

    <LSegmented
      class="ghead__toggle"
      :model-value="look.view"
      :options="views"
      :label="t('gallery.view')"
      @update:model-value="emit('look', { view: $event })"
    />

    <LButton
      variant="ghost"
      size="md"
      icon="refresh"
      class="ghead__refresh"
      :class="{ 'ghead__refresh--spin': refreshSpin }"
      :aria-label="t('gallery.refresh')"
      @click="onRefresh"
      @animationiteration="onRefreshTurn"
      @animationend="onRefreshTurn"
    />

    <LDropdown align="right" panel>
      <template #trigger="{ open, toggle }">
        <LButton
          variant="ghost"
          size="md"
          icon="sliders"
          :aria-label="t('gallery.density')"
          :aria-expanded="open"
          @click="toggle"
        >
          <span v-if="!isMobile" class="ghead__label">{{ t('gallery.density') }}</span>
        </LButton>
      </template>
      <template #menu>
        <GalleryLayoutMenu
          :look="look"
          :grid-width="gridWidth"
          @change="emit('look', $event)"
          @reset="emit('resetLook')"
        />
      </template>
    </LDropdown>

    <GalleryImageSearch />

    <LButton
      v-if="canUpload"
      variant="primary"
      size="md"
      icon="upload"
      :aria-label="t('nav.upload')"
      @click="pickFiles"
    >
      <span v-if="!isMobile" class="ghead__label">{{ t('nav.upload') }}</span>
    </LButton>
  </header>
</template>

<style scoped>
.ghead {
  container-type: inline-size;
  display: flex;
  align-items: center;
  gap: 16px;
  height: 60px;
  padding: 0 24px;
  border-bottom: 1px solid var(--color-border);
  background: var(--color-bg);
  position: sticky;
  top: 0;
  z-index: var(--z-sticky);
}
.ghead__filter-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: var(--radius-m);
  color: var(--color-text2);
  flex-shrink: 0;
}
.ghead__filter-btn:hover {
  background: var(--color-surface2);
}
.ghead > * {
  flex-shrink: 0;
}
.ghead > .ghead__titles {
  flex-shrink: 1;
  min-width: 0;
}
.ghead__title {
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.3px;
  margin: 0;
}
.ghead__sub {
  font-size: 10.5px;
  color: var(--color-muted);
  letter-spacing: 0.8px;
  margin: 1px 0 0;
}
.ghead__spacer {
  flex: 1;
}
.ghead__toggle {
  height: 34px;
}

.ghead__refresh--spin :deep(svg) {
  animation: ghead-refresh-spin 0.6s var(--ease-out) infinite;
}
@keyframes ghead-refresh-spin {
  to {
    transform: rotate(360deg);
  }
}

/* Header is narrower than the viewport while the filter sidebar is visible (tablet / small laptop):
   collapse text labels to icons before the row overflows. */
@container (max-width: 680px) {
  .ghead :deep(.btn:has(.ghead__label)) {
    padding: 0;
    width: 38px;
  }
  .ghead :deep(.btn__label:has(.ghead__label)) {
    display: none;
  }
}

/* On narrow headers the count is already shown by the FilterStrip below — drop the title block. */
@container (max-width: 560px) {
  .ghead__titles {
    display: none;
  }
}

@media (max-width: 768px) {
  .ghead {
    gap: 8px;
    padding: 0 14px;
  }
}
@media (max-width: 480px) {
  .ghead {
    gap: 2px;
    padding: 0 8px;
  }
  .ghead__toggle {
    height: 32px;
    /* The row gap is tight here; the two bordered controls need air between them. */
    margin-left: 8px;
  }
  .ghead__toggle :deep(.segmented__btn) {
    padding: 0 7px;
  }
}
@media (max-width: 350px) {
  .ghead__refresh {
    display: none;
  }
}
</style>
