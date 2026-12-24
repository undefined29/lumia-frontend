export interface CharacterResponseDto {
  id: string
  tagId: number | null
  tag: string | null
  /** Colour of the character's tag, null for the category's. Older backends do not send it. */
  colorOverride?: string | null
  displayName: string
  coverImageId: string | null
  imagesCount: number
}

export interface CharacterListQuery {
  name?: string
  lastSeenId?: string
  limit?: number
}

export interface UpdateCharacterDto {
  name?: string
  imageId?: string
}
