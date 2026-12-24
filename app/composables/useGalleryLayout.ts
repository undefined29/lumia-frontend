import { computed } from 'vue'
import { DEFAULT_LAYOUT, useGalleryLayoutStore, type GalleryLayout } from '~/stores/galleryLayout'

/** How the gallery looks on this kind of screen. */
export function useGalleryLayout() {
  const store = useGalleryLayoutStore()
  store.init()
  const { isMobile } = useBreakpoint()

  const kind = computed(() => (isMobile.value ? 'mobile' : 'desktop'))
  const layout = computed<GalleryLayout>(() => store[kind.value])

  function change(changes: Partial<GalleryLayout>): void {
    store.change(kind.value, changes)
  }
  /** Everything but the view itself. */
  function reset(): void {
    change({ ...DEFAULT_LAYOUT, columns: [...DEFAULT_LAYOUT.columns], view: layout.value.view })
  }

  return { layout, change, reset }
}
