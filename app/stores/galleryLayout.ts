import { defineStore } from 'pinia'

export const GALLERY_VIEWS = ['masonry', 'uniform', 'table'] as const
export type GalleryView = (typeof GALLERY_VIEWS)[number]

/** Width to height of the tiles in the even grid. */
export const TILE_SHAPES = { square: 1, portrait: 3 / 4, landscape: 4 / 3, wide: 16 / 9 } as const
export type TileShape = keyof typeof TILE_SHAPES

export const LABEL_MODES = ['hover', 'always', 'never'] as const
export type LabelMode = (typeof LABEL_MODES)[number]

/** Columns of the table that can be hidden, in their order. */
export const TABLE_COLUMNS = [
  'series',
  'tags',
  'date',
  'timecode',
  'dimensions',
  'fileSize',
  'format',
  'type',
] as const
export type TableColumn = (typeof TABLE_COLUMNS)[number]

export interface GalleryLayout {
  view: GalleryView
  /**
   * Width of a column in px, for each of the two grids; null for the default. The gallery
   * makes as many columns as come closest to it, so that another window gets another number.
   */
  masonryWidth: number | null
  uniformWidth: number | null
  gap: number
  shape: TileShape
  labels: LabelMode
  rowHeight: number
  columns: TableColumn[]
}

export const DEFAULT_LAYOUT: Readonly<GalleryLayout> = {
  view: 'masonry',
  masonryWidth: null,
  uniformWidth: null,
  gap: 12,
  shape: 'square',
  labels: 'hover',
  rowHeight: 64,
  columns: ['series', 'date', 'dimensions', 'fileSize', 'type'],
}

export const LAYOUT_LIMITS = {
  width: { min: 80, max: 2400 },
  gap: { min: 0, max: 32 },
  rowHeight: { min: 40, max: 160 },
} as const

/** A phone needs other sizes than a computer: each kind of screen has its own layout. */
export const SCREEN_KINDS = ['desktop', 'mobile'] as const
export type ScreenKind = (typeof SCREEN_KINDS)[number]

const STORAGE_KEY = 'lumia_gallery_layout'

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return allowed.find((item) => item === value)
}
function within(value: unknown, { min, max }: { min: number; max: number }): number | undefined {
  return typeof value === 'number' && value >= min && value <= max ? value : undefined
}

/** What is stored may be from another version: take what is valid, defaults for the rest. */
export function parseLayout(raw: unknown): GalleryLayout {
  const from = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    view: oneOf(from.view, GALLERY_VIEWS) ?? DEFAULT_LAYOUT.view,
    masonryWidth: within(from.masonryWidth, LAYOUT_LIMITS.width) ?? null,
    uniformWidth: within(from.uniformWidth, LAYOUT_LIMITS.width) ?? null,
    gap: within(from.gap, LAYOUT_LIMITS.gap) ?? DEFAULT_LAYOUT.gap,
    shape: oneOf(from.shape, Object.keys(TILE_SHAPES) as TileShape[]) ?? DEFAULT_LAYOUT.shape,
    labels: oneOf(from.labels, LABEL_MODES) ?? DEFAULT_LAYOUT.labels,
    rowHeight: within(from.rowHeight, LAYOUT_LIMITS.rowHeight) ?? DEFAULT_LAYOUT.rowHeight,
    columns: Array.isArray(from.columns)
      ? TABLE_COLUMNS.filter((column) => (from.columns as unknown[]).includes(column))
      : [...DEFAULT_LAYOUT.columns],
  }
}

function isDefault(layout: GalleryLayout): boolean {
  return JSON.stringify(layout) === JSON.stringify(parseLayout(null))
}

export const useGalleryLayoutStore = defineStore('galleryLayout', {
  state: () => ({
    desktop: parseLayout(null),
    mobile: parseLayout(null),
    /** Changed here, and not in the user's account yet. See useLayoutSync. */
    unsaved: [] as ScreenKind[],
    initialized: false,
  }),

  actions: {
    init() {
      if (this.initialized || !import.meta.client) return
      this.initialized = true
      try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<
          string,
          unknown
        >
        this.desktop = parseLayout(stored.desktop)
        this.mobile = parseLayout(stored.mobile)
        // From before accounts kept it: what was changed here should get there.
        const { unsaved } = stored
        this.unsaved = SCREEN_KINDS.filter((kind) =>
          Array.isArray(unsaved) ? unsaved.includes(kind) : !isDefault(this[kind]),
        )
      } catch {
        // Not our JSON: the defaults stay.
      }
    },

    change(kind: ScreenKind, changes: Partial<GalleryLayout>) {
      this[kind] = { ...this[kind], ...changes }
      if (!this.unsaved.includes(kind)) this.unsaved = [...this.unsaved, kind]
      this.store()
    },

    /** The layout that the account has; null for the default. */
    adopt(kind: ScreenKind, raw: unknown) {
      this[kind] = parseLayout(raw)
      this.unsaved = this.unsaved.filter((other) => other !== kind)
      this.store()
    },

    store() {
      if (!import.meta.client) return
      const { desktop, mobile, unsaved } = this
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ desktop, mobile, unsaved }))
    },
  },
})
