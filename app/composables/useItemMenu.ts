import { computed, ref, shallowRef } from 'vue'

/**
 * A menu of the right mouse button for a list with a selection. On one of several selected
 * items it is about all of them, as in a file manager.
 */
export function useItemMenu<T>(selectedWith: (item: T) => T[] | null) {
  const place = ref({ open: false, x: 0, y: 0 })
  const items = shallowRef<T[]>([])
  const single = computed<T | null>(() => (items.value.length === 1 ? items.value[0]! : null))

  function open(item: T, position: { x: number; y: number }): void {
    items.value = selectedWith(item) ?? [item]
    place.value = { open: true, ...position }
  }
  function close(): void {
    place.value = { ...place.value, open: false }
  }
  /** Closes the menu and does it with the items it was about. */
  function run(action: (items: T[]) => unknown): void {
    close()
    action(items.value)
  }
  /** The same, for what is only offered for one item. */
  function runOne(action: (item: T) => unknown): void {
    close()
    if (single.value) action(single.value)
  }

  return { place, items, single, open, close, run, runOne }
}
