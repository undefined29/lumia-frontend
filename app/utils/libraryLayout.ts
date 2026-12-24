import { oneOf, within } from '~/utils/galleryLayout'

export const LIBRARY_VIEWS = ['cards', 'table'] as const
export type LibraryView = (typeof LIBRARY_VIEWS)[number]

/** Covers are screenshots, so the wide shape shows them whole. */
export const CARD_SHAPES = { wide: 16 / 9, poster: 2 / 3 } as const
export type CardShape = keyof typeof CARD_SHAPES

export const LIBRARY_SORTS = [
  'recent',
  'title',
  'rating',
  'year',
  'seasons',
  'episodes',
  'images',
] as const
export type LibrarySort = (typeof LIBRARY_SORTS)[number]

export interface LibraryLayout {
  view: LibraryView
  shape: CardShape
  /** Width of a card in px; null for the default. */
  cardWidth: number | null
  sort: LibrarySort
  /** The other way round than the order usually is. */
  reversed: boolean
  episodesView: LibraryView
}

export const CARD_GAP = 16
const DEFAULT_WIDTH: Record<CardShape, number> = { wide: 340, poster: 230 }

export function parseLibraryLayout(raw: unknown): LibraryLayout {
  const from = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    view: oneOf(from.view, LIBRARY_VIEWS) ?? 'cards',
    shape: oneOf(from.shape, Object.keys(CARD_SHAPES) as CardShape[]) ?? 'wide',
    cardWidth: within(from.cardWidth, { min: 80, max: 2400 }) ?? null,
    sort: oneOf(from.sort, LIBRARY_SORTS) ?? 'recent',
    reversed: from.reversed === true,
    episodesView: oneOf(from.episodesView, LIBRARY_VIEWS) ?? 'cards',
  }
}

export function maxCards(total: number): number {
  return Math.max(1, Math.floor((total + CARD_GAP) / (140 + CARD_GAP)))
}

/** Cards in a row of `total` px. */
export function cardsPerRow(total: number, layout: LibraryLayout): number {
  const fit = (width: number): number => (total + CARD_GAP) / (width + CARD_GAP)
  const count =
    layout.cardWidth === null
      ? // Two posters fit beside each other on a phone, two wide covers would be tiny.
        Math.max(Math.floor(fit(DEFAULT_WIDTH[layout.shape])), layout.shape === 'poster' ? 2 : 1)
      : Math.round(fit(layout.cardWidth))
  return Math.min(Math.max(count, 1), maxCards(total))
}

export function cardWidth(total: number, count: number): number {
  return (total - CARD_GAP * (count - 1)) / count
}
