<script setup lang="ts">
import { ref } from 'vue'
import type { AvatarChoice, ImageView } from '~/types/view'
import { useInfiniteList } from '~/composables/useInfiniteList'

// The images with the character's tag, cropped the way an avatar will be.

const props = defineProps<{ tagName: string; currentId: string | null }>()
const emit = defineEmits<{ pick: [AvatarChoice] }>()

const PAGE_SIZE = 60
const SOLO_TAG = 'solo'

const { t } = useI18n()
const { api } = useApi()
const { toImageView } = useAdapters()

// The crop is the middle of the image: with several characters in it, often someone else.
const soloOnly = ref(false)

const list = useInfiniteList<ImageView>({
  limit: PAGE_SIZE,
  getId: (image) => image.id,
  fetchPage: async ({ lastSeenId, limit }) => {
    const { images } = await api.gallery({
      tags: soloOnly.value ? [props.tagName, SOLO_TAG] : [props.tagName],
      limit,
      ...(lastSeenId ? { lastSeenId } : {}),
    })
    return { items: images.map((image) => toImageView(image)) }
  },
  watch: [soloOnly],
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
      :class="{ 'avp__solo--on': soloOnly }"
      :aria-pressed="soloOnly"
      @click="soloOnly = !soloOnly"
    >
      <LIcon v-if="soloOnly" name="check" :size="12" :stroke="2.5" />
      {{ t('charEdit.soloOnly') }}
    </button>

    <div ref="scroller" class="avp__scroll">
      <LAsyncState :status="list.status.value" :error="list.error.value" @retry="list.retry()">
        <div class="avp__grid">
          <button
            v-for="image in list.items.value"
            :key="image.id"
            type="button"
            class="avp__item"
            :class="{ 'avp__item--current': image.id === currentId }"
            :aria-pressed="image.id === currentId"
            :aria-label="t('charEdit.pickAvatar')"
            @click="emit('pick', { imageId: image.id, url: image.thumbUrl })"
          >
            <LImage
              :src="image.thumbUrl"
              :hue="image.hue"
              alt=""
              variant="avatar"
              :aspect-ratio="1"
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
  grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  gap: 8px;
  padding: 3px;
}
.avp__item {
  padding: 0;
  aspect-ratio: 1;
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
