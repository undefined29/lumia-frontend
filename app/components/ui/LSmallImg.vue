<script setup lang="ts">
import { ref, watch } from 'vue'
import { downscaledSquare } from '~/utils/downscale'

// An <img> for small square/round slots (avatars). Shows the original at
// once, then swaps in a copy shrunk to the slot size so it is not jagged.
const props = defineProps<{ src: string; size: number; alt?: string }>()

const cdnBase = String(useRuntimeConfig().public.baseCdnUrl || '')
const shown = ref(props.src)

watch(
  () => [props.src, props.size] as const,
  ([src, size]) => {
    shown.value = src
    void downscaledSquare(src, size, cdnBase).then((url) => {
      if (url && props.src === src) shown.value = url
    })
  },
  { immediate: true },
)
</script>

<template>
  <img :src="shown" :alt="alt ?? ''" draggable="false" />
</template>
