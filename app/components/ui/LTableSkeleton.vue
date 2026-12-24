<script setup lang="ts">
// Stands in for a <LTable> that is loading: the same frame, head and height of the rows.
withDefaults(defineProps<{ rowHeight: number; rows?: number; checks?: boolean }>(), {
  rows: 12,
  checks: false,
})
// Texts are not all equally long.
const WIDTHS = ['62%', '45%', '70%', '52%', '38%']
</script>

<template>
  <div class="tskel" role="status" aria-busy="true">
    <div class="tskel__head"><LSkeleton width="90px" height="9px" /></div>
    <div v-for="n in rows" :key="n" class="tskel__row" :style="{ height: `${rowHeight}px` }">
      <LSkeleton v-if="checks" width="18px" height="18px" radius="5px" />
      <LSkeleton
        :width="`${Math.round(((rowHeight - 10) * 16) / 9)}px`"
        :height="`${rowHeight - 10}px`"
        radius="5px"
      />
      <span class="tskel__text">
        <LSkeleton :width="WIDTHS[n % WIDTHS.length]" height="13px" />
        <LSkeleton v-if="rowHeight >= 52" width="30%" height="9px" />
      </span>
      <LSkeleton v-for="cell in 3" :key="cell" class="tskel__cell" width="76px" height="11px" />
    </div>
  </div>
</template>

<style scoped>
.tskel {
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-m);
  background: var(--color-bg2);
}
.tskel__head {
  display: flex;
  align-items: center;
  height: 37px;
  padding: 0 16px;
  border-bottom: 1px solid var(--color-border);
}
.tskel__row {
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 0 16px;
  border-bottom: 1px solid var(--color-border);
}
.tskel__row:last-child {
  border-bottom: 0;
}
.tskel__row > * {
  flex-shrink: 0;
}
.tskel__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
@media (max-width: 768px) {
  .tskel__row {
    gap: 12px;
    padding: 0 12px;
  }
  .tskel__cell {
    display: none;
  }
}
</style>
