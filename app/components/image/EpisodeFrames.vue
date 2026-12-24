<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import type { GalleryQuery, ImageResponseDto } from '~/types/image'
import type { ImageView } from '~/types/view'
import { formatTimecode } from '~/utils/timecode'
import { padId } from '~/utils/format'

// All images of the episode that an image is from, by timecode, with that image in the middle.

const props = defineProps<{ image: ImageView }>()

const PAGE_SIZE = 100

const { t } = useI18n()
const { api } = useApi()
const { toImageView } = useAdapters()
const localePath = useLocalePath()
const galleryNav = useGalleryNavStore()

const loadedFor = ref<string | null>(null)
const frames = ref<ImageView[]>([])

function queryFor(episodeId: string): GalleryQuery {
  return { episodeId, sortType: 'timestampSeconds', sortDirection: 'asc' }
}

async function load(episodeId: string): Promise<void> {
  loadedFor.value = episodeId
  const all: ImageResponseDto[] = []
  try {
    for (;;) {
      const { images } = await api.gallery({
        ...queryFor(episodeId),
        limit: PAGE_SIZE,
        lastSeenId: all.at(-1)?.id,
      })
      if (loadedFor.value !== episodeId) return
      all.push(...images)
      if (images.length < PAGE_SIZE) break
    }
  } catch {
    // An extra on this page: it is left out. The next image of the episode tries again.
    if (loadedFor.value === episodeId) loadedFor.value = null
    return
  }
  // They open at once when stepped to.
  for (const dto of all) galleryNav.cache(dto)
  frames.value = all.map((dto) => toImageView(dto))
}

watch(
  () => [props.image.episodeId, props.image.id] as const,
  ([episodeId]) => {
    if (episodeId === loadedFor.value) return
    frames.value = []
    if (episodeId) void load(episodeId)
    else loadedFor.value = null
  },
  { immediate: true },
)
defineExpose({
  remove: (id: string) => (frames.value = frames.value.filter((frame) => frame.id !== id)),
})

const position = computed(() => frames.value.findIndex((frame) => frame.id === props.image.id))

// From here on the arrows go through the episode.
function onOpen(id: string): void {
  const { episodeId } = props.image
  if (!episodeId || id === props.image.id) return
  const query = queryFor(episodeId)
  if (JSON.stringify(galleryNav.query) === JSON.stringify(query)) return
  const ids = frames.value.map((frame) => frame.id)
  galleryNav.stepThrough(query, ids, props.image.id)
}

// ── The strip ────────────────────────────────────────────────────────────────
/** Whole frames that show at once; the current one is in the middle. */
const VISIBLE = 3

const strip = ref<HTMLElement | null>(null)
/** The frame at the left edge. */
const first = ref(0)
const lastFirst = computed(() => Math.max(frames.value.length - VISIBLE, 0))

/** Distance from one frame to the next. */
function stride(): number {
  const [one, two] = strip.value?.children ?? []
  return one && two ? (two as HTMLElement).offsetLeft - (one as HTMLElement).offsetLeft : 0
}
function onScroll(): void {
  const step = stride()
  if (step) first.value = Math.min(Math.round(strip.value!.scrollLeft / step), lastFirst.value)
}
function scrollTo(index: number, behavior: ScrollBehavior): void {
  strip.value?.scrollTo({ left: index * stride(), behavior })
}
async function center(behavior: ScrollBehavior): Promise<void> {
  await nextTick()
  scrollTo(Math.max(position.value - 1, 0), behavior)
}
watch(strip, () => void center('instant'))
watch(position, (_, before) => void center(before < 0 ? 'instant' : 'smooth'))
</script>

<template>
  <div v-if="frames.length > 1 && position >= 0" class="frames">
    <div class="frames__head">
      <span class="frames__label mono">{{ t('image.episodeFrames') }}</span>
      <span class="frames__count mono">{{ position + 1 }} / {{ frames.length }}</span>
      <button
        type="button"
        class="frames__page"
        :aria-label="t('image.framesBack')"
        :disabled="first <= 0"
        @click="scrollTo(first - VISIBLE, 'smooth')"
      >
        <LIcon name="chevL" :size="14" />
      </button>
      <button
        type="button"
        class="frames__page"
        :aria-label="t('image.framesForward')"
        :disabled="first >= lastFirst"
        @click="scrollTo(first + VISIBLE, 'smooth')"
      >
        <LIcon name="chevR" :size="14" />
      </button>
    </div>
    <div ref="strip" class="frames__strip" @scroll.passive="onScroll">
      <NuxtLink
        v-for="frame in frames"
        :key="frame.id"
        :to="localePath(`/image/${frame.id}`)"
        replace
        class="frames__item"
        :class="{ 'frames__item--current': frame.id === image.id }"
        :aria-current="frame.id === image.id ? 'true' : undefined"
        :aria-label="
          frame.timestampSeconds === null ? padId(frame.id) : formatTimecode(frame.timestampSeconds)
        "
        @click="onOpen(frame.id)"
      >
        <LImage :src="frame.thumbUrl || null" :hue="frame.hue" alt="" variant="card" />
        <span v-if="frame.timestampSeconds !== null" class="frames__time mono">{{
          formatTimecode(frame.timestampSeconds)
        }}</span>
      </NuxtLink>
    </div>
    <input
      v-if="lastFirst > 0"
      type="range"
      class="frames__slider"
      min="0"
      :max="lastFirst"
      :value="first"
      :aria-label="t('image.framesPosition')"
      @input="scrollTo(Number(($event.target as HTMLInputElement).value), 'instant')"
    />
  </div>
</template>

<style scoped>
.frames {
  padding: 16px 22px 14px;
  border-bottom: 1px solid var(--color-border);
}
.frames__head {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 8px;
}
.frames__label {
  font-size: 10.5px;
  letter-spacing: 1.2px;
  color: var(--color-muted);
}
.frames__count {
  margin: 0 auto 0 6px;
  font-size: 10.5px;
  color: var(--color-mute2);
}
.frames__page {
  display: inline-flex;
  padding: 5px;
  border-radius: var(--radius-s);
  color: var(--color-muted);
}
.frames__page:disabled {
  opacity: 0.3;
}
.frames__page:hover:not(:disabled) {
  background: var(--color-surface2);
  color: var(--color-text);
}
/* The slider below takes the place of the scroll bar. */
.frames__strip {
  --gap: 8px;
  display: flex;
  gap: var(--gap);
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
  /* Room for the outline, which would be cut off. */
  position: relative;
  padding: 3px;
  margin: 0 -3px;
  scroll-padding: 3px;
}
.frames__strip::-webkit-scrollbar {
  display: none;
}
.frames__item {
  position: relative;
  flex: 0 0 calc((100% - 2 * var(--gap)) / 3);
  aspect-ratio: 16 / 9;
  overflow: hidden;
  scroll-snap-align: start;
  border-radius: var(--radius-s);
  outline: 2px solid transparent;
  opacity: 0.6;
  transition:
    opacity var(--dur-fast),
    outline-color var(--dur-fast);
}
.frames__item:hover,
.frames__item:focus-visible,
.frames__item--current {
  opacity: 1;
}
.frames__item:hover,
.frames__item:focus-visible {
  outline-color: var(--color-border-hi);
}
.frames__item--current,
.frames__item--current:hover {
  outline-color: var(--color-accent);
}
.frames__time {
  position: absolute;
  right: 3px;
  bottom: 3px;
  padding: 1px 4px;
  border-radius: 3px;
  font-size: 9px;
  line-height: 1.4;
  color: #fff;
  background: rgba(8, 9, 12, 0.66);
}
.frames__slider {
  display: block;
  width: 100%;
  height: 16px;
  margin: 6px 0 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
}
.frames__slider::-webkit-slider-runnable-track {
  height: 3px;
  border-radius: 2px;
  background: var(--color-surface3);
}
.frames__slider::-moz-range-track {
  height: 3px;
  border-radius: 2px;
  background: var(--color-surface3);
}
.frames__slider::-webkit-slider-thumb {
  appearance: none;
  width: 28px;
  height: 7px;
  margin-top: -2px;
  border-radius: 4px;
  background: var(--color-muted);
  transition: background var(--dur-fast);
}
.frames__slider::-moz-range-thumb {
  width: 28px;
  height: 7px;
  border: 0;
  border-radius: 4px;
  background: var(--color-muted);
}
.frames__slider:hover::-webkit-slider-thumb {
  background: var(--color-text2);
}
</style>
