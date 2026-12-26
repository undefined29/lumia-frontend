/** Puts texts and addresses of pages of this site into the clipboard. */
export function useCopyLink() {
  const { t } = useI18n()
  const toasts = useToasts()

  async function put(text: string, done: string, failed: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text)
      toasts.push(done, { tone: 'success' })
    } catch {
      toasts.push(failed, { tone: 'error' })
    }
  }
  /** The full address of a page, for its path. */
  const copyLink = (path: string): Promise<void> =>
    put(location.origin + path, t('image.linkCopied'), t('image.linkNotCopied'))
  const copyText = (text: string): Promise<void> =>
    put(text, t('common.copied'), t('common.notCopied'))

  return { copyLink, copyText }
}
