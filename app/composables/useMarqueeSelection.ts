import { ref, onUnmounted, type Ref } from 'vue'
import type { useSelection } from '~/composables/useSelection'

export interface ViewportRect {
  left: number
  top: number
  right: number
  bottom: number
}

interface MarqueeOptions {
  /** Element the rectangle is drawn in. It may scroll itself or move with the page. */
  host: Ref<HTMLElement | null>
  /** Ids of all items that intersect the rectangle, including those not rendered right now. */
  hitTest: (rect: ViewportRect) => string[]
  selection: Pick<ReturnType<typeof useSelection>, 'selected' | 'setSelection'>
  /** A press on one of these is a click, not the start of a rectangle. */
  ignore: string
  enabled?: () => boolean
}

interface Drag {
  pointerId: number
  /** First corner, in the coordinates of the host's content. */
  startX: number
  startY: number
  /** Last position of the pointer on the screen. */
  clientX: number
  clientY: number
  /** What was selected before the drag. */
  before: string[]
}

const DRAG_THRESHOLD = 6

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/**
 * Select items by dragging a rectangle over them from an empty spot.
 *
 * The corner where the drag began is tied to the content, not to the screen: when the list
 * scrolls during the drag the rectangle grows with it, so items that have left the screen
 * stay inside it and stay selected.
 *
 * A rectangle adds to the current selection, as clicks do once something is selected.
 */
export function useMarqueeSelection(options: MarqueeOptions) {
  const { host, hitTest, selection, ignore, enabled } = options

  /** The rectangle to draw, in the coordinates of the host's content. */
  const marquee = ref<{ x: number; y: number; w: number; h: number } | null>(null)
  let drag: Drag | null = null

  /** The part of the host that shows content: its box without borders and scrollbars. */
  function contentBox(el: HTMLElement): ViewportRect {
    const rect = el.getBoundingClientRect()
    const left = rect.left + el.clientLeft
    const top = rect.top + el.clientTop
    return { left, top, right: left + el.clientWidth, bottom: top + el.clientHeight }
  }

  /** Redraw the rectangle and select what it covers now. */
  function update(): void {
    const el = host.value
    if (!drag || !el) return
    const box = contentBox(el)
    // Where the start of the content is on the screen after any scrolling.
    const originX = box.left - el.scrollLeft
    const originY = box.top - el.scrollTop
    // When the pointer is outside the host, the rectangle stops at the visible edge.
    const x =
      clamp(drag.clientX, Math.max(box.left, 0), Math.min(box.right, window.innerWidth)) - originX
    const y =
      clamp(drag.clientY, Math.max(box.top, 0), Math.min(box.bottom, window.innerHeight)) - originY
    if (!marquee.value && Math.hypot(x - drag.startX, y - drag.startY) < DRAG_THRESHOLD) return

    const left = Math.min(x, drag.startX)
    const top = Math.min(y, drag.startY)
    const w = Math.abs(x - drag.startX)
    const h = Math.abs(y - drag.startY)
    marquee.value = { x: left, y: top, w, h }
    const hits = hitTest({
      left: originX + left,
      top: originY + top,
      right: originX + left + w,
      bottom: originY + top + h,
    })
    selection.setSelection([...drag.before, ...hits])
  }

  function onPointerMove(e: PointerEvent): void {
    if (!drag || e.pointerId !== drag.pointerId) return
    // The button was released where the page could not see it.
    if (!(e.buttons & 1)) {
      end()
      return
    }
    drag.clientX = e.clientX
    drag.clientY = e.clientY
    update()
  }

  function onPointerUp(e: PointerEvent): void {
    if (e.pointerId !== drag?.pointerId) return
    // Once more: new items may have loaded under a pointer that did not move.
    update()
    end()
  }

  // The browser took the gesture over (a pen that scrolls): it was not a selection.
  function onPointerCancel(e: PointerEvent): void {
    if (e.pointerId !== drag?.pointerId) return
    if (marquee.value) selection.setSelection(drag.before)
    end()
  }

  function end(): void {
    drag = null
    marquee.value = null
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerCancel)
    window.removeEventListener('scroll', update, { capture: true })
  }

  function onPointerDown(e: PointerEvent): void {
    const el = host.value
    // A finger scrolls the list: a swipe that starts beside the cards must not touch the selection.
    if (!el || e.button !== 0 || e.pointerType === 'touch' || enabled?.() === false) return
    if ((e.target as HTMLElement).closest(ignore)) return

    const box = contentBox(el)
    // A press on the host's own scrollbar.
    if (e.clientX >= box.right || e.clientY >= box.bottom) return

    end()
    drag = {
      pointerId: e.pointerId,
      startX: e.clientX - box.left + el.scrollLeft,
      startY: e.clientY - box.top + el.scrollTop,
      clientX: e.clientX,
      clientY: e.clientY,
      before: [...selection.selected.value],
    }
    // On the window: the drag goes on when the pointer leaves the host. Scroll events do not
    // bubble, so capture them, whether it is the host or the page that scrolls.
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    window.addEventListener('scroll', update, { capture: true, passive: true })
  }

  onUnmounted(end)

  return { marquee, onPointerDown }
}
