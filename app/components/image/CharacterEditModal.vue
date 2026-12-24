<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import type { AvatarChoice, CharacterEdit, CharacterView } from '~/types/view'
import { formatCount } from '~/utils/format'
import { categoryColorVar } from '~/utils/tags'

const props = withDefaults(
  defineProps<{
    character: CharacterView | null
    open: boolean
    /** Only the tag is known so far; the rest of the character is on its way. */
    loading?: boolean
  }>(),
  { loading: false },
)

const emit = defineEmits<{
  save: [CharacterEdit]
  delete: []
  close: []
}>()

const { t, locale } = useI18n()

// The dialog shows the images to choose the avatar from, or asks about deleting, in place:
// closing either goes back to the form with everything typed so far.
const picking = ref(false)
const confirming = ref(false)

const displayName = ref('')
const tagName = ref('')
const color = ref<string | null | undefined>()
const avatar = ref<AvatarChoice | null>(null)

watch(
  () => [props.open, props.loading, props.character?.id] as const,
  ([isOpen]) => {
    if (!isOpen || !props.character) return
    displayName.value = props.character.displayName
    tagName.value = props.character.tagName
    color.value = props.character.color
    avatar.value = null
    picking.value = false
    confirming.value = false
  },
  { immediate: true },
)
// Arrives after the dialog has opened when the list did not have it.
watch(
  () => props.character?.color,
  (known) => {
    if (color.value === undefined) color.value = known
  },
)

const usedInCount = computed(() => props.character?.usedInCount ?? 0)
const usedInLabel = computed(() => formatCount(usedInCount.value, locale.value))

// Only an existing character can get an avatar: it is saved in the character, not in the tag.
const canPick = computed(() => !!props.character?.id && !props.loading)
const avatarButton = ref<HTMLElement | null>(null)

function backToForm(): void {
  picking.value = false
  confirming.value = false
  void nextTick(() => avatarButton.value?.focus())
}
function onPick(choice: AvatarChoice): void {
  avatar.value = choice.imageId === props.character?.coverImageId ? null : choice
  backToForm()
}
function onClose(): void {
  if (picking.value || confirming.value) backToForm()
  else emit('close')
}

function onSave(): void {
  if (props.loading || picking.value) return
  const display = displayName.value.trim()
  const tag = tagName.value.trim()
  if (!display || !tag) return
  emit('save', { displayName: display, tagName: tag, color: color.value, avatar: avatar.value })
}
</script>

<template>
  <LModal
    :open="open"
    :max-width="560"
    labelled-by="chareditor-title"
    @close="onClose"
    @submit="onSave"
  >
    <header class="ce__head">
      <button
        v-if="picking"
        type="button"
        class="ce__close ce__back"
        :aria-label="t('common.back')"
        @click="backToForm"
      >
        <LIcon name="chevL" :size="16" :stroke="2" />
      </button>
      <span id="chareditor-title" class="ce__eyebrow mono">{{
        picking ? t('charEdit.pickAvatar') : t('charEdit.title')
      }}</span>
      <span class="ce__spacer" />
      <button
        type="button"
        class="ce__close"
        :aria-label="t('common.close')"
        @click="emit('close')"
      >
        <LIcon name="x" :size="16" :stroke="2" />
      </button>
    </header>

    <CharacterAvatarPicker
      v-if="picking && character"
      :tag-name="character.tagName"
      :current-id="avatar?.imageId ?? character.coverImageId"
      @pick="onPick"
    />

    <div v-else class="ce__body">
      <div class="ce__avatar-col">
        <span class="ce__label mono">{{ t('charEdit.avatar') }}</span>
        <button
          ref="avatarButton"
          type="button"
          class="ce__avatar"
          :disabled="!canPick"
          :aria-label="t('charEdit.pickAvatar')"
          @click="picking = true"
        >
          <LSkeleton v-if="loading" height="100%" radius="0" />
          <LImage
            v-else
            :src="avatar?.url ?? character?.avatarUrl"
            :hue="character?.hue ?? 200"
            :alt="character?.displayName ?? ''"
            variant="avatar"
            :aspect-ratio="1"
          />
          <span v-if="canPick" class="ce__avatar-change">
            <LIcon name="picture" :size="13" />
            {{ t('charEdit.changeAvatar') }}
          </span>
        </button>
      </div>

      <div class="ce__fields">
        <LField :label="t('charEdit.displayName')" :hint="t('charEdit.displayNameHint')">
          <LSkeleton v-if="loading" height="38px" radius="var(--radius-m)" />
          <input
            v-else
            v-model="displayName"
            class="ce__input"
            :aria-label="t('charEdit.displayName')"
          />
        </LField>

        <LField :label="t('charEdit.tagName')" :hint="t('charEdit.tagNameHint')">
          <input v-model="tagName" class="ce__input mono" :aria-label="t('charEdit.tagName')" />
        </LField>

        <!-- Until the colour is known, nothing rather than a wrong one. -->
        <LColorField
          class="ce__color"
          :class="{ 'ce__color--unknown': color === undefined }"
          :model-value="color ?? null"
          :default-color="categoryColorVar('character')"
          @update:model-value="color = $event"
        />

        <LSkeleton v-if="loading" height="56px" radius="var(--radius-s)" />
        <div v-else class="ce__usage">
          <span class="ce__usage-badge mono">{{ usedInLabel }}</span>
          <div class="ce__usage-text">
            <span class="ce__usage-title">{{ t('charEdit.usedIn', { count: usedInCount }) }}</span>
            <span class="ce__usage-sub mono">{{ t('charEdit.usedInSub') }}</span>
          </div>
        </div>
      </div>
    </div>

    <footer v-if="confirming" class="ce__footer ce__footer--question">
      <p class="ce__question">
        {{ t('charEdit.deleteQuestion', { name: character?.displayName ?? '' }) }}
      </p>
      <LButton variant="ghost" @click="backToForm">{{ t('common.cancel') }}</LButton>
      <LButton variant="danger" icon="trash" @click="emit('delete')">
        {{ t('common.delete') }}
      </LButton>
    </footer>
    <footer v-else-if="!picking" class="ce__footer">
      <LButton v-if="canPick" variant="danger" size="sm" icon="trash" @click="confirming = true">
        {{ t('charEdit.deleteCharacter') }}
      </LButton>
      <span class="ce__spacer" />
      <LButton variant="ghost" @click="emit('close')">{{ t('common.cancel') }}</LButton>
      <LButton variant="primary" icon="check" :disabled="loading" @click="onSave">{{
        t('common.save')
      }}</LButton>
    </footer>
  </LModal>
</template>

<style scoped>
.ce__head {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: 16px 22px;
  border-bottom: 1px solid var(--color-border);
}
.ce__eyebrow {
  font-size: 10.5px;
  letter-spacing: 1.2px;
  text-transform: uppercase;
}
.ce__spacer {
  flex: 1;
}
.ce__close {
  color: var(--color-muted);
  padding: 6px;
  border-radius: var(--radius-s);
}
.ce__close:hover {
  color: var(--color-text);
}
.ce__body {
  display: grid;
  grid-template-columns: 120px 1fr;
  gap: 22px;
  padding: 22px;
  overflow-y: auto;
}
.ce__avatar-col {
  display: flex;
  flex-direction: column;
}
.ce__label {
  font-size: 10px;
  color: var(--color-muted);
  letter-spacing: 1px;
  text-transform: uppercase;
  margin-bottom: var(--space-2);
}
.ce__back {
  margin-left: -8px;
}
.ce__avatar {
  position: relative;
  padding: 0;
  width: 120px;
  height: 120px;
  border-radius: var(--radius-m);
  border: 1px solid var(--color-border);
  overflow: hidden;
  transition: border-color var(--dur-fast);
}
.ce__avatar:disabled {
  cursor: default;
}
.ce__avatar:hover:not(:disabled) {
  border-color: var(--color-muted);
}
/* Always there and not only under the mouse: phones have no hover. */
.ce__avatar-change {
  position: absolute;
  inset: auto 0 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 6px 4px;
  font-size: 11.5px;
  color: #fff;
  background: rgba(8, 9, 12, 0.68);
}
.ce__question {
  flex: 1;
  font-size: 13px;
  line-height: 1.4;
  color: var(--color-text2);
}
.ce__fields {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
}
.ce__input {
  width: 100%;
  height: 38px;
  padding: 0 12px;
  background: var(--color-surface2);
  border: 1px solid var(--color-border-hi);
  border-radius: var(--radius-m);
  color: var(--color-text);
  font-size: 14px;
}
.ce__input:focus {
  outline: none;
  border-color: var(--color-accent-text);
}
.ce__color {
  transition: opacity var(--dur-base) var(--ease-out);
}
.ce__color--unknown {
  opacity: 0;
  pointer-events: none;
}
.ce__usage {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: var(--radius-s);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
}
.ce__usage-badge {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 26px;
  height: 26px;
  padding: 0 8px;
  border-radius: 13px;
  background: color-mix(in srgb, var(--cat-character) 13%, transparent);
  color: var(--cat-character);
  font-weight: 700;
  font-size: 11px;
  white-space: nowrap;
  flex-shrink: 0;
}
.ce__usage-text {
  display: flex;
  flex-direction: column;
}
.ce__usage-title {
  font-size: 12.5px;
}
.ce__usage-sub {
  font-size: 10.5px;
  color: var(--color-muted);
  letter-spacing: 0.4px;
}
.ce__footer {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 22px;
  border-top: 1px solid var(--color-border);
}
@media (max-width: 768px) {
  /* Three buttons do not fit in a row: saving gets one of its own. */
  .ce__footer {
    flex-wrap: wrap-reverse;
  }
  .ce__footer .ce__spacer {
    display: none;
  }
  .ce__footer > * {
    flex: 1 0 40%;
  }
  .ce__footer--question {
    flex-wrap: wrap;
  }
  .ce__footer .ce__question {
    flex-basis: 100%;
  }
  .ce__body {
    grid-template-columns: 1fr;
  }
}
</style>
