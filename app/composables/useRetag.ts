import { ref, shallowRef } from 'vue'
import type { RetagMode } from '~/types/image'

const POLL_MS = 2000
/** The server takes this many in one request. */
const CHUNK = 500
/** Give up following after this many failed looks in a row. */
const MAX_MISSES = 5

/** The images that got their tags last, for the pages to load them again. */
const retagged = shallowRef<readonly string[]>([])

function chunks(ids: string[]): string[][] {
  return Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) =>
    ids.slice(i * CHUNK, (i + 1) * CHUNK),
  )
}

/** Has the neural network detect the tags of images anew, and follows how it goes. */
export function useRetag() {
  const { t } = useI18n()
  const { api } = useApi()
  const toasts = useToasts()
  const starting = ref(false)

  /** Resolves once everything is queued; the rest goes on in the background. */
  async function start(ids: string[], mode: RetagMode): Promise<boolean> {
    const queued: string[] = []
    starting.value = true
    try {
      for (const part of chunks(ids)) {
        await api.retag(part, mode)
        queued.push(...part)
      }
    } catch {
      toasts.push(t('retag.notStarted'), { tone: 'error' })
    } finally {
      starting.value = false
    }
    if (queued.length) void follow(queued)
    return queued.length === ids.length
  }

  async function follow(ids: string[]): Promise<void> {
    const total = ids.length
    const label = (n: number): string => t('retag.progress', { n, total })
    const toast = toasts.push(label(0), { ttl: 0 })
    let pending = ids
    const failed: string[] = []
    let misses = 0

    while (pending.length) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS))
      try {
        const parts = await Promise.all(chunks(pending).map((part) => api.retagStatus(part)))
        misses = 0
        pending = parts.flatMap((part) => part.pending)
        failed.push(...parts.flatMap((part) => part.failed))
        toasts.update(toast, label(total - pending.length))
      } catch {
        if (++misses === MAX_MISSES) break
      }
    }

    toasts.dismiss(toast)
    const unknown = new Set([...pending, ...failed])
    const done = ids.filter((id) => !unknown.has(id))
    if (done.length) {
      retagged.value = done
      toasts.push(t('retag.done', { n: done.length }), { tone: 'success' })
    }
    if (failed.length)
      toasts.push(t('retag.failed', { n: failed.length, total }), { tone: 'error' })
    if (pending.length) toasts.push(t('retag.lost'), { tone: 'warn' })
  }

  return { starting, start, retagged }
}
