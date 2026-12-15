<script setup lang="ts">
import { Download, Film, Image as ImageIcon, Play } from "@lucide/vue";
import { useLocalStorage } from "@vueuse/core";
import { canEncodeVideo } from "mediabunny";
import { computed, onMounted, ref, watch } from "vue";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Project } from "@/db/schema";
import {
  defaultExportSettings,
  estimateBytes,
  EXPORT_FORMATS,
  exportSettingsSchema,
  exportSize,
  GIF_FRAME_RATES,
  GIF_RESOLUTIONS,
  VIDEO_FRAME_RATES,
  VIDEO_RESOLUTIONS,
  type ExportFormat,
  type ExportSettings,
} from "@/engine/codec/settings";
import type { ProjectStyle } from "@/engine/compositor/style";
import { outputDuration, type Edit } from "@/engine/timeline/edit";
import { formatBytes, formatTimecode } from "@/lib/format";
import { download, useExport } from "./useExport";

const props = defineProps<{ project: Project; styleValue: ProjectStyle; edit: Edit }>();

const open = ref(false);
const stored = useLocalStorage<ExportSettings>("framecraft:export", defaultExportSettings());
// A stored value from an older version (or edited by hand) falls back to the defaults.
const settings = ref<ExportSettings>(
  exportSettingsSchema.safeParse(stored.value).data ?? defaultExportSettings(),
);
watch(settings, (v) => (stored.value = v), { deep: true });

const { state, progress, result, error, startedAt, start, cancel, reset } = useExport();
const av1Supported = ref(false);
onMounted(async () => {
  av1Supported.value = await canEncodeVideo("av1", { width: 1920, height: 1080 }).catch(
    () => false,
  );
});

const FORMAT_INFO: Record<ExportFormat, { label: string; hint: string }> = {
  mp4: { label: "MP4", hint: "Plays everywhere: YouTube, LinkedIn, Slack, any phone." },
  webm: { label: "WebM", hint: "Open format, a little smaller; plays in browsers." },
  gif: { label: "GIF", hint: "Loops silently in chats, docs and READMEs. Keep it short." },
};

const isGif = computed(() => settings.value.format === "gif");
const resolutions = computed<readonly number[]>(() =>
  isGif.value ? GIF_RESOLUTIONS : VIDEO_RESOLUTIONS,
);
const frameRates = computed<readonly number[]>(() =>
  isGif.value ? GIF_FRAME_RATES : VIDEO_FRAME_RATES,
);
const screenTrack = computed(() => props.project.tracks.find((t) => t.kind === "screen"));
const size = computed(() =>
  exportSize(
    props.styleValue.aspect,
    { width: screenTrack.value?.width ?? 1920, height: screenTrack.value?.height ?? 1080 },
    settings.value.resolution,
  ),
);
const duration = computed(() => outputDuration(props.edit));
const estimate = computed(() =>
  estimateBytes(
    settings.value,
    size.value,
    duration.value,
    props.project.tracks.some((t) => t.hasAudio),
  ),
);
const resolutionLabel = (r: number) => (r === 2160 ? "4K" : `${r}p`);

function setFormat(format: ExportFormat): void {
  if (format === settings.value.format) return;
  const wasGif = isGif.value;
  const next = { ...settings.value, format };
  // Moving between video and GIF swaps the size and frame-rate lists for their own defaults.
  if (wasGif !== (format === "gif")) {
    const d = defaultExportSettings(format);
    next.resolution = d.resolution;
    next.fps = d.fps;
  }
  settings.value = next;
}

const percent = computed(() =>
  progress.value.frames ? Math.round((progress.value.frame / progress.value.frames) * 100) : 0,
);
const remaining = computed(() => {
  const { frame, frames } = progress.value;
  if (frame < 5 || !frames) return null;
  const elapsed = (performance.now() - startedAt.value) / 1000;
  return (elapsed / frame) * (frames - frame);
});

function onOpenChange(value: boolean): void {
  // Closing the dialog while it runs cancels the export.
  if (!value) {
    cancel();
    if (state.value !== "running") reset();
  }
  open.value = value;
}
</script>

<template>
  <Dialog :open="open" @update:open="onOpenChange">
    <DialogTrigger as-child>
      <Button
        class="bg-ember font-semibold text-[#16131d] shadow-[0_8px_24px_-10px_#ff5e7a] hover:brightness-110"
        ><Download aria-hidden="true" />Export</Button
      >
    </DialogTrigger>
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle class="">Export</DialogTitle>
        <DialogDescription>
          Rendered and encoded in this browser; nothing is uploaded.
        </DialogDescription>
      </DialogHeader>

      <form
        v-if="state === 'idle'"
        id="export-form"
        class="flex flex-col gap-5"
        @submit.prevent="start(project, styleValue, edit, settings)"
      >
        <div class="flex flex-col gap-2">
          <span id="exp-format" class="text-sm font-medium">Format</span>
          <ToggleGroup
            type="single"
            :model-value="settings.format"
            aria-labelledby="exp-format"
            @update:model-value="(v) => v && setFormat(v as ExportFormat)"
          >
            <ToggleGroupItem v-for="f in EXPORT_FORMATS" :key="f" :value="f">
              <ImageIcon v-if="f === 'gif'" aria-hidden="true" />
              <Film v-else aria-hidden="true" />
              {{ FORMAT_INFO[f].label }}
            </ToggleGroupItem>
          </ToggleGroup>
          <p class="text-xs text-muted-foreground">{{ FORMAT_INFO[settings.format].hint }}</p>
        </div>

        <div class="flex flex-col gap-2">
          <span id="exp-size" class="text-sm font-medium">Size</span>
          <ToggleGroup
            type="single"
            :model-value="String(settings.resolution)"
            aria-labelledby="exp-size"
            @update:model-value="(v) => v && (settings.resolution = Number(v))"
          >
            <ToggleGroupItem v-for="r in resolutions" :key="r" :value="String(r)">
              <span class="font-timecode">{{ resolutionLabel(r) }}</span>
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div class="flex flex-col gap-2">
          <span id="exp-fps" class="text-sm font-medium">Frame rate</span>
          <ToggleGroup
            type="single"
            :model-value="String(settings.fps)"
            aria-labelledby="exp-fps"
            @update:model-value="(v) => v && (settings.fps = Number(v))"
          >
            <ToggleGroupItem
              v-for="f in frameRates"
              :key="f"
              :value="String(f)"
              :aria-label="`${f} frames per second`"
            >
              <span class="font-timecode">{{ f }} fps</span>
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div v-if="!isGif" class="flex flex-col gap-2">
          <span id="exp-quality" class="text-sm font-medium">Quality</span>
          <ToggleGroup
            type="single"
            :model-value="settings.quality"
            aria-labelledby="exp-quality"
            @update:model-value="(v) => v && (settings.quality = v as ExportSettings['quality'])"
          >
            <ToggleGroupItem value="standard">Standard</ToggleGroupItem>
            <ToggleGroupItem value="high">High</ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div
          v-if="settings.format === 'mp4' && av1Supported"
          class="flex items-center justify-between gap-3"
        >
          <label for="exp-av1" class="flex flex-col text-sm">
            <span class="font-medium">AV1 instead of H.264</span>
            <span class="text-xs text-muted-foreground"
              >Smaller file; older players may not open it.</span
            >
          </label>
          <Switch id="exp-av1" v-model="settings.preferAv1" />
        </div>

        <p class="font-timecode text-sm text-muted-foreground" data-testid="export-summary">
          {{ size.width }} × {{ size.height }} / {{ formatTimecode(duration, 0) }} / about
          {{ formatBytes(estimate) }}
        </p>
      </form>

      <div v-else-if="state === 'running'" class="flex flex-col gap-3" aria-live="polite">
        <Progress :model-value="percent" aria-label="Export progress" />
        <p class="font-timecode flex justify-between text-sm text-muted-foreground">
          <span>Frame {{ progress.frame }} of {{ progress.frames || "…" }}</span>
          <span v-if="remaining !== null">{{ formatTimecode(remaining, 0) }} left</span>
        </p>
      </div>

      <div v-else-if="state === 'done' && result" class="flex flex-col gap-2" role="status">
        <p class="flex items-center gap-2 font-semibold">
          <Play class="size-4 text-link" aria-hidden="true" />{{ result.name }}
        </p>
        <p class="font-timecode text-sm text-muted-foreground" data-testid="export-result">
          {{ result.width }} × {{ result.height }} / {{ result.frames }} frames /
          {{ formatBytes(result.file.size) }} / {{ result.videoCodec
          }}{{ result.audioCodec ? ` + ${result.audioCodec}` : "" }}
        </p>
        <p class="text-sm">Saved to your downloads.</p>
      </div>

      <p v-else-if="state === 'error'" role="alert" class="text-sm text-destructive">
        {{ error }}
      </p>

      <DialogFooter>
        <Button v-if="state === 'idle'" type="submit" form="export-form">Export</Button>
        <Button v-else-if="state === 'running'" variant="outline" @click="cancel">Cancel</Button>
        <template v-else>
          <Button variant="outline" @click="reset">Change settings</Button>
          <Button v-if="state === 'done' && result" @click="download(result.file, result.name)">
            <Download aria-hidden="true" />Download again
          </Button>
        </template>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
