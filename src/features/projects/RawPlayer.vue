<script setup lang="ts">
import { Pause, Play } from "@lucide/vue";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import StageFrame from "@/components/StageFrame.vue";
import { Button } from "@/components/ui/button";
import type { Project } from "@/db/schema";
import { formatTimecode } from "@/lib/format";
import { mediaStore } from "./services";

const props = defineProps<{ project: Project }>();

const screenUrl = ref<string | null>(null);
const cameraUrl = ref<string | null>(null);
const missing = ref(false);
const screen = ref<HTMLVideoElement | null>(null);
const camera = ref<HTMLVideoElement | null>(null);
const playing = ref(false);
const time = ref(0);
const duration = computed(() => props.project.durationMs / 1000);
const cameraTrack = computed(() => props.project.tracks.find((t) => t.kind === "camera"));
const aspect = computed(() => {
  const s = props.project.tracks.find((t) => t.kind === "screen");
  return s ? `${s.width} / ${s.height}` : "16 / 9";
});

function revoke(): void {
  if (screenUrl.value) URL.revokeObjectURL(screenUrl.value);
  if (cameraUrl.value) URL.revokeObjectURL(cameraUrl.value);
}

watch(
  () => props.project.id,
  async (id) => {
    revoke();
    const screenInfo = props.project.tracks.find((t) => t.kind === "screen");
    const blob = screenInfo ? await mediaStore.readTrack(id, "screen", screenInfo.mimeType) : null;
    missing.value = !blob;
    screenUrl.value = blob ? URL.createObjectURL(blob) : null;
    const cam = cameraTrack.value;
    const camBlob = cam ? await mediaStore.readTrack(id, "camera", cam.mimeType) : null;
    cameraUrl.value = camBlob ? URL.createObjectURL(camBlob) : null;
  },
  { immediate: true },
);
onBeforeUnmount(revoke);

/** Keeps the camera bubble on the screen's clock. */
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
}
function onPause(): void {
  playing.value = false;
  camera.value?.pause();
}
function onTime(): void {
  const s = screen.value;
  if (!s) return;
  time.value = Math.min(s.currentTime, duration.value || s.currentTime);
  syncCamera();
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
      <StageFrame :aspect="aspect">
        <p
          v-if="missing"
          class="grid h-full place-items-center p-6 text-center text-muted-foreground"
        >
          The recording file is missing from this browser's storage.
        </p>
        <template v-else>
          <video
            v-if="screenUrl"
            ref="screen"
            :src="screenUrl"
            class="h-full w-full bg-black object-contain"
            playsinline
            preload="auto"
            aria-label="Recording"
            data-testid="raw-screen"
            @play="onPlay"
            @pause="onPause"
            @ended="onPause"
            @timeupdate="onTime"
            @click="toggle"
          />
          <video
            v-if="cameraUrl"
            ref="camera"
            :src="cameraUrl"
            class="absolute right-4 bottom-4 aspect-square w-[18%] rounded-full object-cover shadow-lg ring-2 ring-background"
            muted
            playsinline
            preload="auto"
            aria-hidden="true"
          />
        </template>
      </StageFrame>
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
