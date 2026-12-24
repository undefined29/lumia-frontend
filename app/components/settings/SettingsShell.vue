<script setup lang="ts">
defineProps<{
  usersCount?: number | string | null
  tagsCount?: number | string | null
  charactersCount?: number | string | null
  /** End the page at the bottom of the window: its <SettingsTable> takes what is left. */
  fill?: boolean
}>()
</script>

<template>
  <div class="shell" :class="{ 'shell--fill': fill }">
    <SettingsNav
      :users-count="usersCount"
      :tags-count="tagsCount"
      :characters-count="charactersCount"
    />
    <div class="shell__main">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.shell {
  display: grid;
  grid-template-columns: 240px 1fr;
  min-height: calc(100dvh - var(--topnav-h));
}
.shell__main {
  padding: var(--space-7);
  min-width: 0;
}

@media (max-width: 768px) {
  .shell {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto 1fr;
  }
  .shell__main {
    padding: var(--space-4);
  }
}
</style>

<!-- Not scoped: "fill" lays out the page in the slot. On phones and in low windows the table
     would be a slit, so there the page scrolls as usual. -->
<style>
@media (min-width: 769px) and (min-height: 600px) {
  .shell--fill {
    height: calc(100dvh - var(--topnav-h));
    grid-template-rows: minmax(0, 1fr);
  }
  .shell--fill > .snav {
    overflow-y: auto;
  }
  /* From the page down to its table: columns that fit the window. Only the table gives way. */
  .shell--fill > .shell__main,
  .shell--fill > .shell__main > :first-child,
  .shell--fill > .shell__main .async-state {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .shell--fill > .shell__main > :first-child {
    flex: 1;
  }
  .shell--fill .stable {
    min-height: 0;
    overflow-y: auto;
  }
  .shell--fill .stable__head {
    top: 0;
  }
}
</style>
