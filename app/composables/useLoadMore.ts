import { watch, onMounted, onUnmounted, nextTick, type Ref } from 'vue'

/**
 * Loads the next page of a list while the element at its end is in view, or near it as `area`
 * says. `canLoad` is false when there is no more and while a page is loading.
 */
export function useLoadMore(
  end: Ref<HTMLElement | null>,
  canLoad: () => boolean,
  loadMore: () => void,
  area?: () => IntersectionObserverInit,
): void {
  let observer: IntersectionObserver | null = null

  function observe(): void {
    observer?.disconnect()
    if (!end.value || !canLoad()) return
    observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting) && canLoad()) loadMore()
    }, area?.())
    observer.observe(end.value)
  }

  onMounted(observe)
  onUnmounted(() => observer?.disconnect())
  // Observing anew reports the current state: after a short page there may be room for another.
  watch([end, canLoad], () => void nextTick(observe))
}
