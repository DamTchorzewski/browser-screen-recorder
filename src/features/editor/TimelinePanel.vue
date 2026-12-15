<script setup lang="ts">
import {
  AudioLines,
  Film,
  Pause,
  Play,
  Redo2,
  Scissors,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Undo2,
  Video,
  ZoomIn,
} from "@lucide/vue";
import { onKeyStroke, useResizeObserver } from "@vueuse/core";
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { Button } from "@/components/ui/button";
import type { Project } from "@/db/schema";
import { trackOverview } from "@/engine/codec/overview";
import {
  addZoom,
  lastSegment,
  outputDuration,
  playableFrom,
  removeSegment,
  removeZoom,
  setSpeed,
  sourceToOutput,
  SPEEDS,
  splitAt,
  trimSegment,
  updateZoom,
  ZOOM_SCALES,
} from "@/engine/timeline/edit";
import { mediaStore } from "@/features/projects/services";
import { formatTimecode } from "@/lib/format";
import type { Playback } from "./usePlayback";
import type { AutoZoom } from "./useAutoZoom";
import type { ProjectEdit } from "./useProjectEdit";

export type TimelineSelection = { kind: "segment" | "zoom"; id: string } | null;

/**
 * The timeline under the stage: transport, a ruler with the position slider, the recording as a filmstrip and its
 * sound as a waveform, and the playhead across them. The kept parts of the recording are segments on the
 * filmstrip: split them at the playhead, trim their edges, cut them out, change their speed. Zooms sit on their
 * own lane. Times on the timeline are times of the recording; cut parts stay visible, hatched, so they can be
 * brought back by trimming.
 */
const props = defineProps<{
  project: Project;
  playback: Playback;
  history: ProjectEdit;
  autoZoom: AutoZoom;
}>();
const selection = defineModel<TimelineSelection>("selection", { default: null });
const { playing, time, duration } = props.playback;
const edit = props.history.edit;

const edited = computed(() => (edit.value ? outputDuration(edit.value) : duration.value));
/** The playhead in the edited video; inside a cut, where playback would continue. */
const shownTime = computed(() => {
  const e = edit.value;
  if (!e) return time.value;
  const next = playableFrom(e, time.value);
  return sourceToOutput(e, next?.source ?? lastSegment(e).end) ?? 0;
});
const pct = (t: number) => (duration.value ? (t / duration.value) * 100 : 0);

/** The parts of the recording that are cut out, for the hatching. */
const cuts = computed(() => {
  const e = edit.value;
  if (!e) return [];
  const out: { start: number; end: number }[] = [];
  let at = 0;
  for (const s of e.segments) {
    if (s.start > at + 1e-6) out.push({ start: at, end: s.start });
    at = s.end;
  }
  if (duration.value > at + 1e-6) out.push({ start: at, end: duration.value });
  return out;
});

const selectedSegment = computed(() =>
  selection.value?.kind === "segment"
    ? edit.value?.segments.find((s) => s.id === selection.value?.id)
    : undefined,
);
const selectedZoom = computed(() =>
  selection.value?.kind === "zoom"
    ? edit.value?.zooms.find((z) => z.id === selection.value?.id)
    : undefined,
);

function split(): void {
  if (edit.value) props.history.apply(splitAt(edit.value, time.value));
}
function addZoomHere(): void {
  const e = edit.value;
  if (!e) return;
  const next = addZoom(e, time.value, duration.value);
  if (props.history.apply(next)) {
    const added = next.zooms.find((z) => !e.zooms.some((old) => old.id === z.id));
    if (added) selection.value = { kind: "zoom", id: added.id };
  }
}
function removeSelected(): void {
  const e = edit.value;
  const sel = selection.value;
  if (!e || !sel) return;
  const next = sel.kind === "segment" ? removeSegment(e, sel.id) : removeZoom(e, sel.id);
  if (props.history.apply(next)) selection.value = null;
}
function speed(value: number): void {
  const s = selectedSegment.value;
  if (edit.value && s) props.history.apply(setSpeed(edit.value, s.id, value));
}
function zoomLevel(value: number): void {
  const z = selectedZoom.value;
  if (edit.value && z)
    props.history.apply(updateZoom(edit.value, z.id, { scale: value }, duration.value));
}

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
  seekAt(event);
  // A press on a segment selects it with its own click: capturing the pointer here would swallow that click.
  if ((event.target as HTMLElement).closest("button, [role=slider]")) return;
  dragging = true;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}
function onMove(event: PointerEvent): void {
  if (dragging) seekAt(event);
}
function onUp(): void {
  dragging = false;
}

/** The recording time under a pointer on the lanes. */
function timeAt(event: PointerEvent): number {
  const el = lanes.value;
  if (!el || !duration.value) return 0;
  const rect = el.getBoundingClientRect();
  return Math.min(
    duration.value,
    Math.max(0, ((event.clientX - rect.left) / rect.width) * duration.value),
  );
}

type Drag =
  | { kind: "trim"; id: string; edge: "start" | "end" }
  | { kind: "zoom-edge"; id: string; edge: "start" | "end" }
  | { kind: "zoom-move"; id: string; grab: number; length: number };
let drag: Drag | null = null;

function startDrag(event: PointerEvent, next: Drag): void {
  event.stopPropagation();
  drag = next;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}
function moveDrag(event: PointerEvent): void {
  const e = edit.value;
  if (!drag || !e) return;
  const t = timeAt(event);
  const group = `${drag.kind}-${drag.id}`;
  if (drag.kind === "trim") {
    props.history.apply(trimSegment(e, drag.id, drag.edge, t, duration.value), group);
    props.playback.seek(t);
  } else if (drag.kind === "zoom-edge") {
    props.history.apply(updateZoom(e, drag.id, { [drag.edge]: t }, duration.value), group);
  } else {
    const id = drag.id;
    const index = e.zooms.findIndex((z) => z.id === id);
    const lo = e.zooms[index - 1]?.end ?? 0;
    const hi = (e.zooms[index + 1]?.start ?? duration.value) - drag.length;
    const start = Math.min(hi, Math.max(lo, t - drag.grab));
    props.history.apply(
      updateZoom(e, drag.id, { start, end: start + drag.length }, duration.value),
      group,
    );
  }
}
function endDrag(): void {
  drag = null;
  props.history.endGroup();
}

/** Arrow keys on a handle move it by a tenth of a second (a second with Shift). */
function nudge(event: KeyboardEvent, apply: (delta: number) => void): void {
  const step = event.shiftKey ? 1 : 0.1;
  if (event.key === "ArrowLeft") apply(-step);
  else if (event.key === "ArrowRight") apply(step);
  else return;
  event.preventDefault();
}
function nudgeTrim(event: KeyboardEvent, id: string, edge: "start" | "end"): void {
  nudge(event, (delta) => {
    const e = edit.value;
    const s = e?.segments.find((x) => x.id === id);
    if (e && s)
      props.history.apply(
        trimSegment(e, id, edge, s[edge] + delta, duration.value),
        `key-${id}-${edge}`,
      );
  });
}
/** True when zoom i ends where the next one starts (Auto-zoom makes these). */
function touchesNext(i: number): boolean {
  const zooms = edit.value?.zooms ?? [];
  const a = zooms[i];
  const b = zooms[i + 1];
  return !!a && !!b && b.start - a.end < 0.05;
}
function touchesPrevious(i: number): boolean {
  return i > 0 && touchesNext(i - 1);
}

function nudgeZoom(event: KeyboardEvent, id: string, edge: "start" | "end"): void {
  nudge(event, (delta) => {
    const e = edit.value;
    const z = e?.zooms.find((x) => x.id === id);
    if (e && z)
      props.history.apply(
        updateZoom(e, id, { [edge]: z[edge] + delta }, duration.value),
        `key-${id}-${edge}`,
      );
  });
}

/** Not while typing in a field or using a control that owns these keys. */
function typing(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  return !!target?.closest("input, textarea, select, [contenteditable=true]");
}
onKeyStroke(
  (e) => (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z",
  (event) => {
    if (typing(event)) return;
    event.preventDefault();
    if (event.shiftKey) props.history.redo();
    else props.history.undo();
  },
);
onKeyStroke(
  (e) => (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y",
  (event) => {
    if (typing(event)) return;
    event.preventDefault();
    props.history.redo();
  },
);
onKeyStroke(
  (e) => !e.ctrlKey && !e.metaKey && !e.altKey && ["s", "z", "Delete", "Backspace"].includes(e.key),
  (event) => {
    if (typing(event)) return;
    if (event.key === "s") split();
    else if (event.key === "z") addZoomHere();
    else if (selection.value) removeSelected();
    else return;
    event.preventDefault();
  },
);

onKeyStroke("Escape", (event) => {
  if (!selection.value || typing(event) || document.querySelector("[role=dialog]")) return;
  selection.value = null;
});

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
        {{ formatTimecode(shownTime) }}
        <span class="text-muted-foreground">/ {{ formatTimecode(edited) }}</span>
      </span>
    </div>

    <div
      class="flex flex-wrap items-center gap-1 border-y border-border py-1.5"
      role="toolbar"
      aria-label="Edit"
    >
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Undo"
        aria-keyshortcuts="Control+Z"
        :disabled="!history.canUndo.value"
        @click="history.undo()"
      >
        <Undo2 aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Redo"
        aria-keyshortcuts="Control+Shift+Z"
        :disabled="!history.canRedo.value"
        @click="history.redo()"
      >
        <Redo2 aria-hidden="true" />
      </Button>
      <span class="mx-1 h-5 w-px bg-border" aria-hidden="true" />
      <Button variant="ghost" size="sm" aria-keyshortcuts="S" @click="split">
        <Scissors aria-hidden="true" />Split
      </Button>
      <Button variant="ghost" size="sm" aria-keyshortcuts="Z" @click="addZoomHere">
        <ZoomIn aria-hidden="true" />Add zoom
      </Button>
      <Button
        variant="ghost"
        size="sm"
        :disabled="autoZoom.running.value"
        :aria-busy="autoZoom.running.value"
        @click="autoZoom.run()"
      >
        <Sparkles aria-hidden="true" class="text-accent" />
        <span v-if="autoZoom.running.value" class="font-timecode tabular-nums">{{
          autoZoom.label.value
        }}</span>
        <template v-else>Auto-zoom</template>
      </Button>

      <template v-if="selectedSegment">
        <span class="mx-1 h-5 w-px bg-border" aria-hidden="true" />
        <span id="speed-label" class="px-1 text-xs text-muted-foreground">Speed</span>
        <div class="flex rounded-md bg-muted p-0.5" role="group" aria-labelledby="speed-label">
          <button
            v-for="v in SPEEDS"
            :key="v"
            type="button"
            class="font-timecode rounded-sm px-2 py-1 text-xs transition-colors hover:bg-hover aria-pressed:bg-card aria-pressed:font-semibold aria-pressed:shadow-xs"
            :aria-pressed="selectedSegment.speed === v"
            @click="speed(v)"
          >
            {{ v }}×
          </button>
        </div>
        <Button
          variant="ghost"
          size="sm"
          class="ml-auto"
          aria-keyshortcuts="Delete"
          :disabled="(edit?.segments.length ?? 0) < 2"
          @click="removeSelected"
        >
          <Trash2 aria-hidden="true" />Cut out
        </Button>
      </template>
      <template v-else-if="selectedZoom">
        <span class="mx-1 h-5 w-px bg-border" aria-hidden="true" />
        <span id="zoom-label" class="px-1 text-xs text-muted-foreground">Zoom</span>
        <div class="flex rounded-md bg-muted p-0.5" role="group" aria-labelledby="zoom-label">
          <button
            v-for="v in ZOOM_SCALES"
            :key="v"
            type="button"
            class="font-timecode rounded-sm px-2 py-1 text-xs transition-colors hover:bg-hover aria-pressed:bg-card aria-pressed:font-semibold aria-pressed:shadow-xs"
            :aria-pressed="selectedZoom.scale === v"
            @click="zoomLevel(v)"
          >
            {{ v }}×
          </button>
        </div>
        <span class="hidden text-xs text-muted-foreground xl:inline">
          Drag the frame on the stage to aim it.
        </span>
        <Button
          variant="ghost"
          size="sm"
          class="ml-auto"
          aria-keyshortcuts="Delete"
          @click="removeSelected"
        >
          <Trash2 aria-hidden="true" />Remove zoom
        </Button>
      </template>
    </div>

    <p
      v-if="autoZoom.message.value && !autoZoom.running.value"
      class="-mt-1 text-xs text-muted-foreground"
      role="status"
    >
      {{ autoZoom.message.value }}
    </p>

    <div
      class="grid grid-cols-[auto_minmax(0,1fr)] grid-rows-[1.75rem_3rem_1.75rem_2.25rem] items-center gap-x-3 gap-y-1.5"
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
        class="relative row-span-3 grid cursor-ew-resize touch-none grid-rows-[3rem_1.75rem_2.25rem] gap-1.5"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
      >
        <div class="relative h-12">
          <canvas ref="film" class="h-12 w-full rounded-md" aria-hidden="true" />
          <!-- Cut parts: hatched over the filmstrip -->
          <span
            v-for="c in cuts"
            :key="`cut-${c.start}`"
            class="cut pointer-events-none absolute inset-y-0"
            :style="{ left: `${pct(c.start)}%`, width: `${pct(c.end - c.start)}%` }"
            aria-hidden="true"
          />
          <!-- Kept segments -->
          <div
            v-for="(s, i) in edit?.segments ?? []"
            :key="s.id"
            class="group/seg absolute inset-y-0"
            :style="{ left: `${pct(s.start)}%`, width: `${pct(s.end - s.start)}%` }"
          >
            <button
              type="button"
              class="absolute inset-0 rounded-md ring-2 ring-primary/50 transition-shadow outline-none ring-inset hover:ring-primary focus-visible:ring-[3px] focus-visible:ring-ring aria-pressed:ring-[3px] aria-pressed:ring-primary"
              :aria-pressed="selection?.kind === 'segment' && selection.id === s.id"
              :aria-label="`Segment ${i + 1}, ${formatTimecode(s.start)} to ${formatTimecode(s.end)}, ${s.speed}×`"
              @click="selection = { kind: 'segment', id: s.id }"
            />
            <span
              v-if="s.speed !== 1"
              class="font-timecode pointer-events-none absolute top-1 left-1.5 rounded-sm bg-[#16131d]/80 px-1 text-2xs text-white"
              aria-hidden="true"
              >{{ s.speed }}×</span
            >
            <span
              role="slider"
              tabindex="0"
              class="handle handle-start"
              :aria-label="`Start of segment ${i + 1}`"
              :aria-valuemin="0"
              :aria-valuemax="duration"
              :aria-valuenow="Number(s.start.toFixed(2))"
              :aria-valuetext="formatTimecode(s.start)"
              @pointerdown="startDrag($event, { kind: 'trim', id: s.id, edge: 'start' })"
              @pointermove="moveDrag"
              @pointerup="endDrag"
              @pointercancel="endDrag"
              @keydown="nudgeTrim($event, s.id, 'start')"
              @keyup="history.endGroup()"
            />
            <span
              role="slider"
              tabindex="0"
              class="handle handle-end"
              :aria-label="`End of segment ${i + 1}`"
              :aria-valuemin="0"
              :aria-valuemax="duration"
              :aria-valuenow="Number(s.end.toFixed(2))"
              :aria-valuetext="formatTimecode(s.end)"
              @pointerdown="startDrag($event, { kind: 'trim', id: s.id, edge: 'end' })"
              @pointermove="moveDrag"
              @pointerup="endDrag"
              @pointercancel="endDrag"
              @keydown="nudgeTrim($event, s.id, 'end')"
              @keyup="history.endGroup()"
            />
          </div>
        </div>

        <!-- Zoom lane -->
        <div class="relative h-7 rounded-md bg-secondary">
          <span
            v-if="!edit?.zooms.length"
            class="pointer-events-none absolute inset-0 flex items-center px-2 text-2xs text-muted-foreground"
            >Press Z or Add zoom to zoom in at the playhead</span
          >
          <div
            v-for="(z, i) in edit?.zooms ?? []"
            :key="z.id"
            class="absolute inset-y-0"
            :style="{ left: `${pct(z.start)}%`, width: `${pct(z.end - z.start)}%` }"
          >
            <button
              type="button"
              class="zoom absolute inset-0 flex cursor-grab items-center justify-center rounded-md text-2xs font-semibold text-accent-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring active:cursor-grabbing aria-pressed:ring-2 aria-pressed:ring-foreground"
              :aria-pressed="selection?.kind === 'zoom' && selection.id === z.id"
              :aria-label="`Zoom ${i + 1}, ${z.scale}×, ${formatTimecode(z.start)} to ${formatTimecode(z.end)}`"
              @click="selection = { kind: 'zoom', id: z.id }"
              @pointerdown="
                startDrag($event, {
                  kind: 'zoom-move',
                  id: z.id,
                  grab: timeAt($event) - z.start,
                  length: z.end - z.start,
                })
              "
              @pointermove="moveDrag"
              @pointerup="endDrag"
              @pointercancel="endDrag"
            >
              <span class="font-timecode pointer-events-none truncate px-2">{{ z.scale }}×</span>
            </button>
            <span
              role="slider"
              tabindex="0"
              class="handle handle-start"
              :class="{ 'handle-inside': touchesPrevious(i) }"
              :aria-label="`Start of zoom ${i + 1}`"
              :aria-valuemin="0"
              :aria-valuemax="duration"
              :aria-valuenow="Number(z.start.toFixed(2))"
              :aria-valuetext="formatTimecode(z.start)"
              @pointerdown="startDrag($event, { kind: 'zoom-edge', id: z.id, edge: 'start' })"
              @pointermove="moveDrag"
              @pointerup="endDrag"
              @pointercancel="endDrag"
              @keydown="nudgeZoom($event, z.id, 'start')"
              @keyup="history.endGroup()"
            />
            <span
              role="slider"
              tabindex="0"
              class="handle handle-end"
              :class="{ 'handle-inside': touchesNext(i) }"
              :aria-label="`End of zoom ${i + 1}`"
              :aria-valuemin="0"
              :aria-valuemax="duration"
              :aria-valuenow="Number(z.end.toFixed(2))"
              :aria-valuetext="formatTimecode(z.end)"
              @pointerdown="startDrag($event, { kind: 'zoom-edge', id: z.id, edge: 'end' })"
              @pointermove="moveDrag"
              @pointerup="endDrag"
              @pointercancel="endDrag"
              @keydown="nudgeZoom($event, z.id, 'end')"
              @keyup="history.endGroup()"
            />
          </div>
        </div>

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
        <ZoomIn class="size-3.5" aria-hidden="true" />Zoom
      </span>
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
/* Cut parts of the recording: dimmed and hatched, still visible so a trim can bring them back. */
.cut {
  background:
    repeating-linear-gradient(
      -45deg,
      color-mix(in oklch, var(--foreground) 22%, transparent) 0 2px,
      transparent 2px 7px
    ),
    color-mix(in oklch, var(--card) 72%, transparent);
}
/* Trim handles: a 24 px target centred on each edge of a segment or zoom, drawn as a narrow grip. */
.handle {
  position: absolute;
  z-index: 1;
  top: 0;
  bottom: 0;
  width: 24px;
  cursor: ew-resize;
  touch-action: none;
  outline: none;
}
.handle-start {
  left: -12px;
}
.handle-end {
  right: -12px;
}
/* Two zooms that touch: each keeps its handle inside itself, side by side, instead of on top of each other. */
.handle-start.handle-inside {
  left: 0;
}
.handle-end.handle-inside {
  right: 0;
}
.handle::before,
.handle::after {
  content: "";
  position: absolute;
  left: 50%;
  translate: -50% 0;
  opacity: 0;
  transition: opacity 120ms;
}
.handle::before {
  top: 1px;
  bottom: 1px;
  width: 8px;
  border-radius: 3px;
  background: var(--primary);
}
.handle::after {
  top: 32%;
  bottom: 32%;
  width: 2px;
  border-radius: 1px;
  background: var(--primary-foreground);
}
*:hover > .handle::before,
*:hover > .handle::after,
.handle:focus-visible::before,
.handle:focus-visible::after,
[aria-pressed="true"] ~ .handle::before,
[aria-pressed="true"] ~ .handle::after {
  opacity: 1;
}
.handle:focus-visible::before {
  box-shadow:
    0 0 0 2px var(--card),
    0 0 0 4px var(--ring);
}
.zoom {
  background: var(--accent);
}
@media (prefers-reduced-motion: reduce) {
  .handle::before,
  .handle::after {
    transition: none;
  }
}
</style>
