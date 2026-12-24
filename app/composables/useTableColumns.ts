import { computed, type Ref } from 'vue'
import { orderColumns, parseTableSetting, type TableColumnDef } from '~/utils/tableColumns'

/** The columns of a table as the user has arranged them; kept under the name of the table. */
export function useTableColumns(name: string, defs: Ref<readonly TableColumnDef[]>) {
  const { value: setting, change } = useScreenSetting(`table.${name}`, parseTableSetting)

  const ordered = computed(() => orderColumns(defs.value, setting.value.order))
  function isShown(def: TableColumnDef): boolean {
    return !!def.required || (setting.value.shown[def.key] ?? !def.hidden)
  }

  function toggle(def: TableColumnDef): void {
    if (def.required) return
    change({ shown: { ...setting.value.shown, [def.key]: !isShown(def) } })
  }
  /** Puts a column before another one, or at the end. */
  function move(key: string, before: string | null): void {
    if (key === before) return
    const order = ordered.value.map((def) => def.key).filter((other) => other !== key)
    order.splice(before === null ? order.length : order.indexOf(before), 0, key)
    change({ order })
  }
  function setWidths(widths: Record<string, number>): void {
    const rounded = Object.entries(widths).map(([key, width]) => [key, Math.round(width)])
    change({ widths: { ...setting.value.widths, ...Object.fromEntries(rounded) } })
  }
  function reset(): void {
    change(parseTableSetting(null))
  }

  return { setting, ordered, isShown, toggle, move, setWidths, reset }
}
