<script setup lang="ts">
/**
 * The stage: the dark, framed well the recording sits in, with a hairline inner edge and a large soft shadow. It
 * frames the recording area, the preview and empty states, and nothing else, so it keeps its meaning: "the picture".
 */
withDefaults(defineProps<{ aspect?: string }>(), { aspect: "16 / 9" });
</script>

<template>
  <div
    class="rounded-2xl bg-stage p-2 shadow-[var(--stage-shadow)] ring-1 ring-border ring-inset sm:p-3"
  >
    <div class="relative overflow-hidden rounded-xl" :style="{ aspectRatio: aspect }">
      <slot />
    </div>
  </div>
</template>
