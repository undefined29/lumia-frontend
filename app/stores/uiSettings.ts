import { defineStore } from 'pinia'
import { parseLayout } from '~/utils/galleryLayout'

const STORAGE_KEY = 'lumia_ui_settings'
/** Where the look of the gallery was before there were other settings. */
const OLD_GALLERY_KEY = 'lumia_gallery_layout'

/** A phone needs other sizes than a computer: each kind of screen has its own settings. */
export type ScreenKind = 'desktop' | 'mobile'

type Values = Record<string, unknown>

function read(key: string): Values | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null') as unknown
    return value && typeof value === 'object' ? (value as Values) : null
  } catch {
    return null
  }
}

/**
 * How the site looks for the user, by name of the setting. Values come from other versions of
 * the site as well: who uses one has to check it. See useUiSettingsSync for the account.
 */
export const useUiSettingsStore = defineStore('uiSettings', {
  state: () => ({
    values: {} as Values,
    /** Names of what has been changed here and is not in the account yet. */
    unsaved: [] as string[],
    initialized: false,
  }),

  actions: {
    init() {
      if (this.initialized || !import.meta.client) return
      this.initialized = true
      const stored = read(STORAGE_KEY)
      if (stored) {
        this.values = (stored.values ?? {}) as Values
        this.unsaved = Array.isArray(stored.unsaved) ? stored.unsaved.map(String) : []
        return
      }
      const { desktop, mobile, unsaved } = read(OLD_GALLERY_KEY) ?? {}
      for (const [kind, value] of Object.entries({ desktop, mobile })) {
        if (!value) continue
        this.values[`gallery.${kind}`] = value
        // The first version did not say what had been changed.
        const changed = Array.isArray(unsaved)
          ? unsaved.includes(kind)
          : JSON.stringify(parseLayout(value)) !== JSON.stringify(parseLayout(null))
        if (changed) this.unsaved.push(`gallery.${kind}`)
      }
      localStorage.removeItem(OLD_GALLERY_KEY)
      this.store()
    },

    change(name: string, value: unknown) {
      this.values = { ...this.values, [name]: value }
      if (!this.unsaved.includes(name)) this.unsaved = [...this.unsaved, name]
      this.store()
    },

    /** What the account has, except for what is newer here. */
    adopt(account: Values) {
      const newer = this.unsaved.flatMap((name) =>
        name in this.values ? [[name, this.values[name]]] : [],
      )
      this.values = { ...account, ...Object.fromEntries(newer) }
      this.store()
    },

    /** These values are in the account now. */
    markSaved(sent: Values) {
      // What was changed again in the meantime has its own save on the way.
      this.unsaved = this.unsaved.filter(
        (name) => !(name in sent) || this.values[name] !== sent[name],
      )
      this.store()
    },

    clear() {
      this.values = {}
      this.unsaved = []
      this.store()
    },

    store() {
      if (!import.meta.client) return
      const { values, unsaved } = this
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ values, unsaved }))
    },
  },
})
