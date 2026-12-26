/** Puts the full address of a page of this site into the clipboard. */
export function useCopyLink() {
  const { t } = useI18n()
  const toasts = useToasts()

  async function copyLink(path: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(location.origin + path)
      toasts.push(t('image.linkCopied'), { tone: 'success' })
    } catch {
      toasts.push(t('image.linkNotCopied'), { tone: 'error' })
    }
  }

  return { copyLink }
}
