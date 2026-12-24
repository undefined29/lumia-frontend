<script setup lang="ts">
import { ref, watch } from 'vue'

// A dialog with fields, "Save", and "Delete" that asks before it does.

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    submitLabel: string
    submitIcon?: string
    canSubmit?: boolean
    saving?: boolean
    error?: string | null
    /** Shows "Delete"; the question is asked before it is emitted. */
    deleteLabel?: string
    deleteQuestion?: string
    deleting?: boolean
    maxWidth?: number
  }>(),
  {
    submitIcon: 'check',
    canSubmit: true,
    saving: false,
    error: null,
    deleteLabel: undefined,
    deleteQuestion: undefined,
    deleting: false,
    maxWidth: 480,
  },
)
const emit = defineEmits<{ submit: []; delete: []; close: [] }>()

const { t } = useI18n()
const titleId = useId()
const confirming = ref(false)
watch(
  () => props.open,
  () => (confirming.value = false),
)

function onSubmit(): void {
  if (props.canSubmit && !props.saving && !props.deleting && !confirming.value) emit('submit')
}
function onClose(): void {
  if (confirming.value) confirming.value = false
  else emit('close')
}
</script>

<template>
  <LModal
    :open="open"
    :max-width="maxWidth"
    :labelled-by="titleId"
    @close="onClose"
    @submit="onSubmit"
  >
    <LDialogHead :title-id="titleId" @close="emit('close')">{{ title }}</LDialogHead>
    <div class="fmodal__body">
      <slot />
      <p v-if="error" class="fmodal__error" role="alert">{{ error }}</p>
    </div>
    <footer v-if="confirming" class="fmodal__foot">
      <p class="fmodal__question">{{ deleteQuestion }}</p>
      <LButton variant="ghost" :disabled="deleting" @click="confirming = false">
        {{ t('common.cancel') }}
      </LButton>
      <LButton variant="danger" icon="trash" :loading="deleting" @click="emit('delete')">
        {{ t('common.delete') }}
      </LButton>
    </footer>
    <footer v-else class="fmodal__foot">
      <LButton
        v-if="deleteLabel"
        variant="danger"
        size="sm"
        icon="trash"
        @click="confirming = true"
      >
        {{ deleteLabel }}
      </LButton>
      <span class="fmodal__spacer" />
      <LButton variant="ghost" :disabled="saving" @click="emit('close')">
        {{ t('common.cancel') }}
      </LButton>
      <LButton
        variant="primary"
        :icon="submitIcon"
        :loading="saving"
        :disabled="!canSubmit"
        @click="onSubmit"
      >
        {{ submitLabel }}
      </LButton>
    </footer>
  </LModal>
</template>

<style scoped>
.fmodal__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px 22px;
  overflow-y: auto;
}
.fmodal__error {
  font-size: 12.5px;
  color: var(--color-err);
}
.fmodal__foot {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 22px;
  border-top: 1px solid var(--color-border);
}
.fmodal__spacer {
  flex: 1;
}
.fmodal__question {
  flex: 1;
  font-size: 13px;
  line-height: 1.45;
  color: var(--color-text2);
}
@media (max-width: 480px) {
  /* With "Delete" three buttons do not fit in a row: saving gets one of its own, on top. */
  .fmodal__foot:has(> :nth-child(4)) {
    flex-wrap: wrap-reverse;
  }
  .fmodal__foot:has(> :nth-child(4)) .fmodal__spacer {
    display: none;
  }
  .fmodal__foot:has(> :nth-child(4)) > * {
    flex: 1 0 40%;
  }
  .fmodal__foot:has(.fmodal__question) {
    flex-wrap: wrap;
    justify-content: flex-end;
  }
  .fmodal__question {
    flex-basis: 100%;
  }
}
</style>
<!-- Not scoped: the fields are written in the dialogs. -->
<style>
.finput {
  display: block;
  width: 100%;
  min-width: 0;
  height: 40px;
  padding: 0 12px;
  background: var(--color-surface2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-m);
  font: inherit;
  font-size: 13.5px;
  color: var(--color-text);
  color-scheme: inherit;
  outline: none;
}
.finput:focus {
  background: var(--color-surface3);
  border-color: var(--color-border-hi);
}
.frow {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 14px;
}
</style>
