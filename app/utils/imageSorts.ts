import type { ImageSortDirection, ImageSortType } from '~/types/image'

/** Orders of the gallery, as they are offered; `first` is the direction to begin with. */
export const IMAGE_SORTS: Record<ImageSortType, { icon: string; first: ImageSortDirection }> = {
  createdAt: { icon: 'calendar', first: 'desc' },
  timestampSeconds: { icon: 'clock', first: 'asc' },
  fileSize: { icon: 'weight', first: 'desc' },
  resolution: { icon: 'expand', first: 'desc' },
  random: { icon: 'shuffle', first: 'desc' },
}

export const BASIC_SORTS: readonly ImageSortType[] = ['createdAt', 'timestampSeconds']
export const ALL_SORTS = Object.keys(IMAGE_SORTS) as ImageSortType[]
