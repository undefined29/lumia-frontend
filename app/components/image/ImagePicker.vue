<script setup lang="ts">
import { ref } from 'vue'
import type { AvatarChoice, ImageView } from '~/types/view'
import type { GalleryQuery } from '~/types/image'
import { useInfiniteList } from '~/composables/useInfiniteList'

// Images to choose one from, cropped the way it will be.

const props = withDefaults(
  defineProps<{
    query: GalleryQuery
    /** What is left with the switch above the images. */
    narrowed: GalleryQuery
    narrowLabel: string
    /** The switch is on at first. */
    narrow?: boolean
    pickLabel: string
    currentId: string | null
    /** Width to height of an item. */
    aspect?: number
  }>(),
  { narrow: false, aspect: 1 },
)
const emit = defineEmits<{ pick: [AvatarChoice] }>()

const PAGE_SIZE = 60

const { api } = useApi()
const { toImageView } = useAdapters()

const narrowOn = ref(props.narrow)

const list = useInfiniteList<ImageView>({
  limit: PAGE_SIZE,
  getId: (image) => image.id,
  fetchPage: async ({ lastSeenId, limit }) => {
    const { images } = await api.gallery({
      ...(narrowOn.value ? props.narrowed : props.query),
      limit,
      ...(lastSeenId ? { lastSeenId } : {}),
    })
    return { items: images.map((image) => toImageView(image)) }
  },
  watch: [narrowOn],
})

const scroller = ref<HTMLElement | null>(null)
const end = ref<HTMLElement | null>(null)
useLoadMore(
  end,
  () => list.hasMore.value && !list.loadingMore.value,
  () => void list.loadMore(),
  () => ({ root: scroller.value, rootMargin: '600px' }),
)
</script>

<template>
  <div class="avp">
    <button
      type="button"
      class="avp__solo"
      :class="{ 'avp__solo--on': narrowOn }"
      :aria-pressed="narrowOn"
      @click="narrowOn = !narrowOn"
    >
      <LIcon v-if="narrowOn" name="check" :size="12" :stroke="2.5" />
      {{ narrowLabel }}
    </button>

    <div ref="scroller" class="avp__scroll">
      <LAsyncState :status="list.status.value" :error="list.error.value" @retry="list.retry()">
        <div class="avp__grid" :style="{ '--item': aspect > 1 ? '148px' : '104px' }">
          <button
            v-for="image in list.items.value"
            :key="image.id"
            type="button"
            class="avp__item"
            :class="{ 'avp__item--current': image.id === currentId }"
            :aria-pressed="image.id === currentId"
            :aria-label="pickLabel"
            :style="{ aspectRatio: String(aspect) }"
            @click="emit('pick', { imageId: image.id, url: image.thumbUrl })"
          >
            <LImage
              :src="image.thumbUrl"
              :hue="image.hue"
              alt=""
              variant="avatar"
              :aspect-ratio="aspect"
            />
          </button>
        </div>
        <div v-if="list.loadingMore.value" class="avp__more" role="status">
          <LSpinner :size="18" />
        </div>
        <span ref="end" />
      </LAsyncState>
    </div>
  </div>
</template>

<style scoped>
.avp {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
  padding: 16px 22px 22px;
  min-height: 0;
}
.avp__solo {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  font-size: 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border);
  color: var(--color-text2);
  transition: background var(--dur-fast);
}
.avp__solo:hover {
  background: var(--color-surface2);
}
.avp__solo--on,
.avp__solo--on:hover {
  background: var(--color-accent);
  border-color: var(--color-accent);
  color: var(--color-accent-contrast);
  font-weight: 600;
}
/* A fixed height: the dialog must not jump while the images load. */
.avp__scroll {
  width: 100%;
  height: min(56dvh, 460px);
  overflow-y: auto;
}
.avp__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(var(--item), 1fr));
  gap: 8px;
  padding: 3px;
}
.avp__item {
  padding: 0;
  border-radius: var(--radius-m);
  overflow: hidden;
  outline: 2px solid transparent;
  outline-offset: 1px;
  transition: outline-color var(--dur-fast);
}
.avp__item:hover {
  outline-color: var(--color-border-hi);
}
.avp__item--current,
.avp__item--current:hover {
  outline-color: var(--color-accent);
}
.avp__more {
  display: flex;
  justify-content: center;
  padding: 14px;
}
</style>
