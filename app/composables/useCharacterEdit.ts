import type { CharacterEdit, CharacterView } from '~/types/view'
import type { UpdateCharacterDto } from '~/types/character'
import type { UpdateTagDto } from '~/types/tag'

/** Saves what was changed in <CharacterEditModal>: part of it belongs to the character's tag. */
export function useCharacterEdit() {
  const { t } = useI18n()
  const { api } = useApi()
  const { forget } = useCharacterSearch()
  const toasts = useToasts()

  async function attempt(requests: Promise<unknown>[]): Promise<boolean> {
    try {
      await Promise.all(requests)
      return true
    } catch {
      toasts.push(t('errors.saveFailed'), { tone: 'error' })
      return false
    } finally {
      forget()
    }
  }

  /** Whether everything has been saved; tells the user when it has not. */
  function save(target: CharacterView, edit: CharacterEdit): Promise<boolean> {
    const character: UpdateCharacterDto = {}
    if (edit.displayName !== target.displayName) character.name = edit.displayName
    if (edit.avatar) character.imageId = edit.avatar.imageId

    const tag: UpdateTagDto = {}
    if (edit.tagName !== target.tagName) tag.name = edit.tagName
    if (edit.color !== target.color) tag.colorOverride = edit.color

    const requests: Promise<unknown>[] = []
    if (target.id && Object.keys(character).length) {
      requests.push(api.updateCharacter(target.id, character))
    }
    if (target.tagId && Object.keys(tag).length) requests.push(api.updateTag(target.tagId, tag))
    return attempt(requests)
  }

  function remove(target: CharacterView): Promise<boolean> {
    return attempt([api.deleteCharacter(target.id)])
  }

  return { save, remove }
}
