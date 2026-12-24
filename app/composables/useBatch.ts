import { ref } from 'vue'
import type { useSelection } from '~/composables/useSelection'

const AT_ONCE = 6

/** Does the same to every selected item, a few at a time, and tells how it went. */
export function useBatch(selection: Pick<ReturnType<typeof useSelection>, 'removeMany'>) {
  const { t } = useI18n()
  const toasts = useToasts()
  const running = ref(false)

  /**
   * Returns the ids that worked out. They leave the selection; what failed stays in it, ready
   * for another try.
   */
  async function run(
    ids: readonly string[],
    job: (id: string) => Promise<unknown>,
    message: (n: number) => string,
  ): Promise<string[]> {
    const queue = [...ids]
    const done: string[] = []
    async function worker(): Promise<void> {
      for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
        try {
          await job(id)
          done.push(id)
        } catch {
          // Counted below.
        }
      }
    }

    running.value = true
    try {
      await Promise.all(Array.from({ length: Math.min(AT_ONCE, ids.length) }, worker))
    } finally {
      running.value = false
    }

    selection.removeMany(done)
    if (done.length) toasts.push(message(done.length), { tone: 'success' })
    const failed = ids.length - done.length
    if (failed) {
      toasts.push(t('selection.someFailed', { n: failed, total: ids.length }), { tone: 'error' })
    }
    return done
  }

  return { running, run }
}
