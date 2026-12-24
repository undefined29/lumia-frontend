import { parseLayout } from '~/utils/galleryLayout'

/** How the gallery looks on this kind of screen. */
export function useGalleryLayout() {
  const { value: layout, change } = useScreenSetting('gallery', parseLayout)

  /** Everything but the view itself. */
  function reset(): void {
    change({ ...parseLayout(null), view: layout.value.view })
  }

  return { layout, change, reset }
}
