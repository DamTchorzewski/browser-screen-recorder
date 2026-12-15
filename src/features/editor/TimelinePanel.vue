<script setup lang="ts">
import { AudioLines, Film, Pause, Play, SkipBack, SkipForward, Video } from "@lucide/vue";
import { onKeyStroke, useResizeObserver } from "@vueuse/core";
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { Button } from "@/components/ui/button";
import type { Project } from "@/db/schema";
import { trackOverview } from "@/engine/codec/overview";
import { mediaStore } from "@/features/projects/services";
import { formatTimecode } from "@/lib/format";
import type { Playback } from "./usePlayback";

/**
 * The timeline under the stage: transport, a ruler with the position slider, the recording as a filmstrip and its
 * sound as a waveform, and the playhead across them. Editing (cuts, speed, zoom keyframes) lands here in M4.
 */
const props = defineProps<{ project: Project; playback: Playback }>();
const { playing, time, duration } = props.playback;

const lanes = ref<HTMLElement | null>(null);
const film = ref<HTMLCanvasElement | null>(null);
const wave = ref<HTMLCanvasElement | null>(null);
const overview = shallowRef<Awaited<ReturnType<typeof trackOverview>> | null>(null);
const hasAudio = computed(() => props.project.tracks.some((t) => t.hasAudio));

watch(
  () => props.project.id,
  async (id) => {
    overview.value = null;
    const info = props.project.tracks.find((t) => t.kind === "screen");
    const blob = info ? await mediaStore.readTrack(id, "screen", info.mimeType) : null;
    if (!blob) return;
    try {
      const result = await trackOverview(blob, duration.value, {
        thumbnails: 24,
        thumbnailHeight: 72,
        bins: 600,
      });
      if (id === props.project.id) overview.value = result;
    } catch {
      /* An overview is a nicety: the timeline still seeks and plays without it. */
    }
  },
  { immediate: true },
);

function token(name: string): string {
  return lanes.value ? getComputedStyle(lanes.value).getPropertyValue(name).trim() : "#888";
}

/** Draws a canvas at its CSS size times the pixel ratio and returns its 2D context. */
function prepare(canvas: HTMLCanvasElement | null): CanvasRenderingContext2D | null {
  if (!canvas) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
  canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
  const ctx = canvas.getContext("2d");
  ctx?.clearRect(0, 0, canvas.width, canvas.height);
  return ctx;
}

function drawFilm(): void {
  const ctx = prepare(film.value);
  const thumbs = overview.value?.thumbnails ?? [];
  if (!ctx || !film.value) return;
  const { width, height } = film.value;
  const first = thumbs[0];
  const cell = first ? (height * first.width) / Math.max(1, first.height) : height * (16 / 9);
  const cells = Math.max(1, Math.ceil(width / cell));
  ctx.fillStyle = token("--secondary");
  ctx.fillRect(0, 0, width, height);
  if (!thumbs.length) return;
  for (let i = 0; i < cells; i++) {
    const center = ((i + 0.5) * cell) / width;
    const thumb = thumbs[Math.min(thumbs.length - 1, Math.floor(center * thumbs.length))];
    if (thumb) ctx.drawImage(thumb, i * cell, 0, cell, height);
  }
  // Hairline cell separators, like frames on a strip.
  ctx.fillStyle = token("--stage");
  for (let i = 1; i < cells; i++) ctx.fillRect(Math.round(i * cell), 0, 1, height);
}

function drawWave(): void {
  const ctx = prepare(wave.value);
  const peaks = overview.value?.peaks;
  if (!ctx || !wave.value || !peaks) return;
  const { width, height } = wave.value;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bar = 2 * dpr;
  const gap = 1 * dpr;
  ctx.fillStyle = token("--track-audio");
  for (let x = 0; x < width; x += bar + gap) {
    const v = peaks[Math.floor((x / width) * peaks.length)] ?? 0;
    const h = Math.max(dpr, Math.sqrt(v) * height * 0.9);
    ctx.fillRect(x, (height - h) / 2, bar, h);
  }
}

function redraw(): void {
  drawFilm();
  drawWave();
}
watch(overview, redraw, { flush: "post" });
useResizeObserver(lanes, redraw);
// The waveform colour follows the theme.
const observer = new MutationObserver(redraw);
observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
onBeforeUnmount(() => {
  observer.disconnect();
});

const percent = computed(() => (duration.value ? (time.value / duration.value) * 100 : 0));

/** Ruler ticks: a label every 1, 2, 5, 10 or 30 s, whichever gives about eight labels. */
const ticks = computed(() => {
  const d = duration.value;
  if (!d) return [];
  const step = [1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => d / s <= 8) ?? 600;
  const out: { t: number; left: number }[] = [];
  for (let t = 0; t <= d + 1e-6; t += step) out.push({ t, left: (t / d) * 100 });
  return out;
});

/** Click or drag anywhere on the tracks to move the playhead. */
let dragging = false;
function seekAt(event: PointerEvent): void {
  const el = lanes.value;
  if (!el || !duration.value) return;
  const rect = el.getBoundingClientRect();
  props.playback.seek(((event.clientX - rect.left) / rect.width) * duration.value);
}
function onDown(event: PointerEvent): void {
  dragging = true;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  seekAt(event);
}
function onMove(event: PointerEvent): void {
  if (dragging) seekAt(event);
}
function onUp(): void {
  dragging = false;
}

/** Space plays and pauses unless a control has the focus (a button, a slider, the name field). */
onKeyStroke(" ", (event) => {
  const target = event.target as HTMLElement | null;
  if (
    target &&
    target !== document.body &&
    target.closest("input, button, textarea, [role=slider]")
  )
    return;
  event.preventDefault();
  void props.playback.toggle();
});
</script>

<template>
  <section class="panel flex flex-col gap-3 p-3 sm:p-4" aria-labelledby="timeline-title">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <h2 id="timeline-title" class="flex items-center gap-2 text-sm font-semibold">
        <Film class="size-4 text-muted-foreground" aria-hidden="true" />Timeline
      </h2>
      <div class="flex items-center gap-1 sm:mx-auto">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back 5 seconds"
          @click="playback.step(-5)"
        >
          <SkipBack aria-hidden="true" />
        </Button>
        <Button
          size="icon"
          class="rounded-full"
          :aria-label="playing ? 'Pause' : 'Play'"
          :disabled="!playback.screen.value"
          @click="playback.toggle()"
        >
          <Pause v-if="playing" aria-hidden="true" class="fill-current" />
          <Play v-else aria-hidden="true" class="translate-x-px fill-current" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Forward 5 seconds"
          @click="playback.step(5)"
        >
          <SkipForward aria-hidden="true" />
        </Button>
      </div>
      <span class="font-timecode ml-auto text-sm sm:ml-0">
        {{ formatTimecode(time) }}
        <span class="text-muted-foreground">/ {{ formatTimecode(duration) }}</span>
      </span>
    </div>

    <div
      class="grid grid-cols-[auto_minmax(0,1fr)] grid-rows-[1.75rem_3rem_2.25rem] items-center gap-x-3 gap-y-1.5"
    >
      <!-- Ruler and position slider -->
      <span aria-hidden="true" />
      <div class="relative h-7">
        <div class="absolute inset-x-0 top-0 h-4" aria-hidden="true">
          <span
            v-for="tick in ticks"
            :key="tick.t"
            class="font-timecode absolute top-0 -translate-x-1/2 text-2xs text-muted-foreground first:translate-x-0"
            :style="{ left: `${tick.left}%` }"
            >{{ formatTimecode(tick.t, 0) }}</span
          >
        </div>
        <input
          type="range"
          class="scrubber absolute inset-x-0 bottom-0 h-3 w-full"
          min="0"
          :max="duration"
          step="0.01"
          :value="time"
          aria-label="Position"
          :aria-valuetext="formatTimecode(time)"
          :disabled="!playback.screen.value"
          @input="playback.seek(Number(($event.target as HTMLInputElement).value))"
        />
      </div>

      <span class="flex items-center gap-2 text-xs text-muted-foreground">
        <Video class="size-3.5" aria-hidden="true" />Video
      </span>
      <div
        ref="lanes"
        class="relative row-span-2 grid cursor-ew-resize touch-none grid-rows-[3rem_2.25rem] gap-1.5"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
      >
        <canvas
          ref="film"
          class="h-12 w-full rounded-md ring-2 ring-primary/60 ring-inset"
          aria-hidden="true"
        />
        <div class="relative h-9 rounded-md bg-secondary">
          <canvas v-if="hasAudio" ref="wave" class="h-full w-full" aria-hidden="true" />
          <span
            v-else
            class="absolute inset-0 grid place-items-center text-xs text-muted-foreground"
            >No sound recorded</span
          >
        </div>
        <!-- Playhead -->
        <span
          class="pointer-events-none absolute -top-2 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground shadow-[0_0_0_1px_var(--stage)]"
          :style="{ left: `${percent}%` }"
          aria-hidden="true"
        />
      </div>
      <span class="flex items-center gap-2 text-xs text-muted-foreground">
        <AudioLines class="size-3.5" aria-hidden="true" />Audio
      </span>
    </div>
  </section>
</template>

<style scoped>
.scrubber {
  appearance: none;
  background: linear-gradient(var(--border), var(--border)) center / 100% 2px no-repeat;
  cursor: pointer;
}
.scrubber::-webkit-slider-thumb {
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 9999px;
  background: var(--foreground);
  border: 3px solid var(--card);
  box-shadow: 0 0 0 1px var(--input);
}
.scrubber::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border-radius: 9999px;
  background: var(--foreground);
  border: 3px solid var(--card);
}
.scrubber:focus-visible {
  outline-offset: 4px;
}
</style>
