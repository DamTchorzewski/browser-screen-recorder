<script setup lang="ts">
import { useResizeObserver } from "@vueuse/core";
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { PenLine } from "@lucide/vue";
import StageFrame from "@/components/StageFrame.vue";
import type { Project } from "@/db/schema";
import { Compositor, type TrackFrame } from "@/engine/compositor/compositor";
import { outputSize, type Size } from "@/engine/compositor/layout";
import type { ProjectStyle } from "@/engine/compositor/style";
import { CursorFrames } from "@/engine/analysis/cursor-frame";
import { cursorSprite } from "@/engine/analysis/cursor-sprite";
import { autoZoomOf, zoomAt, zoomView, type Zoom } from "@/engine/timeline/edit";
import { blurBoxAt, blursAt, clampBox, type Blur, type BlurBox } from "@/engine/timeline/blur";
import { mediaStore } from "@/features/projects/services";
import type { Playback } from "./usePlayback";

/**
 * The editor preview: the recording played through the WebGL compositor with the project style, at the size of
 * the stage times the device pixel ratio. The videos are hidden decoders; the canvas is what the export will be.
 */
const props = defineProps<{
  project: Project;
  styleValue: ProjectStyle;
  backgroundImage: { source: ImageBitmap; size: Size } | null;
  playback: Playback;
  /** A zoom being aimed: the stage shows the whole frame and the zoom's view as a frame to drag. */
  aim?: Zoom | null;
  /** A blur region being placed: the stage shows the whole frame and the region as a box to drag. */
  blur?: Blur | null;
  /** Edge to edge, without the dark frame: the phone studio. */
  bare?: boolean;
}>();
const emit = defineEmits<{
  /** The new focus of the aimed zoom, as fractions of the frame; `done` at the end of a drag. */
  aim: [x: number, y: number, done: boolean];
  /** The new box of the selected blur region at the playhead (fractions of the recording). */
  blurBox: [box: BlurBox, done: boolean];
}>();

/** Where the recording sits on the stage, in fractions of the canvas: maps blur boxes onto it. */
const win = ref({ x: 0, y: 0, width: 1, height: 1 });
const blurBox = computed(() => (props.blur ? blurBoxAt(props.blur, time.value) : null));
let placing: { mode: "move" | "size"; x: number; y: number; box: BlurBox } | null = null;
function stageSize(event: PointerEvent): DOMRect | undefined {
  return (
    stage.value?.getBoundingClientRect() ??
    (event.currentTarget as HTMLElement).getBoundingClientRect()
  );
}
function onBlurDown(event: PointerEvent, mode: "move" | "size"): void {
  if (!blurBox.value) return;
  event.stopPropagation();
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  placing = { mode, x: event.clientX, y: event.clientY, box: { ...blurBox.value } };
}
function onBlurMove(event: PointerEvent): void {
  const rect = stageSize(event);
  if (!placing || !rect) return;
  // Pointer travel in fractions of the recording.
  const dx = (event.clientX - placing.x) / (rect.width * win.value.width);
  const dy = (event.clientY - placing.y) / (rect.height * win.value.height);
  const b = placing.box;
  const next =
    placing.mode === "move"
      ? { ...b, x: b.x + dx, y: b.y + dy }
      : { ...b, width: b.width + dx, height: b.height + dy };
  emit("blurBox", clampBox(next), false);
}
function onBlurUp(): void {
  if (!placing || !blurBox.value) return;
  placing = null;
  emit("blurBox", blurBox.value, true);
}
/** Arrow keys move the box by 1 % of the frame (5 % with Shift); on the corner they resize it. */
function onBlurKey(event: KeyboardEvent, mode: "move" | "size"): void {
  const b = blurBox.value;
  if (!b) return;
  const step = event.shiftKey ? 0.05 : 0.01;
  const moves: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  const move = moves[event.key];
  if (!move) return;
  event.preventDefault();
  event.stopPropagation();
  const next =
    mode === "move"
      ? { ...b, x: b.x + move[0], y: b.y + move[1] }
      : { ...b, width: b.width + move[0], height: b.height + move[1] };
  emit("blurBox", clampBox(next), true);
}

const cursorFrames = computed(
  () => new CursorFrames((screenTrack.value?.width ?? 16) / (screenTrack.value?.height ?? 9)),
);
// The drawn cursor matches the recorded one: white or black.
watch(
  () => props.project.cursor?.fill,
  (fill) => {
    if (fill) compositor.value?.setCursorSprite(cursorSprite(fill));
    requestDraw();
  },
);
watch(() => props.project.cursor, requestDraw);

const aimView = computed(() => (props.aim ? zoomView(props.aim) : null));
let aiming: { dx: number; dy: number } | null = null;
function aimFrom(event: PointerEvent): { x: number; y: number } | null {
  const box = (event.currentTarget as HTMLElement).parentElement?.getBoundingClientRect();
  if (!box) return null;
  return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
}
function onAimDown(event: PointerEvent): void {
  const p = aimFrom(event);
  if (!p || !props.aim) return;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  aiming = { dx: props.aim.x - p.x, dy: props.aim.y - p.y };
}
function onAimMove(event: PointerEvent): void {
  const p = aimFrom(event);
  if (!p || !aiming) return;
  emit("aim", p.x + aiming.dx, p.y + aiming.dy, false);
}
function onAimUp(): void {
  if (!aiming || !props.aim) return;
  aiming = null;
  emit("aim", props.aim.x, props.aim.y, true);
}
/** Arrow keys move the aimed view by 2 % of the frame (10 % with Shift). */
function onAimKey(event: KeyboardEvent): void {
  if (!props.aim) return;
  const step = event.shiftKey ? 0.1 : 0.02;
  const moves: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  const move = moves[event.key];
  if (!move) return;
  event.preventDefault();
  // Start from the view's centre, so a focus pushed against an edge moves at once.
  const v = zoomView(props.aim);
  const x = Math.min(1, Math.max(0, v.x + v.width / 2 + move[0]));
  const y = Math.min(1, Math.max(0, v.y + v.height / 2 + move[1]));
  emit("aim", x, y, true);
}

const screenUrl = ref<string | null>(null);
const cameraUrl = ref<string | null>(null);
const missing = ref(false);
const failure = ref<string | null>(null);
const screen = ref<HTMLVideoElement | null>(null);
const camera = ref<HTMLVideoElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const stage = ref<HTMLElement | null>(null);
const compositor = shallowRef<Compositor | null>(null);
const frames = ref(0);
const { playing, time, duration } = props.playback;

/**
 * The Smart Redact card over the stage: what is hidden at the playhead, as in the concept. Shown in the
 * editor only; the export draws the regions themselves.
 */
const MODE_NAMES = { blur: "Blur", pixelate: "Pixelate" } as const;
const redact = computed(() => {
  const edit = props.playback.edit.value;
  if (!edit || props.aim) return null;
  const t = time.value;
  const active = edit.blurs
    .map((b, i) => ({ b, n: i + 1 }))
    .filter(({ b }) => t >= b.start && t < b.end);
  if (!active.length) return null;
  const effect = active.every(({ b }) => b.mode === "pixelate") ? "PIXELATED" : "BLURRED";
  const how = active.some(({ b }) => b.tracked)
    ? "AUTO-REDACT"
    : active.every(({ b }) => b.watermark)
      ? "WATERMARK"
      : "MANUAL";
  return {
    chip: `${effect} • ${how}`,
    lines: active.slice(0, 3).map(({ b, n }) => ({
      id: b.id,
      label: b.watermark ? "Watermark" : `Region ${n}`,
      detail: `${MODE_NAMES[b.mode]}${b.tracked ? ", follows its content" : b.watermark ? ", whole video" : ""}`,
    })),
    more: Math.max(0, active.length - 3),
  };
});
watch(
  screen,
  (el) => {
    props.playback.attach(el);
  },
  { immediate: true },
);
props.playback.setSeekListener(() => {
  syncCamera(true);
});

const screenTrack = computed(() => props.project.tracks.find((t) => t.kind === "screen"));
const cameraTrack = computed(() => props.project.tracks.find((t) => t.kind === "camera"));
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
  const edit = props.playback.edit.value;
  const unzoomed = !!props.aim || !!props.blur;
  const layout = c.render({
    style: props.styleValue,
    screen: track(screen.value, screenTrack.value),
    camera: cameraUrl.value ? track(camera.value, cameraTrack.value) : null,
    cursor: cursorFrames.value.at(props.project.cursor, props.styleValue.cursor, time.value),
    zoom: edit && !unzoomed ? zoomAt(edit, time.value) : undefined,
    follow:
      edit && !unzoomed && autoZoomOf(edit).follow
        ? cursorFrames.value.focus(props.project.cursor, time.value)
        : null,
    blurs: edit ? blursAt(edit, time.value) : undefined,
  });
  const cw = canvas.value?.width ?? 1;
  const ch = canvas.value?.height ?? 1;
  const w = layout.window;
  const next = { x: w.x / cw, y: w.y / ch, width: w.width / cw, height: w.height / ch };
  const old = win.value;
  if (Math.abs(old.x - next.x) + Math.abs(old.y - next.y) + Math.abs(old.width - next.width) > 1e-4)
    win.value = next;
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
  // Smoother than timeupdate (4 per second) for the timeline's playhead; also skips cuts and sets the speed.
  props.playback.follow();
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
    if (props.project.cursor)
      compositor.value.setCursorSprite(cursorSprite(props.project.cursor.fill));
    fitCanvas();
  } catch (e) {
    failure.value = e instanceof Error ? e.message : "The preview could not start.";
  }
});
useResizeObserver(stage, fitCanvas);
watch(ratio, fitCanvas);
watch(() => props.styleValue, requestDraw, { deep: true });
// A changed cut or zoom, or a seek while paused, shows at once.
watch([props.playback.edit, time, () => props.aim, () => props.blur], () => {
  if (!playing.value) requestDraw();
});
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
  props.playback.setSeekListener(null);
  props.playback.attach(null);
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
  if (c.playbackRate !== s.playbackRate) c.playbackRate = s.playbackRate;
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
</script>

<template>
  <div>
    <div>
      <div
        id="studio-stage"
        ref="stage"
        class="studio-stage mx-auto w-full"
        :style="{ maxWidth: `min(100%, calc(62vh * ${ratio}))` }"
      >
        <StageFrame :aspect="`${output.width} / ${output.height}`" :bare="bare">
          <p
            v-if="missing || failure"
            class="grid h-full place-items-center p-6 text-center text-muted-foreground"
          >
            {{ failure ?? "The recording file is missing from this browser's storage." }}
          </p>
          <canvas
            v-show="!missing && !failure"
            ref="canvas"
            class="block h-full w-full"
            role="img"
            :aria-label="`Preview, ${output.width} × ${output.height}`"
            data-testid="preview"
            :data-frames="frames"
            @click="playback.toggle()"
          />
          <div
            v-if="aimView && !missing && !failure"
            class="absolute inset-0 bg-[#16131d]/25"
            aria-hidden="true"
          />
          <button
            v-if="aimView && aim && !missing && !failure"
            type="button"
            class="absolute cursor-move touch-none rounded-md border-2 border-accent bg-accent/10 shadow-[0_0_0_9999px_rgb(22_19_29/0.35)] outline-none focus-visible:ring-4 focus-visible:ring-ring"
            :style="{
              left: `${aimView.x * 100}%`,
              top: `${aimView.y * 100}%`,
              width: `${aimView.width * 100}%`,
              height: `${aimView.height * 100}%`,
            }"
            :aria-label="`Zoom view, ${aim.scale}×. Drag or use the arrow keys to aim it.`"
            data-testid="zoom-aim"
            @pointerdown="onAimDown"
            @pointermove="onAimMove"
            @pointerup="onAimUp"
            @pointercancel="onAimUp"
            @keydown="onAimKey"
          >
            <span
              class="font-timecode absolute top-1 left-1 rounded-sm bg-accent px-1 text-2xs font-semibold text-accent-foreground"
              aria-hidden="true"
              >{{ aim.scale }}×</span
            >
          </button>
          <div
            v-if="blur && blurBox && !missing && !failure"
            class="absolute"
            :style="{
              left: `${(win.x + blurBox.x * win.width) * 100}%`,
              top: `${(win.y + blurBox.y * win.height) * 100}%`,
              width: `${blurBox.width * win.width * 100}%`,
              height: `${blurBox.height * win.height * 100}%`,
            }"
          >
            <button
              type="button"
              class="absolute inset-0 cursor-move touch-none rounded-sm border-2 border-dashed border-white shadow-[0_0_0_1px_#16131d] outline-none focus-visible:ring-4 focus-visible:ring-ring"
              aria-label="Blur region. Drag or use the arrow keys to move it."
              data-testid="blur-box"
              @pointerdown="onBlurDown($event, 'move')"
              @pointermove="onBlurMove"
              @pointerup="onBlurUp"
              @pointercancel="onBlurUp"
              @keydown="onBlurKey($event, 'move')"
            />
            <button
              type="button"
              class="absolute -right-3 -bottom-3 grid size-6 cursor-nwse-resize touch-none place-items-center rounded-sm outline-none focus-visible:ring-4 focus-visible:ring-ring"
              aria-label="Resize the blur region. Drag or use the arrow keys."
              data-testid="blur-resize"
              @pointerdown="onBlurDown($event, 'size')"
              @pointermove="onBlurMove"
              @pointerup="onBlurUp"
              @pointercancel="onBlurUp"
              @keydown="onBlurKey($event, 'size')"
            >
              <span
                class="size-3 rounded-sm border-2 border-[#16131d] bg-white"
                aria-hidden="true"
              />
            </button>
          </div>
          <div
            v-if="redact && !missing && !failure"
            class="redact pointer-events-none absolute bottom-[6%] left-[3%] flex flex-col text-white"
            :class="
              bare
                ? 'max-w-[62%] gap-1 rounded-lg px-2 py-1.5 text-[0.5625rem]'
                : 'max-w-[46%] min-w-48 gap-1.5 rounded-xl px-3 py-2.5'
            "
            data-testid="smart-redact"
          >
            <div class="flex items-center gap-2">
              <PenLine class="size-3.5 shrink-0" aria-hidden="true" />
              <span
                class="font-semibold whitespace-nowrap"
                :class="bare ? '' : 'text-xs sm:text-sm'"
                >Smart Redact</span
              >
              <span
                class="ml-auto rounded-full border border-white/25 bg-white/10 px-1.5 py-px font-medium tracking-wide whitespace-nowrap"
                :class="bare ? 'text-[0.5rem]' : 'text-[0.625rem]'"
                >{{ redact.chip }}</span
              >
            </div>
            <ul
              class="flex flex-col gap-0.5 text-white/80"
              :class="bare ? '' : 'text-[0.6875rem] sm:text-xs'"
            >
              <li v-for="line in redact.lines" :key="line.id" class="flex items-center gap-2">
                <span class="shrink-0">{{ line.label }}:</span>
                <span class="redacted h-2.5 min-w-8 flex-1 rounded-sm" aria-hidden="true" />
                <span class="shrink-0 text-white/60">{{ line.detail }}</span>
              </li>
              <li v-if="redact.more" class="text-white/60">and {{ redact.more }} more</li>
            </ul>
          </div>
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
  </div>
</template>

<style scoped>
/* The Smart Redact card: frosted glass over the picture, as in the concept. */
.redact {
  background: rgb(22 19 29 / 0.62);
  backdrop-filter: blur(14px) saturate(1.2);
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 0.12),
    0 12px 32px -12px rgb(0 0 0 / 0.6);
}
.redacted {
  background: linear-gradient(90deg, rgb(255 255 255 / 0.35), rgb(255 255 255 / 0.12));
  filter: blur(2px);
}
/* The stage in fullscreen: the frame as large as the screen allows, on black. */
.studio-stage:fullscreen {
  display: grid;
  max-width: none !important;
  place-items: center;
  background: #000;
  padding: 2vmin;
}
</style>
