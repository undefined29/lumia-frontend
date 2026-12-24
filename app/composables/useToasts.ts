export type ToastTone = 'info' | 'success' | 'warn' | 'error'

export interface ToastView {
  id: number
  tone: ToastTone
  message: string
  action?: ToastAction
}

export interface ToastAction {
  label: string
  run: () => void
}

export interface ToastOptions {
  tone?: ToastTone
  /** Auto-dismiss delay in ms. Pass 0 to keep the toast until dismissed manually. */
  ttl?: number
  /** A button in the toast. */
  action?: ToastAction
}

const DEFAULT_TTL_MS = 5000

/**
 * Lightweight global toast queue. State is shared via `useState` so any component
 * or composable (including the API layer) can surface a transient message.
 */
export function useToasts() {
  const toasts = useState<ToastView[]>('toasts', () => [])
  const seq = useState<number>('toasts-seq', () => 0)

  function dismiss(id: number): void {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }

  function push(message: string, options: ToastOptions = {}): number {
    // The same thing said many times over, by the requests of one batch, is said once.
    const same = toasts.value.find((toast) => toast.message === message)
    if (same) return same.id
    const id = ++seq.value
    toasts.value = [
      ...toasts.value,
      { id, tone: options.tone ?? 'info', message, action: options.action },
    ]

    const ttl = options.ttl ?? DEFAULT_TTL_MS
    if (import.meta.client && ttl > 0) {
      setTimeout(() => dismiss(id), ttl)
    }
    return id
  }

  /** Change what a toast says, for progress. */
  function update(id: number, message: string): void {
    toasts.value = toasts.value.map((toast) => (toast.id === id ? { ...toast, message } : toast))
  }

  return { toasts, push, update, dismiss }
}
