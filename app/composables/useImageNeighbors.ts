import { computed, watch, type Ref } from 'vue'
import type { GalleryQuery, ImageSortDirection } from '~/types/image'

/** Fetch the next page this many steps before reaching the edge of the known list. */
const PREFETCH_DISTANCE = 5
const PAGE_SIZE = 50

/**
 * Previous / next image for the image page, in the order of the gallery the user came
 * from (filters and sort included), or the default gallery order for a direct link.
 *
 * Neighbors come from the gallery's already-loaded list; near either edge the list is
 * extended with one keyset request of PAGE_SIZE images, so stepping through images costs
 * one search request per ~50 steps instead of one per step.
 */
export function useImageNeighbors(id: Ref<string>, ready: Ref<boolean>) {
  const nav = useGalleryNavStore()
  const { api } = useApi()
  nav.restore()

  let loadingForward = false
  let loadingBackward = false

  const index = computed(() => nav.ids.indexOf(id.value))
  const prevId = computed(() => (index.value > 0 ? nav.ids[index.value - 1]! : null))
  const nextId = computed(() =>
    index.value >= 0 && index.value < nav.ids.length - 1 ? nav.ids[index.value + 1]! : null,
  )

  function baseQuery(direction?: ImageSortDirection): GalleryQuery {
    return { ...nav.query, ...(direction ? { sortDirection: direction } : {}), limit: PAGE_SIZE }
  }

  async function loadForward(): Promise<void> {
    if (loadingForward || nav.reachedEnd || !nav.ids.length) return
    loadingForward = true
    try {
      const lastSeenId = nav.ids[nav.ids.length - 1]!
      const res = await api.gallery({ ...baseQuery(), lastSeenId })
      nav.append(res.images, res.images.length < PAGE_SIZE)
    } catch {
      // Navigation simply stops at the known edge; the next step will retry.
    } finally {
      loadingForward = false
    }
  }

  async function loadBackward(): Promise<void> {
    if (loadingBackward || nav.reachedStart || !nav.ids.length) return
    // By timecode, size and so on the backend sorts NULLs last both ways, so a reversed
    // keyset query is not a mirror image of the forward one. This only matters for
    // contexts that do not start at the top of the list, and those always use the
    // default (createdAt) order, but stay safe if that ever changes.
    if (nav.query.sortType && !['createdAt', 'random'].includes(nav.query.sortType)) {
      nav.prepend([], true)
      return
    }
    loadingBackward = true
    try {
      const reversed: ImageSortDirection = nav.query.sortDirection === 'asc' ? 'desc' : 'asc'
      const res = await api.gallery({ ...baseQuery(reversed), lastSeenId: nav.ids[0]! })
      nav.prepend(res.images, res.images.length < PAGE_SIZE)
    } catch {
    } finally {
      loadingBackward = false
    }
  }

  // `ready`: only once the image itself has loaded. A bad or deleted id must not become a
  // keyset cursor (the backend casts it to bigint and fails).
  watch(
    [id, ready, () => nav.ids.length],
    () => {
      if (!id.value || !ready.value) return
      if (index.value === -1) nav.resetAround(id.value)
      const i = nav.ids.indexOf(id.value)
      if (nav.ids.length - 1 - i <= PREFETCH_DISTANCE) void loadForward()
      if (i <= PREFETCH_DISTANCE) void loadBackward()
    },
    { immediate: true },
  )

  return { prevId, nextId }
}
