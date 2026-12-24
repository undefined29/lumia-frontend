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

const strip = ref<HTMLElement | null>(null)
async function center(behavior: ScrollBehavior): Promise<void> {
  await nextTick()
  const el = strip.value
  const item = el?.children[position.value] as HTMLElement | undefined
  if (el && item) {
    el.scrollTo({ left: item.offsetLeft - (el.clientWidth - item.offsetWidth) / 2, behavior })
  }
}
watch(strip, () => void center('instant'))
watch(position, (_, before) => void center(before < 0 ? 'instant' : 'smooth'))

function page(direction: 1 | -1): void {
  const el = strip.value
  el?.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: 'smooth' })
}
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
        @click="page(-1)"
      >
        <LIcon name="chevL" :size="14" />
      </button>
      <button
        type="button"
        class="frames__page"
        :aria-label="t('image.framesForward')"
        @click="page(1)"
      >
        <LIcon name="chevR" :size="14" />
      </button>
    </div>
    <div ref="strip" class="frames__strip">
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
.frames__page:hover {
  background: var(--color-surface2);
  color: var(--color-text);
}
.frames__strip {
  position: relative;
  display: flex;
  gap: 8px;
  padding: 3px 3px 8px;
  margin: 0 -3px;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: thin;
}
.frames__item {
  position: relative;
  flex: 0 0 124px;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: var(--radius-s);
  outline: 2px solid transparent;
  outline-offset: 1px;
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
  right: 4px;
  bottom: 4px;
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 10px;
  color: #fff;
  background: rgba(8, 9, 12, 0.72);
}
</style>
