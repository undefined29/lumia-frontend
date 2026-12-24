export enum UserPermission {
  Zero = 0,
  UploadImages = 1,
  EditOthersImageTags = 2,
  AssignOthersEpisodeScreenshots = 4,
  DeleteOthersImages = 8,
  ManageAnime = 16,
  Administrator = 1073741824,
}

export const DefaultUserPermissions = UserPermission.UploadImages

export interface UserResponseDto {
  id: string
  name: string
  username: string | null
  avatarUrl: string | null
  permissions?: number
  imagesCount?: number
  /**
   * Accent colour saved in the account, only for the current user. null: never picked.
   * Absent when the backend does not store it yet.
   */
  accentColor?: string | null
  /** How the site looks, by name of the setting. Absent when the backend does not store it. */
  uiSettings?: Record<string, unknown>
}

export interface UpdateSettingsDto {
  accentColor?: string | null
  /** Only the named settings change. */
  uiSettings?: Record<string, unknown>
}

export interface UpdatePermissionsDto {
  permissions: number
}
