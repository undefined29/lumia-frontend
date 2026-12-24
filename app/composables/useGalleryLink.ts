import type { RouteLocationRaw } from 'vue-router'

/** Links to the gallery that show only certain images. */
export function useGalleryLink() {
  const localePath = useLocalePath()

  function toTag(name: string): RouteLocationRaw {
    return { path: localePath('/'), query: { tags: name } }
  }
  function toCharacter(character: { tagName: string; displayName: string }): RouteLocationRaw {
    return {
      path: localePath('/'),
      query: { characterTag: character.tagName, characterLabel: character.displayName },
    }
  }
  function toSeries(series: { id: string; title: string }): RouteLocationRaw {
    return { path: localePath('/'), query: { seriesId: series.id, seriesTitle: series.title } }
  }

  return { toTag, toCharacter, toSeries }
}
