<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import type { ImageView } from '~/types/view'

// The image over the whole window, to look at it closely: the wheel, two fingers, a click or
// the buttons change the size, a drag moves the image.
const props = defineProps<{
  open: boolean
  view: ImageView
  hasPrev: boolean
  hasNext: boolean
}>()
const emit = defineEmits<{ close: []; step: [direction: 'prev' | 'next'] }>()

const { t } = useI18n()
const reduced = useReducedMotion()

const root = ref<HTMLElement | null>(null)
const stage = ref<HTMLElement | null>(null)
useFocusTrap(root, { active: computed(() => props.open), onEscape: () => emit('close') })

// ── Size and place ───────────────────────────────────────────────────────────
/** How much further than the screen, and than its own size, an image can be enlarged. */
const MAX_OF_FIT = 8
const MAX_OF_FILE = 4
const STEP = 1.5

const box = ref({ w: 0, h: 0 })
const scale = ref(1)
/** From the middle of the window to the middle of the image. */
const x = ref(0)
const y = ref(0)
/** The image follows the hand: no transition. */
const held = ref(false)

const fit = computed(() => {
  const { width, height } = props.view
  if (!box.value.w || !width || !height) return 1
  return Math.min(1, box.value.w / width, box.value.h / height)
})
const max = computed(() => Math.max(MAX_OF_FILE, fit.value * MAX_OF_FIT))
const zoomed = computed(() => scale.value > fit.value * 1.001)

function keepInside(): void {
  const limit = (image: number, room: number): number =>
    Math.max(0, (image * scale.value - room) / 2)
  const mx = limit(props.view.width, box.value.w)
  const my = limit(props.view.height, box.value.h)
  x.value = Math.min(mx, Math.max(-mx, x.value))
  y.value = Math.min(my, Math.max(-my, y.value))
}
function toFit(): void {
  scale.value = fit.value
  x.value = 0
  y.value = 0
}
/** The point of the image under `at` (from the middle of the window) stays there. */
function zoomTo(next: number, at = { x: 0, y: 0 }): void {
  const to = Math.min(max.value, Math.max(fit.value, next))
  const ratio = to / scale.value
  x.value = at.x - (at.x - x.value) * ratio
  y.value = at.y - (at.y - y.value) * ratio
  scale.value = to
  keepInside()
}
function toggle(at?: { x: number; y: number }): void {
  if (zoomed.value) toFit()
  else zoomTo(Math.max(1, fit.value * 2), at)
}
function fromMiddle(e: { clientX: number; clientY: number }): { x: number; y: number } {
  const rect = stage.value!.getBoundingClientRect()
  return { x: e.clientX - rect.left - rect.width / 2, y: e.clientY - rect.top - rect.height / 2 }
}

function measure(): void {
  if (!stage.value) return
  const wasZoomed = zoomed.value
  box.value = { w: stage.value.clientWidth, h: stage.value.clientHeight }
  if (wasZoomed) zoomTo(scale.value)
  else toFit()
}
let observer: ResizeObserver | null = null
watch(stage, (el) => {
  observer?.disconnect()
  if (!el) return
  observer = new ResizeObserver(measure)
  observer.observe(el)
})

const loaded = ref(false)
const failed = ref(false)
// Two sources, not one list: the same image with fresh data must not start over.
watch([() => props.view.id, () => props.open], () => {
  loaded.value = false
  failed.value = false
  held.value = false
  // Known before the first frame, so that opening does not start from another size.
  const { clientWidth: w, clientHeight: h } = document.documentElement
  box.value = { w, h }
  toFit()
})

const frameStyle = computed(() => ({
  width: `${props.view.width}px`,
  height: `${props.view.height}px`,
  transform: `translate(-50%, -50%) translate(${x.value}px, ${y.value}px) scale(${scale.value})`,
}))
/** Dragged down to close: what is behind shows through. */
const veil = computed(() =>
  zoomed.value ? 1 : Math.max(0.4, 1 - Math.abs(y.value) / (box.value.h || 1)),
)

// ── Wheel ────────────────────────────────────────────────────────────────────
function onWheel(e: WheelEvent): void {
  const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
  // A touchpad sends many small steps, and its pinch comes with ctrlKey.
  held.value = Math.abs(delta) < 40
  const speed = e.ctrlKey ? 0.01 : 0.002
  const change = Math.min(0.5, Math.max(-0.5, -delta * speed))
  zoomTo(scale.value * Math.exp(change), fromMiddle(e))
}

// ── Mouse and fingers ────────────────────────────────────────────────────────
const MOVED_PX = 6
const SWIPE_PX = 60
const CLOSE_PX = 100
const DOUBLE_TAP_MS = 300

const pointers = new Map<number, { x: number; y: number }>()
let moved = false
let pinched = false
let start = { x: 0, y: 0 }
let axis: 'x' | 'y' | null = null
let lastTap = { time: 0, x: 0, y: 0 }

function reset(): void {
  pointers.clear()
  held.value = false
  axis = null
}
function onPointerDown(e: PointerEvent): void {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  stage.value?.setPointerCapture(e.pointerId)
  const at = fromMiddle(e)
  if (!pointers.size) {
    moved = false
    pinched = false
    axis = null
    start = at
  } else {
    pinched = true
  }
  pointers.set(e.pointerId, at)
}
function onPointerMove(e: PointerEvent): void {
  const before = pointers.get(e.pointerId)
  if (!before) return
  const at = fromMiddle(e)

  if (pointers.size > 1) {
    const other = [...pointers].find(([id]) => id !== e.pointerId)![1]
    const distance = (p: { x: number; y: number }): number =>
      Math.max(10, Math.hypot(p.x - other.x, p.y - other.y))
    held.value = true
    // Fingers that move together carry the image along.
    x.value += (at.x - before.x) / 2
    y.value += (at.y - before.y) / 2
    zoomTo((scale.value * distance(at)) / distance(before), {
      x: (at.x + other.x) / 2,
      y: (at.y + other.y) / 2,
    })
    pointers.set(e.pointerId, at)
    return
  }

  const dx = at.x - start.x
  const dy = at.y - start.y
  if (!moved) {
    if (Math.hypot(dx, dy) < MOVED_PX) return
    moved = true
    axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
  }
  pointers.set(e.pointerId, at)
  if (zoomed.value) {
    held.value = true
    x.value += at.x - before.x
    y.value += at.y - before.y
    keepInside()
  } else if (e.pointerType !== 'mouse' && !pinched) {
    // The whole image is on screen: aside is to the next one, down is to close.
    held.value = true
    const blocked = dx < 0 ? !props.hasNext : !props.hasPrev
    if (axis === 'x') x.value = blocked ? dx * 0.25 : dx
    else y.value = Math.max(0, dy)
  }
}
function onPointerUp(e: PointerEvent): void {
  if (!pointers.delete(e.pointerId) || pointers.size) return
  held.value = false
  const at = fromMiddle(e)
  if (!moved && !pinched) return onTap(e, at)
  if (zoomed.value || pinched || e.pointerType === 'mouse') return
  const dx = at.x - start.x
  if (axis === 'x' && Math.abs(dx) > SWIPE_PX && (dx < 0 ? props.hasNext : props.hasPrev)) {
    // The image stays where it was dragged to, and leaves from there.
    emit('step', dx < 0 ? 'next' : 'prev')
  } else if (axis === 'y' && at.y - start.y > CLOSE_PX) {
    emit('close')
  } else {
    toFit()
  }
}
function onPointerCancel(): void {
  reset()
  if (!zoomed.value) toFit()
}
function onTap(e: PointerEvent, at: { x: number; y: number }): void {
  if (e.pointerType === 'mouse') {
    const { width, height } = props.view
    const beside =
      Math.abs(at.x - x.value) > (width * scale.value) / 2 ||
      Math.abs(at.y - y.value) > (height * scale.value) / 2
    if (beside) emit('close')
    else toggle(at)
    return
  }
  const near = Math.hypot(at.x - lastTap.x, at.y - lastTap.y) < 40
  if (near && e.timeStamp - lastTap.time < DOUBLE_TAP_MS) {
    toggle(at)
    lastTap = { time: 0, x: 0, y: 0 }
  } else {
    lastTap = { time: e.timeStamp, ...at }
  }
}

// ── Keys ─────────────────────────────────────────────────────────────────────
function onKeydown(e: KeyboardEvent): void {
  if (e.altKey || e.ctrlKey || e.metaKey) return
  if (e.key === '+' || e.key === '=') zoomTo(scale.value * STEP)
  else if (e.key === '-' || e.key === '_') zoomTo(scale.value / STEP)
  else if (e.key === '0') toFit()
  else if (e.key === 'ArrowLeft' && props.hasPrev) emit('step', 'prev')
  else if (e.key === 'ArrowRight' && props.hasNext) emit('step', 'next')
  else return
  e.preventDefault()
}

/** The page behind stays; the strip kept free for its scrollbar is as dark as the viewer. */
function holdPage(on: boolean): void {
  document.body.style.overflow = on ? 'hidden' : ''
  document.documentElement.style.background = on ? '#06070a' : ''
}
watch(
  () => props.open,
  (open) => {
    reset()
    holdPage(open)
    if (open) window.addEventListener('keydown', onKeydown)
    else window.removeEventListener('keydown', onKeydown)
  },
)
onUnmounted(() => {
  observer?.disconnect()
  window.removeEventListener('keydown', onKeydown)
  if (props.open) holdPage(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition :name="reduced ? undefined : 'modal'">
      <div
        v-if="open"
        ref="root"
        class="viewer"
        role="dialog"
        aria-modal="true"
        :aria-label="t('image.viewer')"
        tabindex="-1"
        :style="{ '--veil': veil }"
      >
        <div
          ref="stage"
          class="viewer__stage"
          :class="{ 'viewer__stage--zoomed': zoomed, 'viewer__stage--held': held }"
          @wheel.prevent="onWheel"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerCancel"
        >
          <Transition :name="reduced ? undefined : 'viewer-swap'">
            <div :key="view.id" class="viewer__layer">
              <div class="viewer__frame" :style="frameStyle">
                <img
                  v-if="view.thumbUrl"
                  :src="view.thumbUrl"
                  alt=""
                  class="viewer__img"
                  :class="{ 'viewer__img--out': loaded }"
                  :draggable="false"
                />
                <img
                  :src="view.url"
                  :alt="view.seriesTitle ?? ''"
                  class="viewer__img viewer__img--full"
                  :class="{ 'viewer__img--in': loaded }"
                  :draggable="false"
                  @load="loaded = true"
                  @error="failed = true"
                />
              </div>
            </div>
          </Transition>
        </div>

        <span v-if="!loaded && !failed" class="viewer__spinner">
          <LSpinner :size="22" color="#fff" />
        </span>

        <button
          type="button"
          class="viewer__btn viewer__btn--round viewer__close"
          :aria-label="t('common.close')"
          :title="`${t('common.close')} (Esc)`"
          @click="emit('close')"
        >
          <LIcon name="x" :size="20" />
        </button>
        <button
          v-if="hasPrev"
          type="button"
          class="viewer__btn viewer__btn--round viewer__step viewer__step--prev"
          :aria-label="t('image.previous')"
          :title="`${t('image.previous')} (←)`"
          @click="emit('step', 'prev')"
        >
          <LIcon name="chevL" :size="20" />
        </button>
        <button
          v-if="hasNext"
          type="button"
          class="viewer__btn viewer__btn--round viewer__step viewer__step--next"
          :aria-label="t('image.next')"
          :title="`${t('image.next')} (→)`"
          @click="emit('step', 'next')"
        >
          <LIcon name="chevR" :size="20" />
        </button>

        <div class="viewer__bar">
          <button
            type="button"
            class="viewer__btn"
            :disabled="!zoomed"
            :aria-label="t('image.zoomOut')"
            :title="`${t('image.zoomOut')} (−)`"
            @click="zoomTo(scale / STEP)"
          >
            <LIcon name="minus" :size="17" />
          </button>
          <button
            type="button"
            class="viewer__btn viewer__percent mono"
            :title="zoomed ? `${t('image.zoomFit')} (0)` : t('image.zoomIn')"
            @click="toggle()"
          >
            {{ Math.round(scale * 100) }}%
          </button>
          <button
            type="button"
            class="viewer__btn"
            :disabled="scale >= max * 0.999"
            :aria-label="t('image.zoomIn')"
            :title="`${t('image.zoomIn')} (+)`"
            @click="zoomTo(scale * STEP)"
          >
            <LIcon name="plus" :size="17" />
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* Dark in every theme: nothing around the image competes with it. */
.viewer {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  outline: none;
  overflow: hidden;
  color: #fff;
  background: rgba(6, 7, 10, var(--veil, 1));
}
.viewer.modal-leave-active {
  pointer-events: none;
}
.viewer__stage {
  position: absolute;
  inset: 0;
  overflow: hidden;
  cursor: zoom-in;
  user-select: none;
  /* All gestures are handled here. */
  touch-action: none;
}
.viewer__stage--zoomed {
  cursor: grab;
}
.viewer__stage--zoomed:active {
  cursor: grabbing;
}
.viewer__layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.viewer__frame {
  position: absolute;
  top: 50%;
  left: 50%;
  transition: transform 0.22s var(--ease-out);
}
.viewer__stage--held .viewer__frame {
  transition: none;
}
@media (prefers-reduced-motion: reduce) {
  .viewer__frame {
    transition: none;
  }
}
.viewer__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  /* A right click is still for the image itself. */
  pointer-events: auto;
}
.viewer__img--out {
  opacity: 0;
  transition: opacity 0.2s var(--ease-out) 0.25s;
}
.viewer__img--full {
  opacity: 0;
  transition: opacity 0.25s var(--ease-out);
}
.viewer__img--in {
  opacity: 1;
}
.viewer-swap-enter-active,
.viewer-swap-leave-active {
  transition: opacity 0.22s var(--ease-out);
}
.viewer-swap-enter-from,
.viewer-swap-leave-to {
  opacity: 0;
}

.viewer__spinner {
  /* Not for a file that is there at once. */
  animation: viewer-late 0.2s 0.35s both;
  position: absolute;
  top: 25px;
  left: 25px;
  pointer-events: none;
}
@keyframes viewer-late {
  from {
    opacity: 0;
  }
}
.viewer__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: var(--radius-pill);
  color: #fff;
  transition: background var(--dur-fast);
}
.viewer__btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.16);
}
.viewer__btn:disabled {
  opacity: 0.35;
  cursor: default;
}
.viewer__btn--round,
.viewer__bar {
  position: absolute;
  background: rgba(20, 21, 27, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.16);
}
.viewer__btn--round {
  width: 44px;
  height: 44px;
}
.viewer__btn--round:hover:not(:disabled) {
  background: rgba(52, 54, 64, 0.9);
}
.viewer__close {
  top: calc(16px + env(safe-area-inset-top));
  right: 16px;
}
.viewer__step {
  top: 50%;
  margin-top: -22px;
}
.viewer__step--prev {
  left: 16px;
}
.viewer__step--next {
  right: 16px;
}
.viewer__bar {
  bottom: calc(18px + env(safe-area-inset-bottom));
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  padding: 3px;
  border-radius: var(--radius-pill);
}
.viewer__percent {
  width: 62px;
  font-size: 12.5px;
}
/* Fingers swipe, and the arrows would cover the image. */
@media (hover: none) and (max-width: 768px) {
  .viewer__step {
    display: none;
  }
}
</style>
