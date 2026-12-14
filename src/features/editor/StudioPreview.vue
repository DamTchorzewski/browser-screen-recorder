<script setup lang="ts">
import { Pause, Play } from "@lucide/vue";
import { useResizeObserver } from "@vueuse/core";
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import StageFrame from "@/components/StageFrame.vue";
import { Button } from "@/components/ui/button";
import type { Project } from "@/db/schema";
import { Compositor, type TrackFrame } from "@/engine/compositor/compositor";
import { outputSize, type Size } from "@/engine/compositor/layout";
import type { ProjectStyle } from "@/engine/compositor/style";
import { mediaStore } from "@/features/projects/services";
import { formatTimecode } from "@/lib/format";

/**
 * The editor preview: the recording played through the WebGL compositor with the project style, at the size of
 * the stage times the device pixel ratio. The videos are hidden decoders; the canvas is what the export will be.
 */
const props = defineProps<{
  project: Project;
  styleValue: ProjectStyle;
  backgroundImage: { source: ImageBitmap; size: Size } | null;
}>();

const screenUrl = ref<string | null>(null);
const cameraUrl = ref<string | null>(null);
const missing = ref(false);
const failure = ref<string | null>(null);
const screen = ref<HTMLVideoElement | null>(null);
const camera = ref<HTMLVideoElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const stage = ref<HTMLElement | null>(null);
const compositor = shallowRef<Compositor | null>(null);
const playing = ref(false);
const time = ref(0);
const frames = ref(0);

const screenTrack = computed(() => props.project.tracks.find((t) => t.kind === "screen"));
const cameraTrack = computed(() => props.project.tracks.find((t) => t.kind === "camera"));
const duration = computed(() => props.project.durationMs / 1000);
const output = computed(() =>
  outputSize(props.styleValue.aspect, {
    width: screenTrack.value?.width ?? 1920,
    height: screenTrack.value?.height ?? 1080,
  }),
);
const ratio = computed(() => output.value.width / output.value.height);

function revoke(): void {
  if (screenUrl.value) URL.revokeObjectURL(screenUrl.value);
  if (cameraUrl.value) URL.revokeObjectURL(cameraUrl.value);
}

watch(
  () => props.project.id,
  async (id) => {
    revoke();
    const info = screenTrack.value;
    const blob = info ? await mediaStore.readTrack(id, "screen", info.mimeType) : null;
    missing.value = !blob;
    screenUrl.value = blob ? URL.createObjectURL(blob) : null;
    const cam = cameraTrack.value;
    const camBlob = cam ? await mediaStore.readTrack(id, "camera", cam.mimeType) : null;
    cameraUrl.value = camBlob ? URL.createObjectURL(camBlob) : null;
  },
  { immediate: true },
);

/** A track as the compositor wants it; a video without a decoded frame yet keeps the last upload. */
function track(video: HTMLVideoElement | null, fallback: Size | undefined): TrackFrame | null {
  if (!video || !fallback) return null;
  const ready = video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0;
  return {
    source: ready ? video : null,
    size: ready ? { width: video.videoWidth, height: video.videoHeight } : fallback,
  };
}

function draw(): void {
  const c = compositor.value;
  if (!c) return;
  c.render({
    style: props.styleValue,
    screen: track(screen.value, screenTrack.value),
    camera: cameraUrl.value ? track(camera.value, cameraTrack.value) : null,
  });
  frames.value += 1;
}

let queued = false;
/** Redraws once on the next animation frame (style edits, seeks), however many times it is asked. */
function requestDraw(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    draw();
  });
}

/** While playing, draw on every decoded video frame (requestVideoFrameCallback), else on animation frames. */
function loop(): void {
  const s = screen.value;
  if (!s || s.paused) return;
  syncCamera();
  draw();
  if ("requestVideoFrameCallback" in s) s.requestVideoFrameCallback(loop);
  else requestAnimationFrame(loop);
}

function fitCanvas(): void {
  const c = compositor.value;
  const el = stage.value;
  if (!c || !el) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.min(output.value.width, Math.round(el.clientWidth * dpr));
  c.resize({ width: Math.max(2, width), height: Math.max(2, Math.round(width / ratio.value)) });
  requestDraw();
}

onMounted(() => {
  if (!canvas.value) return;
  try {
    // preserveDrawingBuffer keeps the last frame readable (tests, "copy frame"); the cost is one copy per frame.
    compositor.value = new Compositor(canvas.value, { preserveDrawingBuffer: true });
    fitCanvas();
  } catch (e) {
    failure.value = e instanceof Error ? e.message : "The preview could not start.";
  }
});
useResizeObserver(stage, fitCanvas);
watch(ratio, fitCanvas);
watch(() => props.styleValue, requestDraw, { deep: true });
watch(
  () => props.backgroundImage,
  (image) => {
    compositor.value?.setBackgroundImage(image);
    requestDraw();
  },
  { immediate: true },
);
watch(compositor, (c) => c?.setBackgroundImage(props.backgroundImage));

onBeforeUnmount(() => {
  revoke();
  compositor.value?.dispose();
  compositor.value = null;
});

/** Keeps the camera on the screen's clock. */
function syncCamera(force = false): void {
  const s = screen.value;
  const c = camera.value;
  if (!s || !c) return;
  const target = s.currentTime - (cameraTrack.value?.offsetMs ?? 0) / 1000;
  if (force || Math.abs(c.currentTime - target) > 0.15) c.currentTime = Math.max(0, target);
}

async function toggle(): Promise<void> {
  const s = screen.value;
  if (!s) return;
  if (s.paused) {
    if (time.value >= duration.value - 0.05) s.currentTime = 0;
    await s.play();
  } else {
    s.pause();
  }
}

function onPlay(): void {
  playing.value = true;
  syncCamera(true);
  void camera.value?.play();
  loop();
}
function onPause(): void {
  playing.value = false;
  camera.value?.pause();
  requestDraw();
}
function onTime(): void {
  const s = screen.value;
  if (!s) return;
  time.value = Math.min(s.currentTime, duration.value || s.currentTime);
}
function seek(event: Event): void {
  const s = screen.value;
  if (!s) return;
  s.currentTime = Number((event.target as HTMLInputElement).value);
  syncCamera(true);
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="px-2 md:px-3">
      <div
        ref="stage"
        class="mx-auto w-full"
        :style="{ maxWidth: `min(100%, calc(68vh * ${ratio}))` }"
      >
        <StageFrame :aspect="`${output.width} / ${output.height}`">
          <p
            v-if="missing || failure"
            class="grid h-full place-items-center p-6 text-center text-muted-foreground"
          >
            {{ failure ?? "The recording file is missing from this browser's storage." }}
          </p>
          <canvas
            v-show="!missing && !failure"
            ref="canvas"
            class="block h-full w-full rounded-[2px]"
            role="img"
            :aria-label="`Preview, ${output.width} × ${output.height}`"
            data-testid="preview"
            :data-frames="frames"
            @click="toggle"
          />
        </StageFrame>
      </div>
      <!-- Hidden decoders: they feed the compositor and play the sound. -->
      <video
        v-if="screenUrl"
        ref="screen"
        :src="screenUrl"
        class="pointer-events-none fixed top-0 left-0 size-px opacity-0"
        playsinline
        preload="auto"
        aria-hidden="true"
        tabindex="-1"
        data-testid="screen-video"
        @loadeddata="requestDraw"
        @seeked="requestDraw"
        @play="onPlay"
        @pause="onPause"
        @ended="onPause"
        @timeupdate="onTime"
      />
      <video
        v-if="cameraUrl"
        ref="camera"
        :src="cameraUrl"
        class="pointer-events-none fixed top-0 left-0 size-px opacity-0"
        muted
        playsinline
        preload="auto"
        aria-hidden="true"
        tabindex="-1"
        @loadeddata="requestDraw"
        @seeked="requestDraw"
      />
    </div>
    <div class="flex items-center gap-3">
      <Button
        variant="outline"
        size="icon"
        :aria-label="playing ? 'Pause' : 'Play'"
        :disabled="!screenUrl"
        @click="toggle"
      >
        <Pause v-if="playing" aria-hidden="true" />
        <Play v-else aria-hidden="true" />
      </Button>
      <input
        type="range"
        class="h-6 flex-1 accent-[var(--primary)]"
        min="0"
        :max="duration"
        step="0.01"
        :value="time"
        aria-label="Position"
        :aria-valuetext="formatTimecode(time)"
        :disabled="!screenUrl"
        @input="seek"
      />
      <span class="font-timecode shrink-0 text-sm text-muted-foreground">
        {{ formatTimecode(time) }} / {{ formatTimecode(duration) }}
      </span>
    </div>
  </div>
</template>
