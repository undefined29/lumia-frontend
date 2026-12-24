import { shallowReactive, watch, type Ref } from 'vue'

/**
 * Everything a list has shown so far, by id. A selection outlives the search it was made in,
 * and its items may no longer be in the list.
 */
export function useSeenItems<T>(items: Ref<T[]>, getId: (item: T) => string) {
  const seen = shallowReactive(new Map<string, T>())
  watch(
    items,
    (list) => {
      for (const item of list) seen.set(getId(item), item)
    },
    { immediate: true },
  )
  return seen
}
