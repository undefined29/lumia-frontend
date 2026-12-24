import { watch } from 'vue'

const SAVE_DELAY_MS = 1000

/**
 * Keeps the look of the site in the user's account. The copy in localStorage holds a change
 * until it has been saved, and is all there is with a backend that does not store settings.
 *
 * Call once, from a plugin.
 */
export function useUiSettingsSync(): void {
  const settings = useUiSettingsStore()
  const userStore = useUserStore()
  const { api } = useApi()

  let timer: ReturnType<typeof setTimeout> | undefined

  // A slider reports every step: save once it has settled.
  function scheduleSave(): void {
    clearTimeout(timer)
    timer = setTimeout(() => void save(), SAVE_DELAY_MS)
  }

  async function save(): Promise<void> {
    if (!settings.unsaved.length || !userStore.currentUser) return
    const sent = Object.fromEntries(settings.unsaved.map((name) => [name, settings.values[name]]))
    try {
      await api.updateSettings({ uiSettings: sent })
    } catch {
      // Still marked as not saved: the next change or the next start tries again.
      return
    }
    settings.markSaved(sent)
    const user = userStore.currentUser
    if (user) userStore.setCurrentUser({ ...user, uiSettings: { ...user.uiSettings, ...sent } })
  }

  watch(
    () => userStore.currentUser,
    (user, previous) => {
      if (!user) {
        clearTimeout(timer)
        // Signed out: the look belongs to the account, not to the device.
        if (previous?.uiSettings) settings.clear()
        return
      }
      if (!user.uiSettings) return
      settings.adopt(user.uiSettings)
      if (settings.unsaved.length) scheduleSave()
    },
    { immediate: true },
  )

  watch(
    () => settings.values,
    () => {
      if (settings.unsaved.length && userStore.currentUser?.uiSettings) scheduleSave()
    },
  )
}
