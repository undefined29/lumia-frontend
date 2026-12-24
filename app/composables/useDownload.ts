import { downloadZip } from 'client-zip'
import type { ImageView } from '~/types/view'
import { formatBytes } from '~/utils/format'

/** Files read ahead of the one that is being packed. */
const AHEAD = 4
/** An archive is put together in memory: larger downloads are split into several. */
const MAX_ZIP_BYTES = 500 * 1024 * 1024

// Whether /download/ works: a Pages Function, which a local dev server does not have.
let routeWorks = true

function fileName(image: ImageView): string {
  return `lumia-${image.id}.${image.format}`
}

function saveFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  // The browser may still be reading it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function splitBySize(images: ImageView[]): ImageView[][] {
  const parts: ImageView[][] = [[]]
  let size = 0
  for (const image of images) {
    if (size && size + image.fileSize > MAX_ZIP_BYTES) {
      parts.push([])
      size = 0
    }
    parts[parts.length - 1]!.push(image)
    size += image.fileSize
  }
  return parts
}

/** Saves the originals of images: one as a file, several as a ZIP archive. */
export function useDownload() {
  const { t, locale } = useI18n()
  const toasts = useToasts()
  const config = useRuntimeConfig()
  const cdnBase = (config.public.baseCdnUrl as string).replace(/\/$/, '')
  // Shared: it goes on when the page is left.
  const downloading = useState<boolean>('downloading', () => false)

  /** The CDN lets no script read its files: they come through functions/download. */
  async function read(url: string, signal?: AbortSignal): Promise<Blob> {
    if (routeWorks && cdnBase && url.startsWith(`${cdnBase}/`)) {
      const res = await fetch(`/download/${url.slice(cdnBase.length + 1)}`, { signal })
      // Without the function the site answers with its own page.
      routeWorks = !res.headers.get('Content-Type')?.startsWith('text/html')
      if (res.ok && routeWorks) return res.blob()
    }
    const res = await fetch(url, { signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.blob()
  }

  async function saveArchives(images: ImageView[]): Promise<ImageView[]> {
    const failed: ImageView[] = []
    const abort = new AbortController()
    const size = formatBytes(
      images.reduce((sum, image) => sum + image.fileSize, 0),
      locale.value,
    )
    let done = 0
    const label = (): string => t('download.progress', { done, total: images.length, size })
    const toast = toasts.push(label(), {
      ttl: 0,
      action: { label: t('common.cancel'), run: () => abort.abort() },
    })

    async function* files(part: ImageView[]) {
      const started: { image: ImageView; blob: Promise<Blob | null> }[] = []
      const rest = [...part]
      while (rest.length || started.length) {
        while (rest.length && started.length < AHEAD) {
          const image = rest.shift()!
          started.push({ image, blob: read(image.url, abort.signal).catch(() => null) })
        }
        const { image, blob } = started.shift()!
        const input = await blob
        abort.signal.throwIfAborted()
        toasts.update(toast, (done++, label()))
        if (input) yield { name: fileName(image), lastModified: new Date(image.createdAt), input }
        else failed.push(image)
      }
    }

    try {
      const day = new Date().toISOString().slice(0, 10)
      const parts = splitBySize(images)
      for (const [index, part] of parts.entries()) {
        const archive = await downloadZip(files(part)).blob()
        const number = parts.length > 1 ? `-${index + 1}` : ''
        if (part.some((image) => !failed.includes(image))) {
          saveFile(archive, `lumia-${day}${number}.zip`)
        }
      }
    } catch (error: unknown) {
      if (!abort.signal.aborted) throw error
    } finally {
      toasts.dismiss(toast)
    }
    return failed
  }

  /** Returns the images that could not be read. */
  async function download(images: ImageView[]): Promise<ImageView[]> {
    if (downloading.value || !images.length) return []
    downloading.value = true
    try {
      if (images.length > 1) {
        const failed = await saveArchives(images)
        if (failed.length) {
          toasts.push(t('download.failed', { n: failed.length }), { tone: 'error' })
        }
        return failed
      }
      const image = images[0]!
      saveFile(await read(image.url), fileName(image))
      return []
    } catch {
      return images
    } finally {
      downloading.value = false
    }
  }

  return { downloading, download, read }
}
