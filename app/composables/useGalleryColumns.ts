import { computed } from 'vue'
import type { ImageSortType } from '~/types/image'
import { COLUMN_SORTS, TABLE_COLUMNS, type TableColumn } from '~/utils/galleryLayout'
import type { TableColumnDef } from '~/utils/tableColumns'

const COLUMNS: Record<TableColumn, Partial<TableColumnDef>> = {
  series: { grow: 1.1, min: 90 },
  tags: { width: 56, hidden: true },
  date: { width: 112 },
  timecode: { width: 84, hidden: true },
  dimensions: { width: 104 },
  fileSize: { width: 84 },
  format: { width: 64, hidden: true },
  type: { width: 88 },
}

/** The columns of the gallery's table; `sortable` is what the server can sort by. */
export function useGalleryColumns(sortable: () => readonly ImageSortType[] = () => []) {
  const { t } = useI18n()
  return computed<TableColumnDef[]>(() => [
    {
      key: 'image',
      label: t('galleryLook.image'),
      grow: 1.5,
      min: 180,
      narrow: 'minmax(0, 1fr)',
      required: true,
    },
    ...TABLE_COLUMNS.map((key) => {
      const sort = COLUMN_SORTS[key]
      return {
        key,
        label: t(`galleryLook.column.${key}`),
        sortable: !!sort && sortable().includes(sort),
        ...COLUMNS[key],
      }
    }),
  ])
}
