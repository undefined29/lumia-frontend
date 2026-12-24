import type { CharacterResponseDto } from '~/types/character'

const API_PAGE_SIZE = 50
const MAX_AGE_MS = 5 * 60_000

let loaded: { at: number; all: Promise<CharacterResponseDto[]> } | null = null

function plain(text: string): string {
  return text
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[_\s-]+/g, ' ')
}

/**
 * Finds characters by any part of their name or tag.
 *
 * The backend only compares whole names for similarity: "алиса" does not find "Алиса
 * Михайловна Кудзё". So all characters are loaded once, without pictures, and searched here.
 * The similarity helps when nothing matches, with typing errors.
 */
export function useCharacterSearch() {
  const { api } = useApi()

  async function loadAll(): Promise<CharacterResponseDto[]> {
    const all: CharacterResponseDto[] = []
    for (;;) {
      const page = await api.listCharacters({
        limit: API_PAGE_SIZE,
        ...(all.length ? { lastSeenId: all[all.length - 1]!.id } : {}),
      })
      all.push(...page)
      if (page.length < API_PAGE_SIZE) return all
    }
  }

  /** Load them ahead of the first search, for example when the field gets the focus. */
  function preload(): Promise<CharacterResponseDto[]> {
    if (!loaded || Date.now() - loaded.at > MAX_AGE_MS) {
      const all = loadAll()
      loaded = { at: Date.now(), all }
      all.catch(forget)
    }
    return loaded.all
  }

  /** After names or tags have changed. */
  function forget(): void {
    loaded = null
  }

  /** Most used characters first. */
  async function find(query: string): Promise<CharacterResponseDto[]> {
    const words = plain(query).split(' ').filter(Boolean)
    const all = await preload().catch(() => [])
    const matches = all.filter((character) => {
      const text = plain(`${character.displayName} ${character.tag ?? ''}`)
      return words.every((word) => text.includes(word))
    })
    return matches.length ? matches : api.listCharacters({ name: query, limit: API_PAGE_SIZE })
  }

  return { preload, forget, find }
}
