<script setup lang="ts">
import { ref, onMounted } from 'vue'
import type { ImageView } from '~/types/view'
import { hueGradient } from '~/utils/hue'

// One image on the image page's stage: blurred thumbnail first, then the full
// file fades in over it. Its own component so that, while the stage slides to
// the next image, the outgoing one keeps its loaded state instead of flashing
// back to the placeholder.
defineProps<{ view: ImageView }>()
const emit = defineEmits<{ enlarge: [] }>()

const fullEl = ref<HTMLImageElement | null>(null)
const fullLoaded = ref(false)
onMounted(() => {
  if (fullEl.value?.complete && fullEl.value.naturalWidth > 0) fullLoaded.value = true
})
</script>

<template>
  <div class="isf">
    <template v-if="view.url">
      <img
        v-if="view.thumbUrl"
        :src="view.thumbUrl"
        :width="view.width"
        :height="view.height"
        alt=""
        aria-hidden="true"
        class="isf__img isf__img--ph"
        :class="{ 'isf__img--ph-hidden': fullLoaded }"
      />
      <img
        ref="fullEl"
        :src="view.url"
        :width="view.width"
        :height="view.height"
        :alt="view.seriesTitle ?? ''"
        class="isf__img isf__img--full"
        :class="{ 'isf__img--in': fullLoaded }"
        decoding="async"
        :draggable="false"
        @load="fullLoaded = true"
        @click="emit('enlarge')"
      />
    </template>
    <div
      v-else
      class="isf__frame"
      :style="{ aspectRatio: String(view.aspectRatio), background: hueGradient(view.hue) }"
    />
  </div>
</template>

<style scoped>
.isf {
  grid-area: 1 / 1;
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
.isf__img {
  grid-area: 1 / 1;
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  min-width: 0;
  min-height: 0;
  object-fit: contain;
  border-radius: var(--radius-m);
}
.isf__img--full {
  cursor: zoom-in;
  box-shadow: var(--shadow-modal);
  opacity: 0;
  transition: opacity 0.5s var(--ease-out);
}
.isf__img--in {
  opacity: 1;
}
.isf__img--ph {
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: blur(14px);
  transition: opacity 0.25s var(--ease-out);
  /* Decorative low-res preview: never intercept the native "Copy image"
     context menu, which would otherwise copy the thumbnail. */
  pointer-events: none;
}
.isf__img--ph-hidden {
  opacity: 0;
  transition: opacity 0.4s var(--ease-out) 0.45s;
}
.isf__frame {
  grid-area: 1 / 1;
  position: relative;
  width: min(100%, 70vh);
  max-width: 100%;
  max-height: 100%;
  border-radius: var(--radius-m);
  overflow: hidden;
  box-shadow: var(--shadow-modal);
}
</style>
