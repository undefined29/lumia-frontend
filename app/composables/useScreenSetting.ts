import { computed } from 'vue'

/** A setting of the site, separate for phones and computers. */
export function useScreenSetting<T extends object>(name: string, parse: (raw: unknown) => T) {
  const store = useUiSettingsStore()
  store.init()
  const { isMobile } = useBreakpoint()

  const key = computed(() => `${name}.${isMobile.value ? 'mobile' : 'desktop'}`)
  const value = computed<T>(() => parse(store.values[key.value]))

  function change(changes: Partial<T>): void {
    store.change(key.value, { ...value.value, ...changes })
  }

  return { value, change }
}
