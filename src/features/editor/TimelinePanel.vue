<script setup lang="ts">
import {
  AudioLines,
  EllipsisVertical,
  EyeOff,
  FastForward,
  Film,
  LoaderCircle,
  Rewind,
  Grid3x3,
  Crosshair,
  Pause,
  Play,
  Redo2,
  Scissors,
  ScissorsLineDashed,
  SkipBack,
  Sparkles,
  Trash2,
  Undo2,
  Maximize,
  ScanSearch,
  Video,
  ZoomIn,
  ZoomOut,
} from "@lucide/vue";
import { Slider } from "@/components/ui/slider";
import { onKeyStroke, useResizeObserver } from "@vueuse/core";
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  zoomCurve,
  ZOOM_SCALES,
} from "@/engine/timeline/edit";
import { addBlur, BLUR_MODES, removeBlur, updateBlur, type BlurMode } from "@/engine/timeline/blur";
import { mediaStore } from "@/features/projects/services";
import { formatTimecode } from "@/lib/format";
import type { Playback } from "./usePlayback";
import type { AutoZoom } from "./useAutoZoom";
import type { QuietCut } from "./useQuietCut";
import type { ProjectEdit } from "./useProjectEdit";
import type { SmartBlur } from "./useSmartBlur";

export type TimelineSelection = { kind: "segment" | "zoom" | "blur"; id: string } | null;

/** Strength steps offered for a blur region. */
const STRENGTHS = [
  { value: 0.35, label: "Light" },
  { value: 0.7, label: "Medium" },
  { value: 1, label: "Strong" },
] as const;
const MODE_LABELS: Record<BlurMode, string> = { blur: "Blur", pixelate: "Pixelate" };

/**
 * The timeline under the stage: transport, a ruler with the position slider, the recording as a filmstrip and its
 * sound as a waveform, and the playhead across them. The kept parts of the recording are segments on the
 * filmstrip: split them at the playhead, trim their edges, cut them out, change their speed. Zooms sit on their
 * own lane, Smart Blur regions on theirs. Times on the timeline are times of the recording; cut parts stay visible, hatched, so they can be
 * brought back by trimming.
 */
const props = defineProps<{
  project: Project;
  playback: Playback;
  history: ProjectEdit;
  autoZoom: AutoZoom;
  quietCut: QuietCut;
  smartBlur: SmartBlur;
  /** The phone studio: its own transport sits above, the tools in its sheets; only the tracks and edits here. */
  phone?: boolean;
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
const selectedBlur = computed(() =>
  selection.value?.kind === "blur"
    ? edit.value?.blurs.find((b) => b.id === selection.value?.id)
    : undefined,
);
/** Blur regions may overlap in time: each gets a row of the lane, the first row that is free. */
const blurRows = computed(() => {
  const ends: number[] = [];
  const rows = new Map<string, number>();
  for (const b of edit.value?.blurs ?? []) {
    let row = ends.findIndex((end) => end <= b.start + 1e-6);
    if (row === -1) row = ends.length;
    ends[row] = b.end;
    rows.set(b.id, row);
  }
  return { rows, count: Math.max(1, ends.length) };
});
const blurLane = computed(() => `${blurRows.value.count * 1.75}rem`);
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
function addBlurHere(): void {
  const e = edit.value;
  if (!e) return;
  const added = addBlur(e, time.value, duration.value);
  if (props.history.apply(added.edit)) selection.value = { kind: "blur", id: added.id };
}
function blurPatch(patch: { mode?: BlurMode; strength?: number }): void {
  const b = selectedBlur.value;
  if (edit.value && b) props.history.apply(updateBlur(edit.value, b.id, patch, duration.value));
}
function removeSelected(): void {
  const e = edit.value;
  const sel = selection.value;
  if (!e || !sel) return;
  const next =
    sel.kind === "segment"
      ? removeSegment(e, sel.id)
      : sel.kind === "zoom"
        ? removeZoom(e, sel.id)
        : removeBlur(e, sel.id);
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

/** The edit tools of the header: a compact icon group, each named for screen readers and in its tooltip. */
const tools = computed(() => [
  {
    label: "Undo",
    title: "Undo (Ctrl+Z)",
    keys: "Control+Z",
    icon: Undo2,
    disabled: !props.history.canUndo.value,
    run: () => {
      props.history.undo();
    },
  },
  {
    label: "Redo",
    title: "Redo (Ctrl+Shift+Z)",
    keys: "Control+Shift+Z",
    icon: Redo2,
    disabled: !props.history.canRedo.value,
    run: () => {
      props.history.redo();
    },
  },
  { label: "Split", title: "Split at the playhead (S)", keys: "S", icon: Scissors, run: split },
  {
    label: "Add zoom",
    title: "Add a zoom at the playhead (Z)",
    keys: "Z",
    icon: ZoomIn,
    run: addZoomHere,
  },
  {
    label: "Auto-zoom",
    title: "Auto-zoom: zoom where the cursor clicks",
    icon: Sparkles,
    accent: true,
    busy: props.autoZoom.running.value,
    disabled: props.autoZoom.running.value,
    run: () => void props.autoZoom.run(),
  },
  {
    label: "Cut quiet parts",
    title: "Cut the quiet parts",
    icon: ScissorsLineDashed,
    busy: props.quietCut.running.value,
    disabled: props.quietCut.running.value,
    run: () => void props.quietCut.run(),
  },
  {
    label: "Add blur",
    title: "Add a blur at the playhead (B)",
    keys: "B",
    icon: EyeOff,
    run: addBlurHere,
  },
]);

/**
 * What the tools report (Auto-zoom, quiet cut, Smart Blur): a short note over the tracks, the progress while
 * one runs and its result for a few seconds after.
 */
const note = ref<string | null>(null);
let noteTimer: number | undefined;
watch(
  () =>
    [
      props.autoZoom.message.value,
      props.quietCut.message.value,
      props.smartBlur.message.value,
    ] as const,
  (now, before) => {
    const changed = now.find((m, i) => m && m !== before[i]);
    if (!changed) return;
    note.value = changed;
    window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => (note.value = null), 6000);
  },
);
onBeforeUnmount(() => {
  window.clearTimeout(noteTimer);
});
const toast = computed(() => {
  if (props.autoZoom.running.value) return `Auto-zoom ${props.autoZoom.label.value}`;
  if (props.quietCut.running.value) return `Finding quiet parts ${props.quietCut.label.value}`;
  if (props.smartBlur.running.value) return `Following the content ${props.smartBlur.label.value}`;
  return note.value;
});

/** The track the selection is on: its label gets the accent bar, the video track when nothing is selected. */
const activeLane = computed(() =>
  selection.value?.kind === "zoom" ? "zoom" : selection.value?.kind === "blur" ? "blur" : "video",
);
/** Where the kept parts meet a cut: a diamond on the video clip, as in the concept. */
const cutMarks = computed(() => {
  const marks: number[] = [];
  for (const s of edit.value?.segments ?? []) {
    if (s.start > 1e-3) marks.push(s.start);
    if (s.end < duration.value - 1e-3) marks.push(s.end);
  }
  return [...new Set(marks.map((t) => Math.round(t * 1000) / 1000))];
});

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

/** Row heights: ruler, then the tracks in the concept's order (video, audio, auto-zoom, smart blur). */
const laneTemplate = computed(() => `3rem 2.25rem 2.75rem ${blurLane.value}`);
const rowTemplate = computed(() => `1.75rem ${laneTemplate.value}`);

/** Preview speeds of the speed chip; the export plays every segment at its own speed. */
const PREVIEW_RATES = [1, 1.2, 1.5, 2] as const;
function cycleRate(): void {
  const i = PREVIEW_RATES.indexOf(props.playback.rate.value as (typeof PREVIEW_RATES)[number]);
  props.playback.setRate(PREVIEW_RATES[(i + 1) % PREVIEW_RATES.length] ?? 1);
}

/** Track zoom: how many times wider than the panel the tracks are; they scroll sideways. */
const trackZoom = ref(1);
const scroller = ref<HTMLElement | null>(null);
function setTrackZoom(value: number): void {
  const el = scroller.value;
  const next = Math.min(8, Math.max(1, Math.round(value * 10) / 10));
  if (next === trackZoom.value) return;
  // Keep the playhead where it is on screen.
  const before = el ? (percent.value / 100) * el.scrollWidth - el.scrollLeft : 0;
  trackZoom.value = next;
  requestAnimationFrame(() => {
    if (el) el.scrollLeft = (percent.value / 100) * el.scrollWidth - before;
  });
}
/** While playing zoomed in, the tracks scroll so the playhead stays in view. */
watch(time, () => {
  const el = scroller.value;
  if (!el || trackZoom.value <= 1 || !playing.value) return;
  const x = (percent.value / 100) * el.scrollWidth;
  if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth * 0.9)
    el.scrollLeft = x - el.clientWidth * 0.1;
});

/** The zoom curve: level over time, drawn in a 1000 × 100 box (y 10 at the deepest zoom, 90 at none). */
const curve = computed(() =>
  edit.value && duration.value && edit.value.zooms.length
    ? zoomCurve(edit.value, duration.value, Math.round(200 * trackZoom.value))
    : null,
);
const curveMax = computed(() => Math.max(2, ...(edit.value?.zooms.map((z) => z.scale) ?? [])));
function curveY(scale: number): number {
  return 90 - ((scale - 1) / (curveMax.value - 1)) * 80;
}
const curvePath = computed(() =>
  (curve.value?.points ?? [])
    .map(
      (p, i) =>
        `${i ? "L" : "M"}${((p.t / duration.value) * 1000).toFixed(2)},${curveY(p.scale).toFixed(2)}`,
    )
    .join(" "),
);
const curveFill = computed(() => (curvePath.value ? `${curvePath.value} L1000,100 L0,100 Z` : ""));

function fullscreen(): void {
  void document.getElementById("studio-stage")?.requestFullscreen();
}

/** Seconds between ruler labels: about eight across the panel, more when the tracks are zoomed in. */
const tickStep = computed(
  () =>
    [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find(
      (s) => duration.value / s <= (props.phone ? 4 : 8) * trackZoom.value,
    ) ?? 600,
);
/** Ruler ticks at every step. */
const ticks = computed(() => {
  const d = duration.value;
  if (!d) return [];
  const step = tickStep.value;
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
  | { kind: "zoom-move"; id: string; grab: number; length: number }
  | { kind: "blur-edge"; id: string; edge: "start" | "end" }
  | { kind: "blur-move"; id: string; grab: number; length: number };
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
  } else if (drag.kind === "blur-edge") {
    props.history.apply(updateBlur(e, drag.id, { [drag.edge]: t }, duration.value), group);
  } else if (drag.kind === "blur-move") {
    const length = drag.length;
    const start = Math.min(duration.value - length, Math.max(0, t - drag.grab));
    const id = drag.id;
    const current = e.blurs.find((b) => b.id === id);
    if (!current) return;
    // Move the region and its path together, so a tracked box stays on what it follows.
    const shift = start - current.start;
    const moved = {
      ...e,
      blurs: e.blurs
        .map((b) =>
          b.id === id
            ? {
                ...b,
                start,
                end: start + length,
                keys: b.keys.map((k) => ({ ...k, t: Math.max(0, k.t + shift) })),
              }
            : b,
        )
        .sort((a, c) => a.start - c.start),
    };
    props.history.apply(moved, group);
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
function nudgeBlur(event: KeyboardEvent, id: string, edge: "start" | "end"): void {
  nudge(event, (delta) => {
    const e = edit.value;
    const b = e?.blurs.find((x) => x.id === id);
    if (e && b)
      props.history.apply(
        updateBlur(e, id, { [edge]: b[edge] + delta }, duration.value),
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
  (e) =>
    !e.ctrlKey && !e.metaKey && !e.altKey && ["s", "z", "b", "Delete", "Backspace"].includes(e.key),
  (event) => {
    if (typing(event)) return;
    if (event.key === "s") split();
    else if (event.key === "z") addZoomHere();
    else if (event.key === "b") addBlurHere();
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
  <section
    :class="
      phone
        ? 'relative flex flex-col gap-2 px-3 py-2'
        : 'panel relative flex flex-col gap-3 p-3 sm:p-4'
    "
    aria-labelledby="timeline-title"
  >
    <div v-if="phone" class="flex items-center gap-2">
      <h2 id="timeline-title" class="flex items-center gap-2 text-sm font-semibold">
        <Film class="size-4 text-muted-foreground" aria-hidden="true" />Timeline
      </h2>
      <Button
        variant="ghost"
        size="icon-sm"
        class="ml-auto"
        aria-label="Show less of the recording"
        :disabled="trackZoom <= 1"
        @click="setTrackZoom(trackZoom / 1.5)"
      >
        <ZoomOut aria-hidden="true" />
      </Button>
      <Slider
        class="accent-slider w-24"
        :model-value="[trackZoom]"
        :min="1"
        :max="8"
        :step="0.1"
        thumb-label="Track zoom"
        :value-text="`${trackZoom.toFixed(1)} times`"
        @update:model-value="(v) => setTrackZoom(v?.[0] ?? 1)"
      />
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Show more detail"
        :disabled="trackZoom >= 8"
        @click="setTrackZoom(trackZoom * 1.5)"
      >
        <ZoomIn aria-hidden="true" />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button variant="ghost" size="icon-sm" aria-label="Edit actions">
            <EllipsisVertical aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-48">
          <DropdownMenuItem :disabled="!history.canUndo.value" @select="history.undo()">
            <Undo2 aria-hidden="true" />Undo
          </DropdownMenuItem>
          <DropdownMenuItem :disabled="!history.canRedo.value" @select="history.redo()">
            <Redo2 aria-hidden="true" />Redo
          </DropdownMenuItem>
          <DropdownMenuItem @select="split">
            <Scissors aria-hidden="true" />Split at the playhead
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
    <div v-else class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <h2 id="timeline-title" class="flex items-center gap-2 text-base font-semibold">
        <Film class="size-4 text-muted-foreground" aria-hidden="true" />Timeline
      </h2>
      <div class="flex items-center" role="toolbar" aria-label="Edit">
        <Button
          v-for="tool in tools"
          :key="tool.label"
          variant="ghost"
          size="icon-sm"
          class="text-muted-foreground hover:text-foreground"
          :aria-label="tool.label"
          :title="tool.title"
          :aria-keyshortcuts="tool.keys"
          :disabled="tool.disabled"
          :aria-busy="tool.busy || undefined"
          @click="tool.run()"
        >
          <LoaderCircle v-if="tool.busy" class="animate-spin" aria-hidden="true" />
          <component
            :is="tool.icon"
            v-else
            :class="tool.accent ? 'text-accent' : ''"
            aria-hidden="true"
          />
        </Button>
      </div>
      <div class="flex items-center gap-1 lg:mx-auto">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Go to the start"
          @click="playback.seek(0)"
        >
          <SkipBack class="fill-current" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back 5 seconds"
          @click="playback.step(-5)"
        >
          <Rewind class="fill-current" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          class="text-foreground"
          :aria-label="playing ? 'Pause' : 'Play'"
          :disabled="!playback.screen.value"
          @click="playback.toggle()"
        >
          <Pause v-if="playing" aria-hidden="true" class="size-5 fill-current" />
          <Play v-else aria-hidden="true" class="size-5 translate-x-px fill-current" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Forward 5 seconds"
          @click="playback.step(5)"
        >
          <FastForward class="fill-current" aria-hidden="true" />
        </Button>
        <button
          type="button"
          class="font-timecode ml-1 rounded-md bg-secondary px-2 py-1 text-xs hover:bg-hover"
          :aria-label="`Preview speed ${playback.rate.value}×, change`"
          data-testid="preview-rate"
          @click="cycleRate"
        >
          {{ playback.rate.value }}x
        </button>
      </div>
      <div class="ml-auto flex items-center gap-1.5 lg:ml-0">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Show less of the recording"
          :disabled="trackZoom <= 1"
          @click="setTrackZoom(trackZoom / 1.5)"
        >
          <ZoomOut aria-hidden="true" />
        </Button>
        <Slider
          class="accent-slider w-24"
          :model-value="[trackZoom]"
          :min="1"
          :max="8"
          :step="0.1"
          thumb-label="Track zoom"
          :value-text="`${trackZoom.toFixed(1)} times`"
          @update:model-value="(v) => setTrackZoom(v?.[0] ?? 1)"
        />
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Show more detail"
          :disabled="trackZoom >= 8"
          @click="setTrackZoom(trackZoom * 1.5)"
        >
          <ZoomIn aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Show the stage full screen"
          @click="fullscreen"
        >
          <Maximize aria-hidden="true" />
        </Button>
      </div>
    </div>

    <!-- What the selected part offers: only while something is selected. -->
    <div
      v-if="selectedSegment || selectedZoom || selectedBlur"
      class="flex flex-wrap items-center gap-1 rounded-lg bg-secondary/60 px-2 py-1"
      role="group"
      aria-label="Selection"
    >
      <template v-if="selectedSegment">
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
      <template v-else-if="selectedBlur">
        <div class="flex rounded-md bg-muted p-0.5" role="group" aria-label="Effect">
          <button
            v-for="m in BLUR_MODES"
            :key="m"
            type="button"
            class="rounded-sm px-2 py-1 text-xs transition-colors hover:bg-hover aria-pressed:bg-card aria-pressed:font-semibold aria-pressed:shadow-xs"
            :aria-pressed="selectedBlur.mode === m"
            @click="blurPatch({ mode: m })"
          >
            <Grid3x3 v-if="m === 'pixelate'" class="mr-1 inline size-3" aria-hidden="true" />{{
              MODE_LABELS[m]
            }}
          </button>
        </div>
        <div class="flex rounded-md bg-muted p-0.5" role="group" aria-label="Strength">
          <button
            v-for="s in STRENGTHS"
            :key="s.value"
            type="button"
            class="rounded-sm px-2 py-1 text-xs transition-colors hover:bg-hover aria-pressed:bg-card aria-pressed:font-semibold aria-pressed:shadow-xs"
            :aria-pressed="Math.abs(selectedBlur.strength - s.value) < 0.05"
            @click="blurPatch({ strength: s.value })"
          >
            {{ s.label }}
          </button>
        </div>
        <Button
          variant="ghost"
          size="sm"
          :disabled="smartBlur.running.value"
          :aria-busy="smartBlur.running.value"
          @click="smartBlur.track(selectedBlur.id)"
        >
          <Crosshair aria-hidden="true" />
          <span v-if="smartBlur.running.value" class="font-timecode tabular-nums">{{
            smartBlur.label.value
          }}</span>
          <template v-else>{{ selectedBlur.tracked ? "Follow again" : "Follow content" }}</template>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          class="ml-auto"
          aria-keyshortcuts="Delete"
          @click="removeSelected"
        >
          <Trash2 aria-hidden="true" />Remove blur
        </Button>
      </template>
    </div>

    <p
      v-if="toast"
      class="pointer-events-none absolute right-4 bottom-3 z-10 max-w-sm rounded-md bg-popover px-3 py-1.5 text-xs text-popover-foreground shadow-md ring-1 ring-border"
      role="status"
    >
      {{ toast }}
    </p>

    <div
      class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5"
      :style="{ gridTemplateRows: rowTemplate }"
    >
      <span
        class="font-timecode self-start text-2xs whitespace-nowrap text-muted-foreground"
        :class="{ invisible: phone }"
        >{{ formatTimecode(shownTime) }} / {{ formatTimecode(edited) }}</span
      >
      <div
        ref="scroller"
        class="row-span-5 overflow-x-auto overflow-y-hidden pb-1"
        :class="{ 'scroll-thin': trackZoom > 1 }"
        data-testid="timeline-scroller"
      >
        <div
          class="relative grid gap-y-1.5"
          :style="{ width: `${trackZoom * 100}%`, gridTemplateRows: rowTemplate }"
        >
          <!-- Ruler and position slider -->
          <div class="relative h-7">
            <div class="absolute inset-x-0 top-0 h-4" aria-hidden="true">
              <span
                v-for="tick in ticks"
                :key="tick.t"
                class="font-timecode absolute top-0 -translate-x-1/2 text-2xs text-muted-foreground first:translate-x-0"
                :style="{ left: `${tick.left}%` }"
                >{{ formatTimecode(tick.t, tickStep < 1 ? 1 : 0) }}</span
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
          <div
            ref="lanes"
            class="relative row-span-4 grid cursor-ew-resize touch-none gap-y-1.5"
            :style="{ gridTemplateRows: laneTemplate }"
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
              <!-- A diamond where the kept parts meet a cut -->
              <span
                v-for="t in cutMarks"
                :key="`mark-${t}`"
                class="cut-mark pointer-events-none absolute top-1/2"
                :style="{ left: `${pct(t)}%` }"
                aria-hidden="true"
              />
            </div>

            <div class="relative h-9 rounded-md bg-secondary">
              <canvas v-if="hasAudio" ref="wave" class="h-full w-full" aria-hidden="true" />
              <span
                v-else
                class="absolute inset-0 grid place-items-center text-xs text-muted-foreground"
                >No sound recorded</span
              >
            </div>
            <!-- Zoom lane -->
            <div class="relative h-11 rounded-md bg-secondary">
              <!-- The zoom level along the recording: the curve, with a diamond where a zoom settles or leaves. -->
              <svg
                v-if="curve"
                class="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                viewBox="0 0 1000 100"
                preserveAspectRatio="none"
                aria-hidden="true"
                data-testid="zoom-curve"
              >
                <path :d="curveFill" class="curve-fill" />
                <path :d="curvePath" class="curve-line" vector-effect="non-scaling-stroke" />
              </svg>
              <span
                v-for="(k, i) in curve?.keys ?? []"
                :key="`key-${i}`"
                class="diamond pointer-events-none absolute"
                :class="{ 'diamond-on': k.scale > 1 }"
                :style="{ left: `${pct(k.t)}%`, top: `${curveY(k.scale)}%` }"
                aria-hidden="true"
              />
              <span
                v-if="!edit?.zooms.length"
                class="pointer-events-none absolute inset-0 flex items-center px-2 text-2xs text-muted-foreground"
                >{{
                  phone
                    ? "Add a zoom in the Zoom tab"
                    : "Press Z or Add zoom to zoom in at the playhead"
                }}</span
              >
              <div
                v-for="(z, i) in edit?.zooms ?? []"
                :key="z.id"
                class="absolute inset-y-0"
                :style="{ left: `${pct(z.start)}%`, width: `${pct(z.end - z.start)}%` }"
              >
                <button
                  type="button"
                  class="zoom absolute inset-0 flex cursor-grab items-end justify-center rounded-md pb-0.5 text-2xs font-semibold text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring active:cursor-grabbing aria-pressed:ring-2 aria-pressed:ring-foreground"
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
                  <span class="font-timecode pointer-events-none truncate px-2"
                    >{{ z.scale }}×</span
                  >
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

            <!-- Smart Blur lane -->
            <div class="relative rounded-md bg-secondary" :style="{ height: blurLane }">
              <span
                v-if="!edit?.blurs.length"
                class="pointer-events-none absolute inset-0 flex items-center px-2 text-2xs text-muted-foreground"
                >{{
                  phone
                    ? "Add a blur in the Blur tab"
                    : "Press B or Add blur to hide something on screen"
                }}</span
              >
              <div
                v-for="(b, i) in edit?.blurs ?? []"
                :key="b.id"
                class="absolute h-7"
                :style="{
                  left: `${pct(b.start)}%`,
                  width: `${pct(b.end - b.start)}%`,
                  top: `${(blurRows.rows.get(b.id) ?? 0) * 1.75}rem`,
                }"
              >
                <button
                  type="button"
                  class="blur-region absolute inset-0 flex cursor-grab items-center justify-center gap-1 rounded-md text-2xs font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring active:cursor-grabbing aria-pressed:ring-2 aria-pressed:ring-foreground"
                  :aria-pressed="selection?.kind === 'blur' && selection.id === b.id"
                  :aria-label="`Blur ${i + 1}, ${MODE_LABELS[b.mode]}${b.tracked ? ', follows its content' : ''}, ${formatTimecode(b.start)} to ${formatTimecode(b.end)}`"
                  @click="selection = { kind: 'blur', id: b.id }"
                  @pointerdown="
                    startDrag($event, {
                      kind: 'blur-move',
                      id: b.id,
                      grab: timeAt($event) - b.start,
                      length: b.end - b.start,
                    })
                  "
                  @pointermove="moveDrag"
                  @pointerup="endDrag"
                  @pointercancel="endDrag"
                >
                  <Crosshair v-if="b.tracked" class="size-3 shrink-0" aria-hidden="true" />
                  <span class="pointer-events-none truncate">{{ MODE_LABELS[b.mode] }}</span>
                </button>
                <span
                  role="slider"
                  tabindex="0"
                  class="handle handle-start"
                  :aria-label="`Start of blur ${i + 1}`"
                  :aria-valuemin="0"
                  :aria-valuemax="duration"
                  :aria-valuenow="Number(b.start.toFixed(2))"
                  :aria-valuetext="formatTimecode(b.start)"
                  @pointerdown="startDrag($event, { kind: 'blur-edge', id: b.id, edge: 'start' })"
                  @pointermove="moveDrag"
                  @pointerup="endDrag"
                  @pointercancel="endDrag"
                  @keydown="nudgeBlur($event, b.id, 'start')"
                  @keyup="history.endGroup()"
                />
                <span
                  role="slider"
                  tabindex="0"
                  class="handle handle-end"
                  :aria-label="`End of blur ${i + 1}`"
                  :aria-valuemin="0"
                  :aria-valuemax="duration"
                  :aria-valuenow="Number(b.end.toFixed(2))"
                  :aria-valuetext="formatTimecode(b.end)"
                  @pointerdown="startDrag($event, { kind: 'blur-edge', id: b.id, edge: 'end' })"
                  @pointermove="moveDrag"
                  @pointerup="endDrag"
                  @pointercancel="endDrag"
                  @keydown="nudgeBlur($event, b.id, 'end')"
                  @keyup="history.endGroup()"
                />
              </div>
            </div>

            <!-- Playhead -->
            <span
              class="pointer-events-none absolute -top-2 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground shadow-[0_0_0_1px_var(--stage)]"
              :style="{ left: `${percent}%` }"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
      <span class="lane-label" :class="{ 'lane-active': activeLane === 'video' }">
        <Video class="size-4" aria-hidden="true" />Video Track
      </span>
      <span class="lane-label"> <AudioLines class="size-4" aria-hidden="true" />Audio Track </span>
      <span class="lane-label" :class="{ 'lane-active': activeLane === 'zoom' }">
        <ScanSearch class="size-4" aria-hidden="true" />Auto-Zoom
      </span>
      <span class="lane-label self-start" :class="{ 'lane-active': activeLane === 'blur' }">
        <EyeOff class="size-4" aria-hidden="true" />Smart Blur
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
/* Zoom blocks: a light accent wash under the curve, so the curve stays the thing to read. */
.zoom {
  background: color-mix(in oklab, var(--accent) 16%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--accent) 45%, transparent);
}
.curve-line {
  fill: none;
  stroke: var(--accent);
  stroke-width: 2;
}
.curve-fill {
  fill: color-mix(in oklab, var(--accent) 14%, transparent);
}
.diamond {
  width: 9px;
  height: 9px;
  translate: -50% -50%;
  rotate: 45deg;
  border-radius: 2px;
  background: var(--card);
  box-shadow: 0 0 0 1.5px var(--muted-foreground);
}
.diamond-on {
  background: var(--accent);
  box-shadow: 0 0 0 1.5px var(--card);
}
.lane-label {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-left: -0.25rem;
  padding: 0 0.75rem 0 0.625rem;
  border-radius: 0.375rem;
  font-size: 0.8125rem;
  color: var(--muted-foreground);
  white-space: nowrap;
}
.lane-label.self-start {
  height: 1.75rem;
}
/* The track in use: a lit label with the accent bar on its left, as in the concept. */
.lane-active {
  color: var(--foreground);
  background: color-mix(in oklab, var(--accent) 14%, transparent);
}
.lane-active::before {
  content: "";
  position: absolute;
  left: 0;
  top: 15%;
  bottom: 15%;
  width: 3px;
  border-radius: 2px;
  background: var(--accent);
}
.cut-mark {
  width: 10px;
  height: 10px;
  translate: -50% -50%;
  rotate: 45deg;
  border-radius: 2px;
  background: #fff;
  box-shadow: 0 0 0 1.5px var(--accent);
  z-index: 1;
}
/* Blur regions: the neutral track colour from DESIGN.md, hatched like frosted glass, with ink text. */
.blur-region {
  color: #16131d;
  background:
    repeating-linear-gradient(-45deg, rgb(255 255 255 / 0.35) 0 2px, transparent 2px 6px),
    var(--track-blur);
}
@media (prefers-reduced-motion: reduce) {
  .handle::before,
  .handle::after {
    transition: none;
  }
}
</style>
