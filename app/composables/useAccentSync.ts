import { watch } from 'vue'
import { useAccentStore, DEFAULT_ACCENT } from '~/stores/accent'
import type { UserResponseDto } from '~/types/user'

const SAVE_DELAY_MS = 600

/** Whether the backend stores the colour: an older one does not send the field at all. */
function storesAccent(user: UserResponseDto | null | undefined): user is UserResponseDto {
  return !!user && user.accentColor !== undefined
}

/**
 * Keeps the accent colour in the user's account, so that it is the same on every device.
 * The copy in localStorage only paints the page before the account has loaded, and holds a
 * new colour until it has been saved.
 *
 * Call once, from a plugin.
 */
export function useAccentSync(): void {
  const accent = useAccentStore()
  const userStore = useUserStore()
  const toasts = useToasts()
  const nuxtApp = useNuxtApp()
  const { api } = useApi()

  let timer: ReturnType<typeof setTimeout> | undefined

  // The colour picker reports every step of a drag: save once it has settled.
  function scheduleSave(pickedNow: boolean): void {
    clearTimeout(timer)
    timer = setTimeout(() => void save(pickedNow), SAVE_DELAY_MS)
  }

  async function save(pickedNow: boolean): Promise<void> {
    const color = accent.color
    try {
      await api.updateSettings({ accentColor: color })
    } catch (error: unknown) {
      // It stays marked as not saved, so the next start tries again. useApi already
      // reports rate limits.
      if (pickedNow && (error as { status?: number }).status !== 429) {
        toasts.push(nuxtApp.$i18n.t('settings.accentSaveFailed'), { tone: 'warn' })
      }
      return
    }
    // Picked again during the request: that colour has its own save on the way.
    if (accent.color !== color) return
    accent.adopt(color)
    if (userStore.currentUser) {
      userStore.setCurrentUser({ ...userStore.currentUser, accentColor: color })
    }
  }

  watch(
    () => userStore.currentUser,
    (user, previous) => {
      if (!user) {
        // Signed out: the colour belongs to the account, not to the device.
        if (storesAccent(previous)) accent.adopt(null)
        return
      }
      if (!storesAccent(user)) return
      // A colour from before accounts stored it moves to the account, unless it has one.
      const fromBefore =
        accent.saved === null && !user.accentColor && accent.color !== DEFAULT_ACCENT
      if (accent.saved === false || fromBefore) scheduleSave(false)
      else accent.adopt(user.accentColor ?? null)
    },
    { immediate: true },
  )

  watch(
    () => accent.color,
    () => {
      if (accent.saved === false && storesAccent(userStore.currentUser)) scheduleSave(true)
    },
  )
}
