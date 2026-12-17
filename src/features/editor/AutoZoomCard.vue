<script setup lang="ts">
import { AudioWaveform, ChevronRight, MousePointer2, ScanSearch, SquareDashed } from "@lucide/vue";
import InfoTip from "@/components/InfoTip.vue";
import { computed } from "vue";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { Project } from "@/db/schema";
import { DUCKING_LEVELS } from "@/engine/audio/ducking";
import { setWatermark, watermarkOf } from "@/engine/timeline/blur";
import { autoZoomOf, removeAutoZooms, setAutoZoom, ZOOM_RESPONSES } from "@/engine/timeline/edit";
import type { AutoZoom } from "./useAutoZoom";
import type { ProjectEdit } from "./useProjectEdit";

/**
 * The Auto-zoom engine and the redact and sound rows under it, as in the concept's "Creative Canvas Controls"
 * (desktop) and "Auto-Zoom & Smart Redact" (phone sheet). Every change is one undo step.
 */
const props = defineProps<{
  project: Project;
  history: ProjectEdit;
  autoZoom: AutoZoom;
  /**
   * The phone sheet: Cursor follow and Watermark redact are toggles in their rows. On the desktop every row
   * opens with a chevron, with its switch and settings inside.
   */
  toggles?: boolean;
}>();
const emit = defineEmits<{ selectBlur: [id: string] }>();

const edit = props.history.edit;
const options = computed(() => (edit.value ? autoZoomOf(edit.value) : null));
const autoCount = computed(() => edit.value?.zooms.filter((z) => z.auto).length ?? 0);
const engineOn = computed(() => autoCount.value > 0 || props.autoZoom.running.value);
const duration = computed(() => props.project.durationMs / 1000);

function toggleEngine(on: boolean): void {
  if (!edit.value) return;
  if (on) void props.autoZoom.run();
  else props.history.apply(removeAutoZooms(edit.value));
}

/** The Scale slider: 1 means "picked from the clicks", above it a fixed level. */
const scaleValue = computed(() => options.value?.scale ?? 1);
const scaleText = computed(() =>
  options.value?.scale ? `${options.value.scale.toFixed(2)}x` : "by the clicks",
);
function setScale(v: number[] | undefined): void {
  const value = v?.[0];
  if (!edit.value || value === undefined) return;
  props.history.apply(
    setAutoZoom(edit.value, { scale: value <= 1.001 ? null : value }),
    "auto-zoom-scale",
  );
}

const responseIndex = computed(() => {
  const ramp = options.value?.ramp ?? 0.6;
  let best = 0;
  ZOOM_RESPONSES.forEach((r, i) => {
    if (Math.abs(r.value - ramp) < Math.abs((ZOOM_RESPONSES[best]?.value ?? 0) - ramp)) best = i;
  });
  return best;
});
function setResponse(v: number[] | undefined): void {
  const r = ZOOM_RESPONSES[v?.[0] ?? 1];
  if (edit.value && r)
    props.history.apply(setAutoZoom(edit.value, { ramp: r.value }), "auto-zoom-ramp");
}

function setFollow(on: boolean): void {
  if (edit.value) props.history.apply(setAutoZoom(edit.value, { follow: on }));
}

const watermark = computed(() => (edit.value ? watermarkOf(edit.value) : undefined));
function toggleWatermark(on: boolean): void {
  if (!edit.value) return;
  const next = setWatermark(edit.value, on, duration.value);
  if (props.history.apply(next.edit) && next.id) emit("selectBlur", next.id);
}

const WATERMARK_HINT =
  "Pixelates a corner for the whole video: a logo, a badge, a name. Drag the box on the stage.";
const followHint = computed(() =>
  props.project.cursor
    ? "While zoomed in, the view glides after the cursor."
    : "Turn on the Auto-zoom engine first: it finds the cursor.",
);

const screenTrack = computed(() => props.project.tracks.find((t) => t.kind === "screen"));
const ducking = computed(() => {
  const gain = screenTrack.value?.ducking;
  if (gain === undefined) return null;
  return DUCKING_LEVELS.find((d) => Math.abs(d.value - gain) < 0.01) ?? null;
});
</script>

<template>
  <div v-if="options" class="flex flex-col gap-2.5">
    <section class="engine flex flex-col gap-4 rounded-lg p-3.5" aria-labelledby="az-title">
      <div class="flex items-center justify-between gap-3">
        <h3 id="az-title" class="flex items-center gap-2 text-sm font-semibold">
          <ScanSearch class="size-4 text-accent" aria-hidden="true" />Auto-Zoom Engine
        </h3>
        <Switch
          class="accent-switch"
          :model-value="engineOn"
          :disabled="autoZoom.running.value"
          aria-labelledby="az-title"
          aria-describedby="az-state"
          @update:model-value="toggleEngine"
        />
      </div>
      <p id="az-state" class="sr-only" role="status">
        <template v-if="autoZoom.running.value">{{ autoZoom.label.value }}</template>
        <template v-else-if="autoCount">
          {{ autoCount }} {{ autoCount === 1 ? "zoom" : "zooms" }} where the cursor clicks
        </template>
        <template v-else>Off: zooms where the cursor clicks</template>
      </p>
      <div class="flex flex-col gap-2">
        <span class="text-sm" aria-hidden="true">Scale: {{ scaleText }}</span>
        <Slider
          class="accent-slider"
          :model-value="[scaleValue]"
          :min="1"
          :max="3"
          :step="0.05"
          thumb-label="Auto-zoom scale"
          :value-text="scaleText"
          @update:model-value="setScale"
          @value-commit="history.endGroup()"
        />
      </div>
      <div class="flex flex-col gap-2">
        <span class="text-sm" aria-hidden="true"
          >Response: {{ ZOOM_RESPONSES[responseIndex]?.label }}</span
        >
        <Slider
          class="accent-slider"
          :model-value="[responseIndex]"
          :min="0"
          :max="ZOOM_RESPONSES.length - 1"
          :step="1"
          thumb-label="Zoom response"
          :value-text="ZOOM_RESPONSES[responseIndex]?.label"
          @update:model-value="setResponse"
          @value-commit="history.endGroup()"
        />
      </div>
    </section>

    <!-- Cursor follow -->
    <div v-if="toggles" class="row">
      <span class="flex items-center gap-3 text-sm font-medium">
        <MousePointer2 class="size-4 text-muted-foreground" aria-hidden="true" /><span
          id="az-follow"
          >Cursor follow</span
        >
        <InfoTip label="About Cursor follow">{{ followHint }}</InfoTip>
      </span>
      <Switch
        class="accent-switch"
        :model-value="options.follow"
        :disabled="!project.cursor"
        aria-labelledby="az-follow"
        @update:model-value="setFollow"
      />
    </div>
    <details v-else class="row-details group">
      <summary class="row cursor-pointer list-none">
        <span class="flex items-center gap-3 text-sm font-medium">
          <MousePointer2 class="size-4 text-muted-foreground" aria-hidden="true" />Cursor Follow
        </span>
        <span class="flex items-center gap-2 text-xs text-muted-foreground">
          {{ options.follow ? "On" : "Off" }}
          <ChevronRight class="chevron size-4" aria-hidden="true" />
        </span>
      </summary>
      <div class="flex flex-col gap-3 px-3 pt-3 pb-1">
        <div class="flex items-center justify-between gap-3">
          <span id="az-follow" class="text-sm">Cursor follow</span>
          <Switch
            class="accent-switch"
            :model-value="options.follow"
            :disabled="!project.cursor"
            aria-labelledby="az-follow"
            aria-describedby="az-follow-hint"
            @update:model-value="setFollow"
          />
        </div>
        <p id="az-follow-hint" class="-mt-2 text-xs text-muted-foreground">{{ followHint }}</p>
        <slot name="cursor" />
      </div>
    </details>

    <!-- Audio ducking: a record-time setting, shown with what it did -->
    <details class="row-details group">
      <summary class="row cursor-pointer list-none">
        <span class="flex items-center gap-3 text-sm font-medium">
          <AudioWaveform class="size-4 text-muted-foreground" aria-hidden="true" />{{
            toggles ? "Audio ducking" : "Audio Ducking"
          }}
        </span>
        <span class="flex items-center gap-2 text-xs text-muted-foreground">
          {{ ducking ? ducking.label : "Off" }}
          <ChevronRight class="chevron size-4" aria-hidden="true" />
        </span>
      </summary>
      <p class="px-3 pt-2 pb-1 text-xs text-muted-foreground">
        <template v-if="ducking">
          The sound of the screen went {{ ducking.hint }} while you spoke in this recording.
        </template>
        <template v-else-if="project.imported">
          This video was imported: its sound is one track, so there is nothing to duck.
        </template>
        <template v-else>
          Not used in this recording. Ducking works while recording, when both the microphone and
          the sound of the screen are on: turn it on on the Record page.
        </template>
      </p>
    </details>

    <!-- Watermark redact -->
    <div v-if="toggles" class="row">
      <span class="flex items-center gap-3 text-sm font-medium">
        <SquareDashed class="size-4 text-muted-foreground" aria-hidden="true" /><span
          id="az-watermark"
          >Watermark redact</span
        >
        <InfoTip label="About Watermark redact">{{ WATERMARK_HINT }}</InfoTip>
      </span>
      <Switch
        class="accent-switch"
        :model-value="!!watermark"
        aria-labelledby="az-watermark"
        @update:model-value="toggleWatermark"
      />
    </div>
    <details v-else class="row-details group">
      <summary class="row cursor-pointer list-none">
        <span class="flex items-center gap-3 text-sm font-medium">
          <SquareDashed class="size-4 text-muted-foreground" aria-hidden="true" />Watermark Redact
        </span>
        <span class="flex items-center gap-2 text-xs text-muted-foreground">
          {{ watermark ? "On" : "Off" }}
          <ChevronRight class="chevron size-4" aria-hidden="true" />
        </span>
      </summary>
      <div class="flex flex-col gap-2 px-3 pt-3 pb-1">
        <div class="flex items-center justify-between gap-3">
          <span id="az-watermark" class="text-sm">Watermark redact</span>
          <Switch
            class="accent-switch"
            :model-value="!!watermark"
            aria-labelledby="az-watermark"
            aria-describedby="az-watermark-hint"
            @update:model-value="toggleWatermark"
          />
        </div>
        <p id="az-watermark-hint" class="text-xs text-muted-foreground">{{ WATERMARK_HINT }}</p>
      </div>
    </details>
  </div>
</template>

<style scoped>
.engine {
  border: 1px solid color-mix(in oklab, var(--accent) 70%, var(--border));
  background: color-mix(in oklab, var(--accent) 12%, transparent);
}
.row {
  display: flex;
  min-height: 2.75rem;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 0.375rem 0.75rem;
}
.row-details > summary::-webkit-details-marker {
  display: none;
}
.chevron {
  transition: rotate 150ms;
}
.row-details[open] .chevron {
  rotate: 90deg;
}
@media (prefers-reduced-motion: reduce) {
  .chevron {
    transition: none;
  }
}
.row-details[open] > summary {
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
}
</style>
