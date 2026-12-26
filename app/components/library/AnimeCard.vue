<script setup lang="ts">
import { computed } from 'vue'
import type { LibraryItem } from '~/types/view'

const props = defineProps<{
  anime: LibraryItem
  /** Width to height. */
  aspect: number
  /** Width of the card in px. */
  width: number
}>()
const emit = defineEmits<{ menu: [position: { x: number; y: number }] }>()

const { t } = useI18n()
const localePath = useLocalePath()

const metaParts = computed(() => {
  const parts: string[] = []
  if (props.anime.year != null) parts.push(String(props.anime.year))
  parts.push(`S${props.anime.seasonsCount}`)
  parts.push(t('library.epsShort', { n: props.anime.episodesCount }))
  return parts
})

const ratingText = computed(() =>
  props.anime.rating != null ? props.anime.rating.toFixed(1) : '—',
)

// Thumbnails are 640px long. A card that shows a screenshot larger than that gets the
// original; on a phone with its dense screen the thumbnail does.
const THUMB_PX = 640
const MAX_DENSITY = 1.5
const src = computed(() => {
  const { coverUrl, coverFullUrl } = props.anime
  const shown = Math.max(props.width, (props.width / props.aspect) * (16 / 9))
  const density = import.meta.client ? Math.min(window.devicePixelRatio, MAX_DENSITY) : 1
  return shown * density > THUMB_PX * 1.1 ? (coverFullUrl ?? coverUrl) : coverUrl
})

function onMenuButton(event: MouseEvent): void {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  emit('menu', { x: box.left, y: box.bottom + 4 })
}
</script>

<template>
  <div class="poster" @contextmenu.prevent="emit('menu', { x: $event.clientX, y: $event.clientY })">
    <NuxtLink :to="localePath(`/library/${anime.id}`)" class="poster__link">
      <div class="poster__media" :style="{ aspectRatio: String(aspect) }">
        <LImage
          variant="poster"
          :src="src"
          :placeholder="src === anime.coverUrl ? null : anime.coverUrl"
          :hue="anime.hue"
          :alt="anime.title"
        />
        <span class="poster__overlay" aria-hidden="true" />

        <span v-if="anime.isOngoing" class="poster__badge">
          <span class="poster__dot" aria-hidden="true" />
          {{ t('library.ongoing') }}
        </span>

        <div class="poster__info">
          <div class="poster__title">{{ anime.title }}</div>
          <div class="poster__meta mono">
            <template v-for="(part, i) in metaParts" :key="i">
              <span v-if="i > 0" class="poster__sep" />
              <span>{{ part }}</span>
            </template>
            <span class="poster__spacer" />
            <span class="poster__rating">
              <LIcon name="star" :size="10" :stroke="0" class="poster__star" />
              {{ ratingText }}
            </span>
          </div>
        </div>
      </div>
    </NuxtLink>
    <button
      type="button"
      class="poster__more"
      :aria-label="t('selection.more')"
      aria-haspopup="menu"
      @click="onMenuButton"
    >
      <LIcon name="more" :size="16" :stroke="2.5" />
    </button>
  </div>
</template>

<style scoped>
.poster {
  position: relative;
  border-radius: var(--radius-m);
  overflow: hidden;
  transition: transform var(--dur-fast) var(--ease-out);
}
.poster:hover {
  transform: translateY(-2px);
}
.poster__media {
  position: relative;
  width: 100%;
  overflow: hidden;
  border-radius: inherit;
}
.poster__overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(
    to top,
    rgba(0, 0, 0, 0.88) 0%,
    rgba(0, 0, 0, 0.2) 50%,
    rgba(0, 0, 0, 0) 100%
  );
}
.poster__badge {
  position: absolute;
  top: 8px;
  left: 8px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 7px;
  border-radius: var(--radius-pill);
  background: rgba(8, 9, 12, 0.7);
  backdrop-filter: blur(6px);
  border: 1px solid color-mix(in srgb, var(--color-ok) 25%, transparent);
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.8px;
  color: var(--color-ok);
}
.poster__dot {
  width: 5px;
  height: 5px;
  border-radius: var(--radius-pill);
  background: var(--color-ok);
  animation: lumia-pulse 1.6s ease-in-out infinite;
}
.poster__info {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 14px 12px 11px;
}
.poster__title {
  overflow-wrap: anywhere;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.2px;
  line-height: 1.2;
  margin-bottom: 4px;
  color: #fff;
}
.poster__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 8px;
  font-size: 10.5px;
  letter-spacing: 0.5px;
  color: rgba(255, 255, 255, 0.72);
}
.poster__sep {
  width: 1px;
  height: 10px;
  background: rgba(255, 255, 255, 0.35);
}
.poster__spacer {
  flex: 1;
}
.poster__meta > span {
  white-space: nowrap;
}
.poster__rating {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--color-warn);
}
.poster__star {
  fill: var(--color-warn);
}
.poster__link {
  display: block;
  color: inherit;
}
.poster__more {
  position: absolute;
  top: 8px;
  right: 8px;
  display: inline-flex;
  padding: 7px;
  border-radius: var(--radius-s);
  background: rgba(8, 9, 12, 0.7);
  color: #fff;
  opacity: 0;
  transition: opacity var(--dur-fast);
}
.poster:hover .poster__more,
.poster__more:focus-visible {
  opacity: 1;
}
/* Without a mouse there is no hover. */
@media (hover: none) {
  .poster__more {
    opacity: 1;
  }
}
</style>
