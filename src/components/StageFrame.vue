<script setup lang="ts">
/**
 * The stage: a framed area on the cutting mat with crop marks at its corners. It is the one visual motif of
 * the app (the recording area, empty states, the preview), so it stays plain everywhere else.
 */
withDefaults(defineProps<{ aspect?: string }>(), { aspect: "16 / 9" });
</script>

<template>
  <div class="stage bg-mat relative rounded-sm" :style="{ aspectRatio: aspect }">
    <span class="mark tl" aria-hidden="true" />
    <span class="mark tr" aria-hidden="true" />
    <span class="mark bl" aria-hidden="true" />
    <span class="mark br" aria-hidden="true" />
    <div class="relative h-full w-full">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.stage {
  outline: 1px solid var(--border);
  outline-offset: -1px;
}
.mark {
  position: absolute;
  width: 22px;
  height: 22px;
  border-color: var(--crop);
  border-style: solid;
  border-width: 0;
}
.tl {
  top: -9px;
  left: -9px;
  border-top-width: 2px;
  border-left-width: 2px;
}
.tr {
  top: -9px;
  right: -9px;
  border-top-width: 2px;
  border-right-width: 2px;
}
.bl {
  bottom: -9px;
  left: -9px;
  border-bottom-width: 2px;
  border-left-width: 2px;
}
.br {
  bottom: -9px;
  right: -9px;
  border-bottom-width: 2px;
  border-right-width: 2px;
}
</style>
