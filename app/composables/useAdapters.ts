import { useUserStore } from '~/stores/user'
import type { AdapterContext } from '~/utils/adapters'
import {
  toAnimeView,
  toSeasonView,
  toEpisodeView,
  toCharacterView,
  toImageView,
  toUserView,
} from '~/utils/adapters'

export function useAdapters() {
  const config = useRuntimeConfig()
  const userStore = useUserStore()
  const { locale, t } = useI18n()

  const ctx = (): AdapterContext => ({
    baseCdnUrl: config.public.baseCdnUrl as string,
    useThumb: true,
    currentUserId: userStore.currentUser?.id ?? null,
    locale: locale.value,
  })

  return {
    toAnimeView: (...[series]: Parameters<typeof toAnimeView>) => toAnimeView(series, ctx()),
    toSeasonView: (...args: Parameters<typeof toSeasonView>) => {
      const view = toSeasonView(...args)
      return { ...view, title: view.ownTitle || t('library.seasonNumbered', { n: view.number }) }
    },
    toEpisodeView: (...args: Parameters<typeof toEpisodeView>) => {
      const view = toEpisodeView(...args)
      return { ...view, title: view.ownTitle || t('library.episodeNumbered', { n: view.number }) }
    },
    toCharacterView: (...[char, tag]: Parameters<typeof toCharacterView>) =>
      toCharacterView(char, tag ?? null, ctx()),
    toImageView: (...[img]: Parameters<typeof toImageView>) => toImageView(img, ctx()),
    toUserView: (...[user]: Parameters<typeof toUserView>) => toUserView(user, ctx()),
  }
}
