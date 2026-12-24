/** "Ruby, Kana, Aqua and 5 more", for a question about several items. */
export function useNameList() {
  const { t } = useI18n()
  return (names: string[], max = 5): string => {
    const shown = names.slice(0, max).join(', ')
    const rest = names.length - max
    return rest > 0 ? t('common.andMore', { names: shown, n: rest }) : shown
  }
}
