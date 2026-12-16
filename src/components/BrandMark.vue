<script setup lang="ts">
import { useId } from "vue";

/** The FrameCraft mark: a framed window on the coral → violet signature. Decorative; the wordmark names it. */
const id = useId();
</script>

<template>
  <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient :id="`${id}-ember`" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#FF7A59" />
        <stop offset="0.45" stop-color="#FF5E7A" />
        <stop offset="1" stop-color="#9B6BFF" />
      </linearGradient>
    </defs>
    <rect width="32" height="32" rx="8" :fill="`url(#${id}-ember)`" />
    <rect
      x="8"
      y="9.5"
      width="16"
      height="13"
      rx="3"
      fill="none"
      stroke="#16131D"
      stroke-width="2.25"
    />
    <circle cx="20" cy="19" r="3" fill="#16131D" />
  </svg>
</template>
