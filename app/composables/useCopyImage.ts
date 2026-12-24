import type { ImageView } from '~/types/view'

/** The clipboard takes images as PNG only. */
async function toPng(blob: Blob, format: string): Promise<Blob> {
  if (format === 'png') return new Blob([blob], { type: 'image/png' })
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
  bitmap.close()
  return new Promise((resolve, reject) => {
    canvas.toBlob((png) => (png ? resolve(png) : reject(new Error('No PNG'))), 'image/png')
  })
}

/** Puts the original of an image into the clipboard, to paste it into a chat or an editor. */
export function useCopyImage() {
  const { t } = useI18n()
  const toasts = useToasts()
  const { read } = useDownload()
  let copying = false

  async function copyImage(image: ImageView): Promise<void> {
    if (copying) return
    copying = true
    const progress = toasts.push(t('image.copying'), { ttl: 0 })
    try {
      const png = read(image.url).then((blob) => toPng(blob, image.format))
      // The error comes from write(); without this it would be reported twice.
      png.catch(() => {})
      // Written at once, with the image to follow: Safari allows it only right after the click.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
      toasts.push(t('image.imageCopied'), { tone: 'success' })
    } catch {
      toasts.push(t('image.imageNotCopied'), { tone: 'error' })
    } finally {
      toasts.dismiss(progress)
      copying = false
    }
  }

  return { copyImage }
}
