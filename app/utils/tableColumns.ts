/** A column of <LTable>. What the user changes about it is stored apart, see useTableColumns. */
export interface TableColumnDef {
  key: string
  label: string
  /** Width in px. Without one the column shares the room that the others leave. */
  width?: number
  /** Its part of that room; 1 by default. */
  grow?: number
  /** It gets no narrower than this. */
  min?: number
  /** grid track on a phone; without one it is not shown there. */
  narrow?: string
  sortable?: boolean
  /** Not shown at first. */
  hidden?: boolean
  /** Cannot be hidden: it says what the row is. */
  required?: boolean
}

export interface TableSetting {
  order: string[]
  /** Only what differs from the start. */
  shown: Record<string, boolean>
  widths: Record<string, number>
}

export const MIN_COLUMN = 48
const MAX_COLUMN = 4000

function record(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {}
}
export function parseTableSetting(raw: unknown): TableSetting {
  const from = record(raw)
  return {
    order: Array.isArray(from.order) ? from.order.filter((key) => typeof key === 'string') : [],
    shown: Object.fromEntries(
      Object.entries(record(from.shown)).filter(
        (entry): entry is [string, boolean] => typeof entry[1] === 'boolean',
      ),
    ),
    widths: Object.fromEntries(
      Object.entries(record(from.widths)).filter(
        (entry): entry is [string, number] =>
          typeof entry[1] === 'number' && entry[1] >= MIN_COLUMN && entry[1] <= MAX_COLUMN,
      ),
    ),
  }
}

/** The columns in the user's order. One that is new since then goes where it is at first. */
export function orderColumns(defs: readonly TableColumnDef[], order: readonly string[]) {
  const result = order.flatMap((key) => defs.find((def) => def.key === key) ?? [])
  defs.forEach((def, i) => {
    if (result.includes(def)) return
    const before = i > 0 ? result.indexOf(defs[i - 1]!) : -1
    result.splice(before + 1, 0, def)
  })
  return result
}

/**
 * Widths after the right edge of column `index` has been dragged by `delta` px. What the
 * flexible columns cannot give (`spare`) comes from the other columns, from the right first.
 */
export function resizeColumns(
  widths: readonly number[],
  mins: readonly number[],
  flexible: readonly boolean[],
  index: number,
  delta: number,
  spare: number,
): number[] {
  const result = [...widths]
  const wanted = Math.max(widths[index]! + delta, mins[index]!)
  let missing = Math.max(wanted - widths[index]! - spare, 0)
  const others = [
    ...[...widths.keys()].filter((i) => i > index),
    ...[...widths.keys()].filter((i) => i < index).reverse(),
  ]
  for (const i of others) {
    if (flexible[i] || missing <= 0) continue
    const given = Math.min(missing, Math.max(result[i]! - mins[i]!, 0))
    result[i]! -= given
    missing -= given
  }
  result[index] = Math.max(wanted - missing, mins[index]!)
  return result
}
