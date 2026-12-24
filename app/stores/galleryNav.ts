import { defineStore } from 'pinia'
import { markRaw } from 'vue'
import type { GalleryQuery, ImageResponseDto } from '~/types/image'

const STORAGE_KEY = 'lumia_gallery_nav'

/** The gallery's default order: what "next" means for an image opened from a direct link. */
export const DEFAULT_NAV_QUERY: GalleryQuery = { sortType: 'createdAt', sortDirection: 'desc' }

interface PersistedNav {
  query: GalleryQuery
  ids: string[]
  reachedStart: boolean
  reachedEnd: boolean
}

/**
 * The ordered list of images the user is browsing, so the image page can step to the
 * previous / next one without a request per step (the backend's search tier allows
 * 30 requests per 10 s). The gallery publishes its query and loaded ids here; the image
 * page extends the list page by page at either edge through the same keyset endpoint.
 *
 * Ids and flags survive a reload (sessionStorage); image DTOs are an in-memory cache only.
 */
export const useGalleryNavStore = defineStore('galleryNav', {
  state: () => ({
    query: { ...DEFAULT_NAV_QUERY } as GalleryQuery,
    ids: [] as string[],
    reachedStart: false,
    reachedEnd: false,
    // markRaw: thousands of DTOs need no deep reactivity.
    dtos: markRaw(new Map<string, ImageResponseDto>()),
    restored: false,
    /** For coming back to the gallery: how it was left, and the image last looked at. */
    left: null as {
      total: number
      scrollTop: number
      uploads: number
      retagged: readonly string[]
    } | null,
    returnTo: null as string | null,
    /** The gallery's list, while stepping through the frames of an episode instead. */
    galleryList: null as (PersistedNav & { imageId: string }) | null,
  }),

  actions: {
    restore() {
      if (this.restored || !import.meta.client) return
      this.restored = true
      try {
        const raw = sessionStorage.getItem(STORAGE_KEY)
        if (!raw) return
        const saved = JSON.parse(raw) as PersistedNav
        if (!Array.isArray(saved.ids)) return
        this.query = saved.query ?? { ...DEFAULT_NAV_QUERY }
        this.ids = saved.ids
        this.reachedStart = !!saved.reachedStart
        this.reachedEnd = !!saved.reachedEnd
      } catch {}
    },

    persist() {
      if (!import.meta.client) return
      const data: PersistedNav = {
        query: this.query,
        ids: this.ids,
        reachedStart: this.reachedStart,
        reachedEnd: this.reachedEnd,
      }
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data))
      } catch {}
    },

    /** Called by the gallery whenever its query or loaded list changes. */
    setFromGallery(query: GalleryQuery, items: ImageResponseDto[], reachedEnd: boolean) {
      this.restored = true
      this.galleryList = null
      this.query = { ...query }
      this.ids = items.map((img) => img.id)
      this.reachedStart = true
      this.reachedEnd = reachedEnd
      for (const img of items) this.dtos.set(img.id, img)
      this.persist()
    },

    /**
     * What the gallery shows when one comes back to it from an image: the list as it was, with
     * what has changed since. null when this is another visit or another list.
     */
    comeBack(query: GalleryQuery) {
      const { left, galleryList } = this
      let { returnTo } = this
      this.returnTo = null
      if (galleryList && returnTo) {
        const { imageId, ...list } = galleryList
        Object.assign(this, list)
        returnTo = imageId
      }
      this.galleryList = null
      if (!left || !returnTo || !this.reachedStart) return null
      if (JSON.stringify(query) !== JSON.stringify(this.query)) return null
      const items = this.ids.flatMap((id) => this.dtos.get(id) ?? [])
      if (!items.length || items.length !== this.ids.length) return null
      return { ...left, items, ended: this.reachedEnd, imageId: returnTo }
    },

    /** Step through this whole list from now on; the gallery's own waits for the way back. */
    stepThrough(query: GalleryQuery, ids: string[], fromId: string) {
      const { reachedStart, reachedEnd } = this
      this.galleryList ??= {
        query: this.query,
        ids: this.ids,
        reachedStart,
        reachedEnd,
        imageId: fromId,
      }
      this.query = query
      this.ids = ids
      this.reachedStart = true
      this.reachedEnd = true
      this.persist()
    },

    /** Start a fresh context around one image (opened from a link, not from the gallery). */
    resetAround(id: string) {
      this.query = { ...DEFAULT_NAV_QUERY }
      this.ids = [id]
      this.reachedStart = false
      this.reachedEnd = false
      this.persist()
    },

    append(items: ImageResponseDto[], reachedEnd: boolean) {
      const known = new Set(this.ids)
      const fresh = items.filter((img) => !known.has(img.id))
      for (const img of items) this.dtos.set(img.id, img)
      this.ids = [...this.ids, ...fresh.map((img) => img.id)]
      this.reachedEnd = reachedEnd
      this.persist()
    },

    /** `items` arrive nearest-first (reverse order), as the reversed keyset query returns them. */
    prepend(items: ImageResponseDto[], reachedStart: boolean) {
      const known = new Set(this.ids)
      const fresh = items.filter((img) => !known.has(img.id)).reverse()
      for (const img of items) this.dtos.set(img.id, img)
      this.ids = [...fresh.map((img) => img.id), ...this.ids]
      this.reachedStart = reachedStart
      this.persist()
    },

    cache(dto: ImageResponseDto) {
      this.dtos.set(dto.id, dto)
    },

    patch(id: string, changes: Partial<ImageResponseDto>) {
      const dto = this.dtos.get(id)
      if (dto) this.dtos.set(id, { ...dto, ...changes })
    },

    remove(id: string) {
      this.dtos.delete(id)
      if (this.galleryList) {
        this.galleryList.ids = this.galleryList.ids.filter((x) => x !== id)
      }
      if (!this.ids.includes(id)) return
      this.ids = this.ids.filter((x) => x !== id)
      this.persist()
    },
  },
})
