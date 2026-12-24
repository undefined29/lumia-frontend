<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { hueGradient } from '~/utils/hue'
import { shownBefore } from '~/utils/shownImages'

const props = withDefaults(
  defineProps<{
    src?: string | null
    placeholder?: string | null
    alt?: string
    hue?: number
    aspectRatio?: number
    variant?: 'card' | 'poster' | 'banner' | 'avatar'
    cover?: boolean
  }>(),
  {
    hue: 200,
    variant: 'card',
    cover: true,
    alt: '',
    src: undefined,
    placeholder: undefined,
    aspectRatio: undefined,
  },
)

const imgEl = ref<HTMLImageElement | null>(null)
const failed = ref(false)
const loaded = ref(false)
const known = ref(!!props.src && shownBefore.has(props.src))

const showImage = computed(() => !!props.src && !failed.value)
const showPlaceholder = computed(() => !!props.placeholder && !loaded.value && !failed.value)
const fallback = computed(() => hueGradient(props.hue, props.variant))
const objectFit = computed(() => (props.cover ? 'cover' : 'contain'))

function onLoad(): void {
  loaded.value = true
  if (props.src) shownBefore.add(props.src)
}
function onError(): void {
  failed.value = true
}

watch(
  () => props.src,
  () => {
    loaded.value = false
    failed.value = false
    known.value = !!props.src && shownBefore.has(props.src)
  },
)

onMounted(() => {
  if (imgEl.value?.complete && imgEl.value.naturalWidth > 0) onLoad()
})
</script>

<template>
  <div class="img" :style="{ aspectRatio: aspectRatio ? String(aspectRatio) : undefined }">
    <span
      class="img__fill"
      :class="{ 'img__fill--off': loaded && cover }"
      :style="{ background: fallback }"
      aria-hidden="true"
    />
    <img
      v-if="showPlaceholder"
      :src="placeholder!"
      alt=""
      aria-hidden="true"
      class="img__ph"
      :style="{ objectFit }"
    />
    <img
      v-if="showImage"
      ref="imgEl"
      :src="src!"
      :alt="alt"
      :loading="known ? 'eager' : 'lazy'"
      :decoding="known ? 'sync' : 'async'"
      :draggable="false"
      class="img__el"
      :class="{ 'img__el--loaded': loaded, 'img__el--known': known }"
      :style="{ objectFit }"
      @load="onLoad"
      @error="onError"
    />
  </div>
</template>

<style scoped>
.img {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
/* The colour stands in for the image only until it has faded in (hence the
   delay). Left under it, it shows through the anti-aliased rounded corners of
   the parent as a coloured fringe. */
.img__fill {
  position: absolute;
  inset: 0;
}
.img__fill--off {
  visibility: hidden;
  transition: visibility 0s var(--dur-base);
}
.img__ph,
.img__el {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  user-select: none;
}
.img__ph {
  filter: blur(12px);
  transform: scale(1.06);
}
.img__el {
  opacity: 0;
  transition: opacity var(--dur-base) var(--ease-out);
}
.img__el--known {
  opacity: 1;
  transition: none;
}
.img__el--loaded {
  opacity: 1;
}
</style>
