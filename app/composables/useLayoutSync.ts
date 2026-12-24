import { watch } from 'vue'
import { SCREEN_KINDS, useGalleryLayoutStore, type ScreenKind } from '~/stores/galleryLayout'

const SAVE_DELAY_MS = 1000

const settingName = (kind: ScreenKind): string => `gallery.${kind}`

/**
 * Keeps the look of the gallery in the user's account, separately for phones and computers.
 * The copy in localStorage holds a change until it has been saved, and is all there is with
 * a backend that does not store settings.
 *
 * Call once, from a plugin.
 */
export function useLayoutSync(): void {
  const layout = useGalleryLayoutStore()
  const userStore = useUserStore()
  const { api } = useApi()

  let timer: ReturnType<typeof setTimeout> | undefined

  // A slider reports every step: save once it has settled.
  function scheduleSave(): void {
    clearTimeout(timer)
    timer = setTimeout(() => void save(), SAVE_DELAY_MS)
  }

  async function save(): Promise<void> {
    const kinds = [...layout.unsaved]
    if (!kinds.length || !userStore.currentUser) return
    const sent = Object.fromEntries(kinds.map((kind) => [settingName(kind), layout[kind]]))
    try {
      await api.updateSettings({ uiSettings: sent })
    } catch {
      // Still marked as not saved: the next change or the next start tries again.
      return
    }
    // What was changed again during the request has its own save on the way.
    layout.unsaved = layout.unsaved.filter(
      (kind) => !kinds.includes(kind) || layout[kind] !== sent[settingName(kind)],
    )
    layout.store()
    const user = userStore.currentUser
    if (user) {
      userStore.setCurrentUser({ ...user, uiSettings: { ...user.uiSettings, ...sent } })
    }
  }

  watch(
    () => userStore.currentUser,
    (user, previous) => {
      if (!user) {
        clearTimeout(timer)
        // Signed out: the look belongs to the account, not to the device.
        if (previous?.uiSettings) for (const kind of SCREEN_KINDS) layout.adopt(kind, null)
        return
      }
      if (!user.uiSettings) return
      for (const kind of SCREEN_KINDS) {
        if (!layout.unsaved.includes(kind)) layout.adopt(kind, user.uiSettings[settingName(kind)])
      }
      if (layout.unsaved.length) scheduleSave()
    },
    { immediate: true },
  )

  watch(
    () => [layout.desktop, layout.mobile],
    () => {
      if (layout.unsaved.length && userStore.currentUser?.uiSettings) scheduleSave()
    },
  )
}
