<script setup lang="ts">
import { ref, watch } from 'vue'
import type { RetagMode } from '~/types/image'

const props = defineProps<{ open: boolean; count: number; loading?: boolean }>()
const emit = defineEmits<{ start: [RetagMode]; close: [] }>()

const { t } = useI18n()

const MODES: RetagMode[] = ['add', 'replace']
const mode = ref<RetagMode>('add')
watch(
  () => props.open,
  (open) => {
    if (open) mode.value = 'add'
  },
)
</script>

<template>
  <LModal
    :open="open"
    :max-width="460"
    labelled-by="retag-title"
    @close="emit('close')"
    @submit="emit('start', mode)"
  >
    <div class="retag">
      <h2 id="retag-title" class="retag__title">{{ t('retag.title') }}</h2>
      <p class="retag__sub">{{ t('selection.appliesTo', { n: count }, count) }}</p>
      <div class="retag__modes" role="radiogroup" aria-labelledby="retag-title">
        <label
          v-for="option in MODES"
          :key="option"
          class="retag__mode"
          :class="{ 'retag__mode--on': option === mode }"
        >
          <input v-model="mode" type="radio" name="retag-mode" :value="option" />
          <span>
            <span class="retag__name">{{ t(`retag.${option}`) }}</span>
            <span class="retag__hint">{{ t(`retag.${option}Hint`) }}</span>
          </span>
        </label>
      </div>
      <div class="retag__actions">
        <LButton variant="ghost" @click="emit('close')">{{ t('common.cancel') }}</LButton>
        <LButton variant="primary" :loading="loading" @click="emit('start', mode)">
          {{ t('retag.start') }}
        </LButton>
      </div>
    </div>
  </LModal>
</template>

<style scoped>
.retag {
  padding: 22px;
}
.retag__title {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.2px;
}
.retag__sub {
  margin-top: 6px;
  font-size: 13px;
  color: var(--color-muted);
}
.retag__modes {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-top: var(--space-4);
}
.retag__mode {
  display: flex;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-m);
  cursor: pointer;
}
.retag__mode:hover,
.retag__mode--on {
  background: var(--color-surface2);
  border-color: var(--color-border-hi);
}
.retag__mode input {
  flex-shrink: 0;
  margin: 2px 0 0;
  accent-color: var(--color-accent);
}
.retag__name,
.retag__hint {
  display: block;
}
.retag__name {
  font-size: 13.5px;
  font-weight: 500;
}
.retag__hint {
  margin-top: 3px;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--color-muted);
}
.retag__actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}
</style>
