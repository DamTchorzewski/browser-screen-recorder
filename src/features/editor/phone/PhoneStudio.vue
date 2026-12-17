<script setup lang="ts">
import {
  AudioLines,
  Droplet,
  EyeOff,
  Frame,
  Layers,
  Pause,
  Play,
  ScanSearch,
  ScanText,
  ScissorsLineDashed,
  FastForward,
  Rewind,
  ZoomIn,
} from "@lucide/vue";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import BrandMark from "@/components/BrandMark.vue";
import { Button } from "@/components/ui/button";
import type { Asset, Project } from "@/db/schema";
import { DUCKING_LEVELS } from "@/engine/audio/ducking";
import type { Size } from "@/engine/compositor/layout";
import type { ProjectStyle } from "@/engine/compositor/style";
import { addBlur, type Blur, type BlurBox } from "@/engine/timeline/blur";
import { addZoom, outputDuration, type Zoom } from "@/engine/timeline/edit";
import ExportDialog from "@/features/export/ExportDialog.vue";
import PresetThumb from "@/features/presets/PresetThumb.vue";
import { usePresets } from "@/features/presets/usePresets";
import ProjectMenu from "@/features/projects/ProjectMenu.vue";
import AutoZoomCard from "../AutoZoomCard.vue";
import StudioPreview from "../StudioPreview.vue";
import TimelinePanel, { type TimelineSelection } from "../TimelinePanel.vue";
import type { AutoZoom } from "../useAutoZoom";
import type { Playback } from "../usePlayback";
import type { ProjectEdit } from "../useProjectEdit";
import type { QuietCut } from "../useQuietCut";
import type { SmartBlur } from "../useSmartBlur";
import BottomSheet from "./BottomSheet.vue";
import PhoneCanvasControls from "./PhoneCanvasControls.vue";

/**
 * The studio on a phone: its own layout from the phone concept, not the desktop columns stacked. A header with
 * Export, the stage edge to edge, the transport, the tracks, and a bottom tab bar whose tabs open bottom sheets.
 * Phones cannot capture the screen; they edit and export recordings imported or recorded elsewhere.
 */
const props = defineProps<{
  project: Project;
  backgroundImage: { source: ImageBitmap; size: Size } | null;
  playback: Playback;
  history: ProjectEdit;
  autoZoom: AutoZoom;
  quietCut: QuietCut;
  smartBlur: SmartBlur;
  assets: Asset[];
  aim: Zoom | null;
  blur: Blur | null;
  hasCamera: boolean;
  canHideText: boolean;
}>();
const style = defineModel<ProjectStyle>("styleValue", { required: true });
const selection = defineModel<TimelineSelection>("selection", { default: null });
const emit = defineEmits<{
  aim: [x: number, y: number, done: boolean];
  blurBox: [box: BlurBox, done: boolean];
  upload: [file: File];
  hideText: [];
}>();

type Tab = "canvas" | "zoom" | "blur" | "audio" | "presets";
const TABS: { id: Tab; label: string; icon: typeof Frame; title: string }[] = [
  { id: "canvas", label: "Canvas", icon: Frame, title: "Creative Canvas Controls" },
  { id: "zoom", label: "Zoom", icon: ScanSearch, title: "Auto-Zoom & Smart Redact" },
  { id: "blur", label: "Blur", icon: Droplet, title: "Smart Blur" },
  { id: "audio", label: "Audio", icon: AudioLines, title: "Sound" },
  { id: "presets", label: "Presets", icon: Layers, title: "Presets" },
];
const tab = ref<Tab | null>(null);
const sheetOpen = computed({
  get: () => tab.value !== null,
  set: (open: boolean) => {
    if (!open) tab.value = null;
  },
});
const current = computed(() => TABS.find((t) => t.id === tab.value));
function choose(id: Tab): void {
  tab.value = tab.value === id ? null : id;
}

const { playing, time, duration } = props.playback;
const edit = props.history.edit;
const edited = computed(() => (edit.value ? outputDuration(edit.value) : duration.value));
const shown = computed(() => props.playback.outputTime.value ?? 0);
/** Minutes and seconds with two digits each, as in the concept: 00:15 / 01:00. */
function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
const RATES = [1, 1.2, 1.5, 2] as const;
function cycleRate(): void {
  const i = RATES.indexOf(props.playback.rate.value as (typeof RATES)[number]);
  props.playback.setRate(RATES[(i + 1) % RATES.length] ?? 1);
}

function addZoomHere(): void {
  const e = edit.value;
  if (!e) return;
  const next = addZoom(e, time.value, duration.value);
  if (props.history.apply(next)) {
    const added = next.zooms.find((z) => !e.zooms.some((old) => old.id === z.id));
    if (added) selection.value = { kind: "zoom", id: added.id };
    tab.value = null;
  }
}
function addBlurHere(): void {
  const e = edit.value;
  if (!e) return;
  const added = addBlur(e, time.value, duration.value);
  if (props.history.apply(added.edit)) {
    selection.value = { kind: "blur", id: added.id };
    tab.value = null;
  }
}

const gallery = usePresets();
const allPresets = computed(() => [...gallery.own.value, ...gallery.builtIn.value]);

const screenTrack = computed(() => props.project.tracks.find((t) => t.kind === "screen"));
const ducking = computed(() => {
  const gain = screenTrack.value?.ducking;
  return gain === undefined
    ? null
    : (DUCKING_LEVELS.find((d) => Math.abs(d.value - gain) < 0.01) ?? null);
});
</script>

<template>
  <div class="phone-studio flex min-h-dvh flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
    <header
      class="sticky top-0 z-30 flex items-center gap-3 bg-background/90 px-4 py-2.5 backdrop-blur"
    >
      <div class="flex min-w-0 flex-1 items-center gap-3">
        <RouterLink to="/" class="shrink-0 rounded-md" aria-label="FrameCraft, back to projects">
          <BrandMark class="size-10" />
        </RouterLink>
        <span class="flex min-w-0 flex-col leading-tight">
          <span class="text-base font-semibold" aria-hidden="true">FrameCraft</span>
          <span class="flex items-center gap-1.5 text-xs" role="status">
            <span
              class="size-1.5 rounded-full"
              :class="project.status === 'interrupted' ? 'bg-warning' : 'bg-success'"
              aria-hidden="true"
            />
            <span :class="project.status === 'interrupted' ? 'text-warning' : 'text-success'">{{
              project.status === "interrupted" ? "Interrupted" : "Studio Active"
            }}</span>
          </span>
        </span>
      </div>
      <ExportDialog v-if="edit" :project="project" :style-value="style" :edit="edit" />
      <ProjectMenu :project="project" />
    </header>

    <h1 class="sr-only">{{ project.name }}</h1>

    <StudioPreview
      bare
      :project="project"
      :style-value="style"
      :background-image="backgroundImage"
      :playback="playback"
      :aim="aim"
      :blur="blur"
      @aim="(x, y, done) => emit('aim', x, y, done)"
      @blur-box="(box, done) => emit('blurBox', box, done)"
    />

    <div class="flex flex-col gap-1 px-4 pt-3">
      <input
        type="range"
        class="phone-scrubber h-5 w-full"
        min="0"
        :max="duration"
        step="0.01"
        :value="time"
        :style="{ '--fill': `${duration ? (time / duration) * 100 : 0}%` }"
        aria-label="Playback position"
        :aria-valuetext="`${clock(shown)} of ${clock(edited)}`"
        :disabled="!playback.screen.value"
        @input="playback.seek(Number(($event.target as HTMLInputElement).value))"
      />
      <div class="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          :aria-label="playing ? 'Pause' : 'Play'"
          :disabled="!playback.screen.value"
          @click="playback.toggle()"
        >
          <Pause v-if="playing" aria-hidden="true" class="fill-current" />
          <Play v-else aria-hidden="true" class="translate-x-px fill-current" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Back 5 seconds" @click="playback.step(-5)">
          <Rewind class="fill-current" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Forward 5 seconds"
          @click="playback.step(5)"
        >
          <FastForward class="fill-current" aria-hidden="true" />
        </Button>
        <button
          type="button"
          class="font-timecode ml-1 min-h-8 rounded-md bg-secondary px-2.5 text-xs"
          :aria-label="`${playback.rate.value}x preview speed, change`"
          @click="cycleRate"
        >
          {{ playback.rate.value }}x
        </button>
        <span class="font-timecode ml-auto text-sm text-muted-foreground">
          {{ clock(shown) }} / {{ clock(edited) }}
        </span>
      </div>
    </div>

    <TimelinePanel
      v-model:selection="selection"
      phone
      class="mt-1 border-t border-border"
      :project="project"
      :playback="playback"
      :history="history"
      :auto-zoom="autoZoom"
      :quiet-cut="quietCut"
      :smart-blur="smartBlur"
    />

    <BottomSheet v-if="current" v-model:open="sheetOpen" :title="current.title">
      <PhoneCanvasControls
        v-if="tab === 'canvas'"
        v-model="style"
        :assets="assets"
        :has-camera="hasCamera"
        @upload="(f) => emit('upload', f)"
      />

      <div v-else-if="tab === 'zoom'" class="flex flex-col gap-4">
        <AutoZoomCard
          toggles
          :project="project"
          :history="history"
          :auto-zoom="autoZoom"
          @select-blur="(id) => (selection = { kind: 'blur', id })"
        />
        <Button variant="outline" size="lg" @click="addZoomHere">
          <ZoomIn aria-hidden="true" />Add a zoom at the playhead
        </Button>
      </div>

      <div v-else-if="tab === 'blur'" class="flex flex-col gap-3">
        <p class="text-sm text-muted-foreground">
          Cover an address, a token or a face. Drag the box on the stage; tap it on the Smart Blur
          track to change the effect or let it follow the content.
        </p>
        <Button size="lg" @click="addBlurHere"
          ><EyeOff aria-hidden="true" />Add blur at the playhead</Button
        >
        <Button
          variant="outline"
          size="lg"
          :disabled="!canHideText || smartBlur.running.value"
          aria-describedby="phone-hide-text"
          @click="emit('hideText')"
        >
          <ScanText aria-hidden="true" />Hide private text
        </Button>
        <p id="phone-hide-text" class="text-xs text-muted-foreground">
          {{
            canHideText
              ? "Finds e-mail addresses, phone numbers and keys in the frame on screen."
              : "Needs the browser's text detector, which phone browsers do not have yet."
          }}
        </p>
      </div>

      <div v-else-if="tab === 'audio'" class="flex flex-col gap-4">
        <p class="text-sm">
          {{
            screenTrack?.hasAudio
              ? "This video has sound: the waveform is on the Audio track."
              : "This video has no sound."
          }}
        </p>
        <Button
          variant="outline"
          size="lg"
          :disabled="quietCut.running.value || !screenTrack?.hasAudio"
          :aria-busy="quietCut.running.value"
          @click="quietCut.run()"
        >
          <ScissorsLineDashed aria-hidden="true" />{{
            quietCut.running.value ? quietCut.label.value : "Cut quiet parts"
          }}
        </Button>
        <p
          v-if="quietCut.message.value && !quietCut.running.value"
          class="text-xs text-muted-foreground"
          role="status"
        >
          {{ quietCut.message.value }}
        </p>
        <div class="rounded-lg border border-border p-3 text-sm">
          <p class="font-medium">Audio ducking</p>
          <p class="mt-1 text-xs text-muted-foreground">
            <template v-if="ducking">
              The sound of the screen went {{ ducking.hint }} while you spoke in this recording.
            </template>
            <template v-else>
              Ducking works while recording on a computer, with the microphone and the sound of the
              screen on. Phone browsers cannot record the screen.
            </template>
          </p>
        </div>
      </div>

      <div v-else-if="tab === 'presets'" class="flex flex-col gap-3">
        <ul class="grid grid-cols-2 gap-2.5">
          <li v-for="p in allPresets" :key="p.key">
            <button
              type="button"
              class="flex w-full flex-col gap-1.5 rounded-lg border border-border p-1.5 text-left text-sm hover:bg-hover"
              :aria-label="`Apply the ${p.preset.name} preset`"
              @click="style = gallery.apply(p.preset)"
            >
              <span class="grid aspect-[4/3] w-full place-items-center rounded-md bg-stage p-1">
                <PresetThumb :preset-style="p.preset.style" class="h-full max-w-full" />
              </span>
              <span class="truncate px-0.5">{{ p.preset.name }}</span>
            </button>
          </li>
        </ul>
        <RouterLink to="/presets" class="text-sm text-link underline underline-offset-2">
          All presets, import and export
        </RouterLink>
      </div>
    </BottomSheet>

    <nav
      class="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur"
      aria-label="Studio tools"
    >
      <ul class="grid grid-cols-5 gap-1">
        <li v-for="t in TABS" :key="t.id">
          <button
            type="button"
            class="flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-lg text-xs text-muted-foreground aria-expanded:bg-secondary aria-expanded:text-foreground"
            :aria-expanded="tab === t.id"
            @click="choose(t.id)"
          >
            <component :is="t.icon" class="size-5" aria-hidden="true" />
            {{ t.label }}
          </button>
        </li>
      </ul>
    </nav>
  </div>
</template>

<style scoped>
/* The scrubber above the transport: a thin line, ember up to the playhead, with a white thumb. */
.phone-scrubber {
  appearance: none;
  background: linear-gradient(90deg, var(--primary) var(--fill), var(--secondary) var(--fill))
    center / 100% 3px no-repeat;
  cursor: pointer;
}
.phone-scrubber::-webkit-slider-thumb {
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 9999px;
  background: #fff;
  box-shadow: 0 0 0 1px var(--input);
}
.phone-scrubber::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border: 0;
  border-radius: 9999px;
  background: #fff;
}
</style>
