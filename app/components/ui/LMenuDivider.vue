<template>
  <div class="lmenu-divider" role="separator" />
</template>

<style scoped>
.lmenu-divider {
  height: 1px;
  margin: 4px 6px;
  background: var(--color-border);
}
/* A group above or below it may be missing. */
.lmenu-divider:first-child,
.lmenu-divider:last-child,
.lmenu-divider + .lmenu-divider {
  display: none;
}
</style>
