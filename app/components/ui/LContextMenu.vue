<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted, nextTick } from 'vue'

const props = defineProps<{ open: boolean; x: number; y: number }>()
const emit = defineEmits<{ close: [] }>()

const VIEWPORT_MARGIN = 8
let openedAt = 0

const menu = ref<HTMLElement | null>(null)
const style = ref<Record<string, string>>({})

function reposition(): void {
  let left = props.x
  let top = props.y
  const el = menu.value
  if (el) {
    const w = el.offsetWidth
    const h = el.offsetHeight
    if (left + w + VIEWPORT_MARGIN > window.innerWidth)
      left = window.innerWidth - w - VIEWPORT_MARGIN
    if (top + h + VIEWPORT_MARGIN > window.innerHeight)
      top = window.innerHeight - h - VIEWPORT_MARGIN
  }
  style.value = {
    left: `${Math.max(VIEWPORT_MARGIN, left)}px`,
    top: `${Math.max(VIEWPORT_MARGIN, top)}px`,
  }
}

watch(
  () => [props.open, props.x, props.y] as const,
  ([open]) => {
    if (!open) return
    openedAt = performance.now()
    reposition()
    void nextTick(() => reposition())
  },
  { immediate: true },
)

function onDocPointer(e: MouseEvent): void {
  if (menu.value?.contains(e.target as Node)) return
  emit('close')
}
function onKeydown(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || !props.open) return
  // Only the menu: on the window Esc also clears selections.
  e.stopPropagation()
  emit('close')
}
// Scrolling that was going on when the menu opened runs on for a moment.
const SETTLE_MS = 200

function onDismiss(e: Event): void {
  if (e.type === 'scroll' && performance.now() - openedAt < SETTLE_MS) return
  // The menu itself scrolls in a low window.
  if (props.open && !menu.value?.contains(e.target as Node)) emit('close')
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointer, true)
  document.addEventListener('keydown', onKeydown)
  window.addEventListener('scroll', onDismiss, true)
  window.addEventListener('resize', onDismiss)
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', onDocPointer, true)
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', onDismiss, true)
  window.removeEventListener('resize', onDismiss)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" ref="menu" class="ctxmenu" :style="style" role="menu" @contextmenu.prevent>
        <slot :close="() => emit('close')" />
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.ctxmenu {
  position: fixed;
  z-index: var(--z-popover);
  min-width: 180px;
  max-width: min(280px, calc(100vw - 24px));
  max-height: calc(100dvh - 16px);
  overflow-y: auto;
  background: var(--color-surface);
  border: 1px solid var(--color-border-hi);
  border-radius: var(--radius-m);
  box-shadow: var(--shadow-card);
  padding: 4px;
}
/* While it fades out, clicks are for what is under it. */
.fade-leave-active {
  pointer-events: none;
}
</style>

<!-- Not scoped: written in the menus. -->
<style>
/* How many items a menu is about. */
.lmenu-count {
  padding: 6px 10px 4px;
  font-size: 11px;
  color: var(--color-muted);
}
</style>
