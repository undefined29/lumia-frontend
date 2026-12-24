<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { hueGradient } from '~/utils/hue'

const props = withDefaults(
  defineProps<{ name: string; src?: string | null; hue?: number; size?: number }>(),
  { size: 28, hue: 200, src: undefined },
)
// Skip handle/hash prefixes so "@kostia" renders "K", not "@".
const initial = computed(
  () =>
    props.name
      ?.replace(/^[@#\s]+/, '')
      .charAt(0)
      .toUpperCase() || '?',
)
const fontSize = computed(() => Math.round(props.size * 0.45))

// The colour stands in for the picture only until it is there. Left under it,
// it shows through the anti-aliased rounded edge as a coloured fringe.
const loaded = ref(false)
watch(
  () => props.src,
  () => {
    loaded.value = false
  },
)
</script>

<template>
  <span
    class="avatar"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      background: loaded ? undefined : hueGradient(hue, 'avatar'),
      fontSize: `${fontSize}px`,
    }"
  >
    <LSmallImg
      v-if="src"
      :src="src"
      :size="size"
      :alt="name"
      class="avatar__img"
      @load="loaded = true"
    />
    <span v-else aria-hidden="true">{{ initial }}</span>
  </span>
</template>

<style scoped>
.avatar {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  color: #fff;
  font-weight: 700;
  flex-shrink: 0;
  overflow: hidden;
}
.avatar__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
