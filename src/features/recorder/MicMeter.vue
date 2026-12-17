<script setup lang="ts">
import { Mic } from "@lucide/vue";
import { computed, toRef } from "vue";
import { useMicLevel } from "./useMicLevel";

/** The live microphone level for the top bar: a mic glyph and the recent readings as bars, as in the concept. */
const props = defineProps<{ stream: MediaStream | null }>();
const { level, history } = useMicLevel(toRef(props, "stream"));
const percent = computed(() => Math.round(level.value * 100));
</script>

<template>
  <div
    class="flex h-9 items-center gap-2 rounded-full border border-input px-3"
    role="meter"
    aria-label="Microphone level"
    :aria-valuenow="percent"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuetext="`${percent} percent`"
    data-testid="mic-meter"
  >
    <Mic class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    <span class="flex h-5 items-center gap-[2px]" aria-hidden="true">
      <span
        v-for="(v, i) in history"
        :key="i"
        class="w-[3px] rounded-full"
        :class="v > 0.85 ? 'bg-record' : 'bg-accent'"
        :style="{ height: `${Math.max(12, v * 100)}%`, opacity: 0.35 + v * 0.65 }"
      />
    </span>
  </div>
</template>
