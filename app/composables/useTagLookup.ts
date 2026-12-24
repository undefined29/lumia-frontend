import type { TagResponseDto } from '~/types/tag'

const PAGE_SIZE = 100

/** Finds a tag by its exact name. Images only carry names, changing a tag takes its id. */
export function useTagLookup() {
  const { api } = useApi()

  async function findTag(name: string): Promise<TagResponseDto | null> {
    let lastSeenId: number | undefined
    for (;;) {
      // Every tag that contains the name, most used first.
      const page = await api.listTags({ search: name, limit: PAGE_SIZE, lastSeenId })
      const match = page.find((tag) => tag.name === name)
      if (match) return match
      if (page.length < PAGE_SIZE) return null
      lastSeenId = page[page.length - 1]!.id
    }
  }

  return { findTag }
}
