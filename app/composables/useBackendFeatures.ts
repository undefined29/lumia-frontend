import { computed } from 'vue'

/**
 * What the backend can do. The site is deployed before it: what needs a newer backend shows
 * up by itself once that is there.
 */
export function useBackendFeatures() {
  const userStore = useUserStore()

  /**
   * Settings of the site in the account, more ways to sort, deleting tags, detecting tags
   * anew and more for anime all came with one update, which also added this field.
   */
  const accountSettings = computed(() => userStore.currentUser?.uiSettings !== undefined)

  return {
    accountSettings,
    moreSorts: accountSettings,
    deleteTags: accountSettings,
    retag: accountSettings,
    /** Status and dates of a season, moving seasons and episodes, deleting with contents. */
    animeEditing: accountSettings,
  }
}
