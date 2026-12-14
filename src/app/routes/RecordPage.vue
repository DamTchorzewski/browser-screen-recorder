<script setup lang="ts">
import { CircleCheck, CircleMinus, CircleX, Pause, Play, Square } from "@lucide/vue";
import { storeToRefs } from "pinia";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { onBeforeRouteLeave, useRouter } from "vue-router";
import StageFrame from "@/components/StageFrame.vue";
import { Button } from "@/components/ui/button";
import RecorderSetup from "@/features/recorder/RecorderSetup.vue";
import { browserEnv, canRecord, probeCapabilities } from "@/lib/capabilities";
import { formatTimecode } from "@/lib/format";
import { grabThumbnail } from "@/lib/thumbnail";
import { useRecorderStore } from "@/stores/recorder";

const capabilities = probeCapabilities(browserEnv());
const ready = canRecord(capabilities);

const router = useRouter();
const recorder = useRecorderStore();
const { phase, error, countdown, elapsedMs, capture } = storeToRefs(recorder);

const screenVideo = ref<HTMLVideoElement | null>(null);
const cameraVideo = ref<HTMLVideoElement | null>(null);
const live = computed(() => phase.value === "recording" || phase.value === "paused");

watch(
  [capture, screenVideo, cameraVideo],
  ([c, screen, camera]) => {
    if (screen) screen.srcObject = c ? new MediaStream(c.screen.getVideoTracks()) : null;
    if (camera) camera.srcObject = c?.camera ?? null;
  },
  { flush: "post" },
);

onMounted(() => {
  recorder.setThumbnailSource(() =>
    screenVideo.value ? grabThumbnail(screenVideo.value) : Promise.resolve(null),
  );
});
onBeforeUnmount(() => {
  recorder.setThumbnailSource(null);
});
onBeforeRouteLeave(() => {
  if (phase.value === "countdown") recorder.cancel();
  if (live.value)
    return window.confirm("Stop and save the recording before leaving?") && stopAndOpen();
  return true;
});

async function stopAndOpen(): Promise<boolean> {
  const id = await recorder.stop();
  if (id) await router.push({ name: "project", params: { id } });
  return false;
}

const status = computed(() => {
  switch (phase.value) {
    case "starting":
      return "Choose a screen, window or tab in the browser's dialog.";
    case "countdown":
      return `Recording starts in ${countdown.value}.`;
    case "recording":
      return "Recording.";
    case "paused":
      return "Paused.";
    case "saving":
      return "Saving the recording.";
    default:
      return "";
  }
});
</script>

<template>
  <div class="mx-auto flex max-w-6xl flex-col gap-8">
    <div class="flex flex-col gap-2">
      <h1 class="font-expanded text-3xl md:text-4xl">Record</h1>
      <p v-if="!ready" class="max-w-[60ch] text-muted-foreground">
        This browser is missing a feature recording needs. Use a current Chrome, Edge or another
        Chromium browser on a computer.
      </p>
    </div>

    <p class="sr-only" role="status" aria-live="polite">{{ status }}</p>

    <div v-if="ready" class="grid items-start gap-8 xl:grid-cols-[1fr_20rem]">
      <section aria-label="Preview" class="flex flex-col gap-4 px-2 md:px-3">
        <StageFrame>
          <video
            v-show="capture"
            ref="screenVideo"
            class="h-full w-full object-contain"
            autoplay
            muted
            playsinline
            aria-label="Live preview of the shared screen"
          />
          <video
            v-show="capture?.camera"
            ref="cameraVideo"
            class="absolute right-4 bottom-4 aspect-square w-[18%] rounded-full object-cover shadow-lg ring-2 ring-background"
            autoplay
            muted
            playsinline
            aria-label="Live preview of the camera"
          />
          <div
            v-if="!capture"
            class="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-muted-foreground"
          >
            <p class="font-expanded text-lg font-semibold text-foreground">
              {{ phase === "starting" ? "Waiting for your choice" : "The picture appears here" }}
            </p>
            <p class="max-w-[42ch]">
              {{
                phase === "starting"
                  ? "Pick a screen, a window or a tab in the browser's dialog."
                  : "After you choose what to share, you see it here before the recording starts."
              }}
            </p>
          </div>
          <div
            v-if="phase === 'countdown'"
            class="absolute inset-0 grid place-items-center bg-background/70 backdrop-blur-sm"
          >
            <span
              class="font-expanded font-timecode text-[clamp(5rem,16vw,11rem)] leading-none font-bold"
            >
              {{ countdown }}
            </span>
          </div>
        </StageFrame>

        <div
          v-if="live || phase === 'saving'"
          class="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card px-4 py-3"
        >
          <div class="flex items-center gap-3">
            <span
              class="size-3 rounded-full bg-record"
              :class="{
                'motion-safe:animate-pulse': phase === 'recording',
                'opacity-40': phase !== 'recording',
              }"
              aria-hidden="true"
            />
            <span class="font-medium">{{
              phase === "paused" ? "Paused" : phase === "saving" ? "Saving" : "Recording"
            }}</span>
            <span class="font-timecode text-xl tabular-nums" aria-label="Recorded time">{{
              formatTimecode(elapsedMs / 1000)
            }}</span>
          </div>
          <div class="flex gap-2">
            <Button v-if="phase === 'recording'" variant="outline" @click="recorder.pause()">
              <Pause aria-hidden="true" />Pause
            </Button>
            <Button v-if="phase === 'paused'" variant="outline" @click="recorder.resume()">
              <Play aria-hidden="true" />Resume
            </Button>
            <Button
              class="bg-record text-record-foreground hover:bg-record/90"
              :disabled="phase === 'saving'"
              @click="stopAndOpen"
            >
              <Square aria-hidden="true" class="fill-current" />Stop and save
            </Button>
          </div>
        </div>
      </section>

      <aside class="flex flex-col gap-6 rounded-lg border border-border bg-card p-5">
        <RecorderSetup />
        <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
        <Button v-if="phase === 'countdown'" variant="outline" size="lg" @click="recorder.cancel()">
          Cancel
        </Button>
        <Button v-else size="lg" :disabled="phase !== 'setup'" @click="recorder.prepare()">
          {{ phase === "setup" ? "Choose what to share" : "Recording" }}
        </Button>
        <p class="text-sm text-muted-foreground">
          The recording is saved in this browser every second. Nothing is uploaded.
        </p>
      </aside>
    </div>

    <details class="group rounded-lg border border-border bg-card" :open="!ready">
      <summary class="cursor-pointer px-4 py-3 font-semibold">What this browser can do</summary>
      <ul class="divide-y divide-border border-t border-border">
        <li v-for="cap in capabilities" :key="cap.id" class="flex items-start gap-3 px-4 py-3">
          <CircleCheck v-if="cap.available" class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <CircleX
            v-else-if="cap.required"
            class="mt-0.5 size-5 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <CircleMinus
            v-else
            class="mt-0.5 size-5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <div class="flex flex-col">
            <span class="font-medium">
              {{ cap.label }}
              <span class="sr-only">{{ cap.available ? ": available" : ": missing" }}</span>
            </span>
            <span v-if="!cap.available" class="text-sm text-muted-foreground">{{
              cap.without
            }}</span>
          </div>
        </li>
      </ul>
    </details>
  </div>
</template>
