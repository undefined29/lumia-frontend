import { ref, shallowRef, computed, watch, type Ref } from 'vue'
import type { ResourceStatus } from './useAsyncResource'

export interface InfinitePage<TItem> {
  items: TItem[]
  total?: number
}

export interface UseInfiniteListOptions<TItem> {
  fetchPage: (ctx: { lastSeenId: string | null; limit: number }) => Promise<InfinitePage<TItem>>
  getId: (item: TItem) => string
  limit?: number
  /** Page size for refresh(). The largest the API allows keeps the number of requests down. */
  refreshLimit?: number
  immediate?: boolean
  /** Start with this instead of loading the first page. */
  initial?: { items: TItem[]; total: number; ended: boolean } | null
  watch?: Array<Ref<unknown> | (() => unknown)>
}

export interface InfiniteList<TItem> {
  items: Ref<TItem[]>
  status: Ref<ResourceStatus>
  error: Ref<Error | null>
  total: Ref<number>
  hasMore: Ref<boolean>
  loadingMore: Ref<boolean>
  refreshing: Ref<boolean>
  loadMore: () => Promise<void>
  /**
   * Load what is already shown again, in place: the list stays on screen meanwhile, and stays
   * as it was when this fails (the promise rejects). `maxPages` limits how far down it goes;
   * further down the list is kept as it is.
   */
  refresh: (maxPages?: number) => Promise<void>
  /** Drop the list and start over from the first page. */
  reload: () => Promise<void>
  retry: () => Promise<void>
}

const DEFAULT_LIMIT = 60
const MAX_REFRESH_PAGES = 10

export function useInfiniteList<TItem>(
  options: UseInfiniteListOptions<TItem>,
): InfiniteList<TItem> {
  const { fetchPage, getId, limit = DEFAULT_LIMIT, immediate = true } = options
  const refreshLimit = options.refreshLimit ?? limit

  const items = shallowRef<TItem[]>([])
  const status = ref<ResourceStatus>('idle')
  const error = shallowRef<Error | null>(null)
  const total = ref(0)
  const loadingMore = ref(false)
  const refreshing = ref(false)
  const reachedEnd = ref(false)
  let inFlight = false
  let runToken = 0

  const hasMore = computed(() => !reachedEnd.value && status.value === 'success')

  async function reload(): Promise<void> {
    const token = ++runToken
    inFlight = true
    status.value = 'loading'
    error.value = null
    reachedEnd.value = false
    loadingMore.value = false
    refreshing.value = false
    try {
      const page = await fetchPage({ lastSeenId: null, limit })
      if (token !== runToken) return
      items.value = [...page.items]
      total.value = page.total ?? page.items.length
      if (page.items.length < limit) reachedEnd.value = true
      status.value = page.items.length === 0 ? 'empty' : 'success'
    } catch (err: unknown) {
      if (token !== runToken) return
      error.value = err instanceof Error ? err : new Error('Unknown error')
      status.value = 'error'
    } finally {
      if (token === runToken) inFlight = false
    }
  }

  async function refresh(maxPages = MAX_REFRESH_PAGES): Promise<void> {
    if (status.value !== 'success') return reload()

    const token = ++runToken
    inFlight = true
    loadingMore.value = false
    refreshing.value = true

    const shown = items.value
    const positions = new Map(shown.map((item, index) => [getId(item), index]))
    const fresh = new Map<string, TItem>()
    let rest: TItem[] = []
    let freshTotal: number | undefined
    let ended = false
    let met = 0
    let cursor: string | null = null

    try {
      for (let n = 1; n <= MAX_REFRESH_PAGES * 2; n++) {
        const page = await fetchPage({ lastSeenId: cursor, limit: refreshLimit })
        if (token !== runToken) return
        if (n === 1) freshTotal = page.total

        const metBefore = met
        for (const item of page.items) {
          const id = getId(item)
          if (positions.has(id) && !fresh.has(id)) met++
          fresh.set(id, item)
        }
        ended = page.items.length < refreshLimit
        if (ended || met === shown.length) break
        // A whole page past everything shown: what has not come up again is gone.
        if (metBefore > 0 && met === metBefore) break

        cursor = getId(page.items[page.items.length - 1]!)
        // Deep enough. Stop where the new pages end on a shown item: what follows it in the
        // shown list goes on from there without a gap.
        const joint = positions.get(cursor)
        if (n >= maxPages && joint !== undefined) {
          rest = shown.slice(joint + 1).filter((item) => !fresh.has(getId(item)))
          break
        }
      }

      // Something changed here meanwhile (a favourite, a deletion), and these pages may be
      // from before that.
      if (items.value !== shown) return await refresh(maxPages)

      items.value = [...fresh.values(), ...rest]
      total.value = freshTotal ?? items.value.length
      reachedEnd.value = ended || (rest.length > 0 && reachedEnd.value)
      status.value = items.value.length ? 'success' : 'empty'
    } finally {
      if (token === runToken) {
        inFlight = false
        refreshing.value = false
      }
    }
  }

  async function loadMore(): Promise<void> {
    if (inFlight || reachedEnd.value || status.value !== 'success') return
    const last = items.value[items.value.length - 1]
    const lastSeenId = last ? getId(last) : null
    if (!lastSeenId) return
    const token = runToken
    inFlight = true
    loadingMore.value = true
    try {
      const page = await fetchPage({ lastSeenId, limit })
      if (token !== runToken) return
      const seen = new Set(items.value.map(getId))
      const fresh = page.items.filter((it) => !seen.has(getId(it)))
      items.value = [...items.value, ...fresh]
      if (page.total != null) total.value = page.total
      if (page.items.length < limit || fresh.length === 0) reachedEnd.value = true
    } catch {
    } finally {
      if (token === runToken) {
        inFlight = false
        loadingMore.value = false
      }
    }
  }

  if (options.watch?.length) {
    watch(options.watch, () => void reload())
  }
  if (options.initial?.items.length) {
    items.value = options.initial.items
    total.value = options.initial.total
    reachedEnd.value = options.initial.ended
    status.value = 'success'
  } else if (immediate) void reload()

  return {
    items,
    status,
    error,
    total,
    hasMore,
    loadingMore,
    refreshing,
    loadMore,
    refresh,
    reload,
    retry: reload,
  }
}
