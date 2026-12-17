<script setup lang="ts">
/**
 * The stage: the dark, framed well the recording sits in, with a hairline inner edge and a large soft shadow. It
 * frames the recording area, the preview and empty states, and nothing else, so it keeps its meaning: "the picture".
 */
withDefaults(defineProps<{ aspect?: string; bare?: boolean }>(), { aspect: "16 / 9" });
</script>

<template>
  <div
    :class="
      bare
        ? ''
        : 'stage-well rounded-[1.25rem] p-2 shadow-[var(--stage-shadow)] sm:rounded-[1.75rem] sm:p-4 lg:p-6'
    "
  >
    <div
      class="relative overflow-hidden"
      :class="bare ? '' : 'rounded-xl sm:rounded-2xl'"
      :style="{ aspectRatio: aspect }"
    >
      <slot />
    </div>
  </div>
</template>

<style scoped>
/* The dark rounded frame around the canvas, as in the concept: a raised well with a hairline edge. */
.stage-well {
  background: linear-gradient(
    180deg,
    color-mix(in oklab, var(--stage) 80%, var(--card)),
    var(--stage)
  );
  box-shadow:
    inset 0 0 0 1px color-mix(in oklab, var(--foreground) 12%, transparent),
    var(--stage-shadow);
}
</style>
