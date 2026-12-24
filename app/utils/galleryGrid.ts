import type { GalleryLayout } from '~/stores/galleryLayout'

/** Narrower columns than this are not offered. */
const MIN_COLUMN = 104
const UNIFORM_DEFAULT = 260

export function maxColumns(total: number, gap: number): number {
  return Math.max(1, Math.floor((total + gap) / (MIN_COLUMN + gap)))
}

export function columnWidth(total: number, columns: number, gap: number): number {
  return (total - gap * (columns - 1)) / columns
}

/** Number of columns for a grid that is `total` px wide in a window `screen` px wide. */
export function columnCount(total: number, screen: number, layout: GalleryLayout): number {
  const { gap } = layout
  const uniform = layout.view === 'uniform'
  const wanted = uniform ? layout.uniformWidth : layout.masonryWidth
  if (wanted !== null) {
    const count = Math.round((total + gap) / (wanted + gap))
    return Math.min(Math.max(count, 1), maxColumns(total, gap))
  }
  if (screen < 768) return 1
  if (screen < 1024) return 2
  return uniform ? Math.max(1, Math.floor((total + gap) / (UNIFORM_DEFAULT + gap))) : 3
}
