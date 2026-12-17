<script setup lang="ts">
import { Mic, MicOff } from "@lucide/vue";
import { computed, ref, toRef } from "vue";
import { useMicLevel } from "./useMicLevel";
import { checkMic, recordingMic, startMicCheck, stopMicCheck } from "@/stores/live-mic";

/**
 * The live microphone level for the top bar, as in the concept: a mic button and the recent readings as bars.
 * Always shown; idle (flat bars) until a recording or a level check opens the microphone. The button starts
 * and stops a level check on its own.
 */
const props = defineProps<{ stream: MediaStream | null }>();
const { level, history } = useMicLevel(toRef(props, "stream"));
const percent = computed(() => Math.round(level.value * 100));
const failed = ref<string | null>(null);

async function toggle(): Promise<void> {
  if (checkMic.value) {
    stopMicCheck();
    return;
  }
  failed.value = null;
  try {
    await startMicCheck();
  } catch {
    failed.value = "The microphone could not be opened: allow it in the address bar.";
  }
}
</script>

<template>
  <div
    class="flex h-10 items-center gap-1 rounded-xl border border-input bg-background/40 pr-3 pl-1"
    :title="failed ?? undefined"
  >
    <button
      type="button"
      class="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-hover hover:text-foreground disabled:pointer-events-none aria-pressed:text-foreground"
      :aria-pressed="!!checkMic"
      :disabled="!!recordingMic"
      :aria-label="checkMic ? 'Stop the microphone check' : 'Check the microphone'"
      :aria-describedby="failed ? 'mic-failed' : undefined"
      @click="toggle"
    >
      <MicOff v-if="failed" class="size-4 text-destructive" aria-hidden="true" />
      <Mic v-else class="size-4" aria-hidden="true" />
    </button>
    <span v-if="failed" id="mic-failed" class="sr-only" role="alert">{{ failed }}</span>
    <span
      class="flex h-6 items-center gap-[2px]"
      role="meter"
      aria-label="Microphone level"
      :aria-valuenow="percent"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuetext="stream ? `${percent} percent` : 'Microphone off'"
      data-testid="mic-meter"
    >
      <span
        v-for="(v, i) in history"
        :key="i"
        class="w-[3px] rounded-full"
        :class="v > 0.85 ? 'bg-record' : 'bg-accent'"
        :style="{
          height: `${Math.max(stream ? 14 : 10 + ((i * 7) % 5) * 6, v * 100)}%`,
          opacity: stream ? 0.4 + v * 0.6 : 0.3,
        }"
      />
    </span>
  </div>
</template>
