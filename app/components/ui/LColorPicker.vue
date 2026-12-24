<script setup lang="ts">
import { ref, computed, watch, nextTick, onUnmounted } from 'vue'
import { parseHex, hexToRgb, rgbToHex, rgbToHsv, hsvToRgb, type Hsv, type Rgb } from '~/utils/color'

// The site's own colour picker, in place of <input type="color">, whose popup belongs to
// the browser and cannot be styled. The trigger slot draws the button that opens it.

const props = defineProps<{ modelValue: string; label: string }>()
const emit = defineEmits<{ 'update:modelValue': [string] }>()

const { t } = useI18n()

const hsv = ref<Hsv>({ h: 0, s: 0, v: 0 })
const rgb = computed(() => hsvToRgb(hsv.value))
const hex = computed(() => rgbToHex(rgb.value))
const pureHue = computed(() => `hsl(${hsv.value.h} 100% 50%)`)

function take(value: string): void {
  const next = parseHex(value)
  if (!next || next === hex.value) return
  const { h, s, v } = rgbToHsv(hexToRgb(next))
  // Greys have no hue and black has no saturation either: keep the ones that were set, or
  // the handles would jump while passing through them.
  hsv.value = { h: s && v ? h : hsv.value.h, s: v ? s : hsv.value.s, v }
}
watch(() => props.modelValue, take, { immediate: true })

function set(next: Partial<Hsv>): void {
  hsv.value = { ...hsv.value, ...next }
  emit('update:modelValue', hex.value)
}
function setHex(value: string): void {
  const next = parseHex(value)
  if (!next || next === hex.value) return
  take(next)
  emit('update:modelValue', next)
}
function setChannel(index: number, value: string): void {
  if (!/^\d{1,3}$/.test(value) || Number(value) > 255) return
  const next: Rgb = [...rgb.value]
  next[index] = Number(value)
  setHex(rgbToHex(next))
}

// ── Saturation and value ─────────────────────────────────────────────────────
const area = ref<HTMLElement | null>(null)
let dragging = false

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1)
}
function onAreaMove(e: PointerEvent): void {
  if (!dragging || !area.value) return
  const box = area.value.getBoundingClientRect()
  set({
    s: clamp01((e.clientX - box.left) / box.width),
    v: 1 - clamp01((e.clientY - box.top) / box.height),
  })
}
function onAreaDown(e: PointerEvent): void {
  if (e.button !== 0) return
  dragging = true
  area.value?.setPointerCapture(e.pointerId)
  onAreaMove(e)
}
function onAreaUp(): void {
  dragging = false
}
function onAreaKeydown(e: KeyboardEvent): void {
  const step = e.shiftKey ? 0.1 : 0.01
  const { s, v } = hsv.value
  if (e.key === 'ArrowLeft') set({ s: clamp01(s - step) })
  else if (e.key === 'ArrowRight') set({ s: clamp01(s + step) })
  else if (e.key === 'ArrowUp') set({ v: clamp01(v + step) })
  else if (e.key === 'ArrowDown') set({ v: clamp01(v - step) })
  else return
  e.preventDefault()
}

// ── Hex text ─────────────────────────────────────────────────────────────────
// Its own text while typing: "#abc" on the way to "#abcdef" must not become "#aabbcc".
const hexText = ref('')
watch(
  hex,
  (value) => {
    if (parseHex(hexText.value) !== value) hexText.value = value.slice(1)
  },
  { immediate: true },
)
function onHexInput(value: string): void {
  hexText.value = value
  setHex(value)
}

// ── Eyedropper ───────────────────────────────────────────────────────────────
// Chromium on desktop only.
interface EyeDropperApi {
  open: () => Promise<{ sRGBHex: string }>
}
const EyeDropper = import.meta.client
  ? (window as unknown as { EyeDropper?: new () => EyeDropperApi }).EyeDropper
  : undefined
async function pickFromScreen(): Promise<void> {
  if (!EyeDropper) return
  try {
    setHex((await new EyeDropper().open()).sRGBHex)
  } catch {
    // Cancelled with Esc.
  }
}

// ── Popover ──────────────────────────────────────────────────────────────────
const GAP = 6
const MARGIN = 8

const open = ref(false)
const anchor = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const position = ref({ left: 0, top: 0 })

function place(): void {
  if (!anchor.value || !panel.value) return
  const box = anchor.value.getBoundingClientRect()
  const { offsetWidth: w, offsetHeight: h } = panel.value
  const below = box.bottom + GAP
  const above = box.top - GAP - h
  const fitsBelow = below + h <= window.innerHeight - MARGIN
  const top = fitsBelow || above < MARGIN ? below : above
  position.value = {
    left: Math.max(MARGIN, Math.min(box.left, window.innerWidth - w - MARGIN)),
    top: Math.max(MARGIN, Math.min(top, window.innerHeight - h - MARGIN)),
  }
}

function show(): void {
  open.value = true
  void nextTick(() => {
    place()
    area.value?.focus({ preventScroll: true })
  })
  // On the window, before anything else sees them: a dialog around the picker has its own
  // Esc, Tab and outside clicks.
  window.addEventListener('keydown', onKeydown, true)
  window.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('scroll', place, true)
  window.addEventListener('resize', place)
}
function close(): void {
  if (!open.value) return
  if (panel.value?.contains(document.activeElement)) {
    anchor.value?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
  }
  open.value = false
  dragging = false
  window.removeEventListener('keydown', onKeydown, true)
  window.removeEventListener('pointerdown', onPointerDown, true)
  window.removeEventListener('scroll', place, true)
  window.removeEventListener('resize', place)
}
function toggle(): void {
  if (open.value) close()
  else show()
}
onUnmounted(close)

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    e.stopPropagation()
    close()
    return
  }
  if (e.key !== 'Tab' || !panel.value?.contains(document.activeElement)) return
  e.stopPropagation()
  const stops = [...panel.value.querySelectorAll<HTMLElement>('[tabindex="0"], button, input')]
  const edge = e.shiftKey ? stops[0] : stops[stops.length - 1]
  if (document.activeElement !== edge) return
  e.preventDefault()
  ;(e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus()
}

function swallow(e: Event): void {
  e.stopPropagation()
  e.preventDefault()
}
function onPointerDown(e: PointerEvent): void {
  const target = e.target as Node
  if (panel.value?.contains(target) || anchor.value?.contains(target)) return
  const dialog = anchor.value?.closest('[role="dialog"]')
  close()
  // Clicking away from the picker, next to the dialog, closes the picker and not the dialog
  // with everything typed into it.
  if (!dialog || dialog.contains(target)) return
  window.addEventListener('click', swallow, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', swallow, true), 400)
}
</script>

<template>
  <span ref="anchor" class="cp-anchor">
    <slot name="trigger" :open="open" :toggle="toggle" />
    <Teleport to="body">
      <Transition name="pop">
        <div
          v-if="open"
          ref="panel"
          class="cp"
          role="group"
          :aria-label="label"
          :style="{ left: `${position.left}px`, top: `${position.top}px`, '--hue': pureHue }"
        >
          <div
            ref="area"
            class="cp__area"
            role="slider"
            tabindex="0"
            :aria-label="t('colorPicker.shade')"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(hsv.s * 100)"
            :aria-valuetext="
              t('colorPicker.shadeValue', {
                s: Math.round(hsv.s * 100),
                v: Math.round(hsv.v * 100),
              })
            "
            @pointerdown="onAreaDown"
            @pointermove="onAreaMove"
            @pointerup="onAreaUp"
            @pointercancel="onAreaUp"
            @keydown="onAreaKeydown"
            @keydown.enter.prevent="close"
          >
            <span
              class="cp__handle"
              :style="{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
                background: hex,
              }"
            />
          </div>

          <div class="cp__row">
            <button
              v-if="EyeDropper"
              type="button"
              class="cp__dropper"
              :aria-label="t('colorPicker.fromScreen')"
              :title="t('colorPicker.fromScreen')"
              @click="pickFromScreen"
            >
              <LIcon name="pipette" :size="16" />
            </button>
            <span class="cp__preview" :style="{ background: hex }" />
            <input
              type="range"
              class="cp__hue"
              min="0"
              max="360"
              :value="Math.round(hsv.h)"
              :aria-label="t('colorPicker.hue')"
              @input="set({ h: Number(($event.target as HTMLInputElement).value) })"
            />
          </div>

          <div class="cp__fields mono">
            <label class="cp__field cp__field--hex">
              <input
                class="cp__input"
                :value="hexText"
                maxlength="7"
                spellcheck="false"
                autocapitalize="off"
                @input="onHexInput(($event.target as HTMLInputElement).value)"
                @blur="hexText = hex.slice(1)"
                @keydown.enter.prevent="close"
              />
              <span class="cp__caption">HEX</span>
            </label>
            <label v-for="(name, i) in ['R', 'G', 'B']" :key="name" class="cp__field">
              <input
                class="cp__input"
                type="number"
                min="0"
                max="255"
                :value="rgb[i]"
                @input="setChannel(i, ($event.target as HTMLInputElement).value)"
                @blur="($event.target as HTMLInputElement).value = String(rgb[i])"
                @keydown.enter.prevent="close"
              />
              <span class="cp__caption">{{ name }}</span>
            </label>
          </div>
        </div>
      </Transition>
    </Teleport>
  </span>
</template>

<style scoped>
.cp-anchor {
  display: inline-flex;
}
.cp {
  position: fixed;
  z-index: var(--z-popover);
  width: 252px;
  padding: 10px;
  border-radius: var(--radius-m);
  background: var(--color-surface);
  border: 1px solid var(--color-border-hi);
  box-shadow: var(--shadow-card);
}
.cp__area {
  position: relative;
  height: 140px;
  border-radius: var(--radius-s);
  background:
    linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, var(--hue));
  cursor: crosshair;
  touch-action: none;
}
.cp__handle {
  position: absolute;
  width: 16px;
  height: 16px;
  margin: -8px 0 0 -8px;
  border-radius: 50%;
  border: 2px solid #fff;
  box-shadow:
    0 0 0 1px rgba(0, 0, 0, 0.35),
    0 1px 4px rgba(0, 0, 0, 0.4);
  pointer-events: none;
}
.cp__row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
}
.cp__dropper {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: var(--radius-s);
  color: var(--color-text2);
  background: var(--color-surface2);
  border: 1px solid var(--color-border);
  transition:
    background var(--dur-fast),
    color var(--dur-fast);
}
.cp__dropper:hover {
  background: var(--color-surface3);
  color: var(--color-text);
}
.cp__preview {
  width: 26px;
  height: 26px;
  flex-shrink: 0;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px var(--color-border-hi);
}
.cp__hue {
  flex: 1;
  min-width: 0;
  height: 16px;
  margin: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
  touch-action: none;
}
.cp__hue::-webkit-slider-runnable-track {
  height: 10px;
  border-radius: var(--radius-pill);
  background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
}
.cp__hue::-moz-range-track {
  height: 10px;
  border-radius: var(--radius-pill);
  background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
}
.cp__hue::-webkit-slider-thumb {
  appearance: none;
  width: 16px;
  height: 16px;
  margin-top: -3px;
  border-radius: 50%;
  border: 2px solid #fff;
  background: var(--hue);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
}
.cp__hue::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid #fff;
  background: var(--hue);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
}
.cp__fields {
  display: flex;
  gap: 6px;
  margin-top: 12px;
}
.cp__field {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cp__field--hex {
  flex: 1.9;
}
.cp__input {
  width: 100%;
  height: 30px;
  padding: 0 4px;
  text-align: center;
  font-family: inherit;
  font-size: 12px;
  color: var(--color-text);
  background: var(--color-surface2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-s);
  appearance: textfield;
}
.cp__input::-webkit-inner-spin-button,
.cp__input::-webkit-outer-spin-button {
  appearance: none;
  margin: 0;
}
.cp__input:focus {
  outline: none;
  border-color: var(--color-border-hi);
}
.cp__caption {
  text-align: center;
  font-size: 10px;
  letter-spacing: 0.6px;
  color: var(--color-muted);
}
@media (hover: none) and (pointer: coarse) {
  .cp {
    width: 280px;
  }
  .cp__area {
    height: 170px;
  }
  .cp__handle {
    width: 22px;
    height: 22px;
    margin: -11px 0 0 -11px;
  }
  .cp__hue {
    height: 24px;
  }
  .cp__hue::-webkit-slider-thumb {
    width: 22px;
    height: 22px;
    margin-top: -6px;
  }
  /* 16px and up: iOS zooms the page into smaller inputs. */
  .cp__input {
    height: 36px;
    font-size: 16px;
  }
}
</style>
