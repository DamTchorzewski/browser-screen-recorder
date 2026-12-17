<script setup lang="ts">
import {
  Bookmark,
  Clapperboard,
  EyeOff,
  FolderOpen,
  ImagePlus,
  Image as ImageIcon,
  Plus,
  ScanText,
  SlidersHorizontal,
  Sparkles,
  X,
} from "@lucide/vue";
import { computed, ref } from "vue";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import InfoTip from "@/components/InfoTip.vue";
import type { Blur } from "@/engine/timeline/blur";
import LibraryCard from "./LibraryCard.vue";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PresetThumb from "@/features/presets/PresetThumb.vue";
import { styleToPreset } from "@/features/presets/schema";
import { usePresets } from "@/features/presets/usePresets";
import { useExportSettings } from "@/features/export/useExportSettings";
import { RouterLink } from "vue-router";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Asset, Project } from "@/db/schema";
import { GRADIENTS, type Background, type ProjectStyle } from "@/engine/compositor/style";
import ThumbImage from "@/features/projects/ThumbImage.vue";
import { formatTimecode } from "@/lib/format";
import AssetThumb from "./AssetThumb.vue";

/**
 * The left column of the studio: the other recordings (to switch project), the backdrops, Smart Blur and the
 * presets to choose from. Choosing happens here; fine-tuning (angle, colours, blur) in the inspector.
 */
const style = defineModel<ProjectStyle>({ required: true });
const props = defineProps<{
  current: Project;
  recordings: Project[];
  assets: Asset[];
  /** The browser can read text in a frame (Shape Detection API). */
  canHideText: boolean;
  blurBusy: boolean;
  /** The blur regions of the edit, to pick one from the grid. */
  blurs: Blur[];
  selectedBlur: string | null;
}>();
const emit = defineEmits<{
  upload: [file: File];
  addBlur: [];
  hideText: [];
  selectBlur: [id: string];
  close: [];
}>();

const gallery = usePresets();
const exportSettings = useExportSettings();
const allPresets = computed(() => [...gallery.own.value, ...gallery.builtIn.value]);
const saving = ref(false);
const presetName = ref("");
async function saveLook(): Promise<void> {
  const name = presetName.value.trim();
  if (!name) return;
  await gallery.save(styleToPreset(style.value, name, { export: { ...exportSettings.value } }));
  saving.value = false;
  presetName.value = "";
}
const fileInput = ref<HTMLInputElement | null>(null);

/** The value of the backdrop gallery: a gradient name or `image:<id>`. */
const selected = computed(() => {
  const bg = style.value.background;
  if (bg.kind === "image") return `image:${bg.assetId}`;
  if (bg.kind !== "gradient") return undefined;
  return GRADIENTS.find((g) => g.from === bg.from && g.to === bg.to && g.angle === bg.angle)?.name;
});

function pick(value: unknown): void {
  if (typeof value !== "string") return;
  let background: Background | null = null;
  if (value.startsWith("image:")) background = { kind: "image", assetId: value.slice(6) };
  const g = GRADIENTS.find((x) => x.name === value);
  if (g) background = { kind: "gradient", from: g.from, to: g.to, angle: g.angle };
  if (background) style.value = { ...style.value, background };
}

function onFile(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) emit("upload", file);
  input.value = "";
}

/** The grid next to the current recording: up to six others, newest first. */
const others = computed(() =>
  props.recordings.filter((p) => p.id !== props.current.id).slice(0, 6),
);
const backdropCss = computed(() => {
  const bg = style.value.background;
  if (bg.kind === "gradient") return `linear-gradient(${bg.angle}deg, ${bg.from}, ${bg.to})`;
  if (bg.kind === "solid") return bg.color;
  return undefined;
});
const backdropName = computed(() => {
  const bg = style.value.background;
  if (bg.kind === "image") return "Image";
  if (bg.kind === "solid") return "Colour";
  if (bg.kind === "blur") return "Blurred";
  return selected.value ?? "Custom";
});
const currentAsset = computed(() => {
  const bg = style.value.background;
  return bg.kind === "image" ? props.assets.find((a) => a.id === bg.assetId) : undefined;
});
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex items-center justify-between">
      <p class="text-base font-semibold">Media &amp; Overlays</p>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Close media and overlays"
        @click="emit('close')"
      >
        <X aria-hidden="true" />
      </Button>
    </div>

    <LibraryCard id="lib-recordings" title="Recordings" :icon="Clapperboard">
      <template #menu>
        <DropdownMenuItem as-child>
          <RouterLink to="/"><FolderOpen aria-hidden="true" />All projects</RouterLink>
        </DropdownMenuItem>
      </template>
      <template #preview>
        <div
          class="h-full rounded-lg bg-stage ring-2 ring-primary"
          :title="current.name"
          aria-hidden="true"
        >
          <ThumbImage :blob="current.thumbnail" />
        </div>
        <span class="sr-only">This recording: {{ current.name }}</span>
        <span class="badge">{{ formatTimecode(current.durationMs / 1000, 0) }}</span>
      </template>
      <ul class="grid grid-cols-2 gap-1.5" aria-label="Other recordings">
        <li v-for="p in others" :key="p.id">
          <RouterLink
            :to="{ name: 'project', params: { id: p.id } }"
            class="relative block aspect-video overflow-hidden rounded-md bg-stage ring-1 ring-border hover:ring-foreground/40"
            :title="p.name"
          >
            <ThumbImage :blob="p.thumbnail" />
            <span class="sr-only">{{ p.name }}</span>
          </RouterLink>
        </li>
        <li
          v-for="n in Math.max(0, 2 - others.length)"
          :key="`empty-${n}`"
          class="aspect-video rounded-md border border-dashed border-border"
          aria-hidden="true"
        />
      </ul>
    </LibraryCard>

    <LibraryCard id="lib-backdrops" title="Canvas Backdrops" :icon="ImageIcon">
      <template #menu>
        <DropdownMenuItem @select="fileInput?.click()">
          <ImagePlus aria-hidden="true" />Add an image
        </DropdownMenuItem>
      </template>
      <template #preview>
        <div class="h-full w-full" :style="{ background: backdropCss }" aria-hidden="true">
          <AssetThumb v-if="currentAsset" :asset="currentAsset" />
          <div v-else-if="style.background.kind === 'blur'" class="h-full w-full scale-125 blur-md">
            <ThumbImage :blob="current.thumbnail" />
          </div>
        </div>
        <span class="badge">{{ backdropName }}</span>
      </template>
      <ToggleGroup
        type="single"
        :model-value="selected"
        aria-labelledby="lib-backdrops"
        class="grid grid-cols-3 gap-1.5 bg-transparent p-0"
        @update:model-value="pick"
      >
        <ToggleGroupItem
          v-for="g in GRADIENTS"
          :key="g.name"
          :value="g.name"
          :aria-label="g.name"
          :title="g.name"
          class="swatch"
          :style="{ background: `linear-gradient(${g.angle}deg, ${g.from}, ${g.to})` }"
        />
        <ToggleGroupItem
          v-for="a in assets"
          :key="a.id"
          :value="`image:${a.id}`"
          :aria-label="`Image ${a.name}`"
          :title="a.name"
          class="swatch overflow-hidden"
        >
          <AssetThumb :asset="a" />
        </ToggleGroupItem>
      </ToggleGroup>
      <template #after>
        <input
          ref="fileInput"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          class="sr-only"
          tabindex="-1"
          aria-hidden="true"
          @change="onFile"
        />
      </template>
    </LibraryCard>

    <LibraryCard id="lib-blur" title="Smart Blur" :icon="EyeOff">
      <template #extra>
        <InfoTip label="About Smart Blur">
          Cover an address, a token or a face. Place the box on the stage, then let it follow the
          content.
          <template v-if="!canHideText">
            Hide private text needs the browser's text detector: in Chrome or Edge, turn on
            Experimental Web Platform features in chrome://flags.
          </template>
        </InfoTip>
      </template>
      <template #menu>
        <DropdownMenuItem @select="emit('addBlur')">
          <EyeOff aria-hidden="true" />Add blur at playhead
        </DropdownMenuItem>
        <DropdownMenuItem :disabled="!canHideText || blurBusy" @select="emit('hideText')">
          <ScanText aria-hidden="true" />Hide private text
        </DropdownMenuItem>
      </template>
      <template #preview>
        <div class="h-full w-full scale-110 blur-[6px] saturate-150" aria-hidden="true">
          <ThumbImage :blob="current.thumbnail" />
        </div>
        <span class="badge">{{ blurs.length === 1 ? "1 region" : `${blurs.length} regions` }}</span>
      </template>
      <ul class="grid grid-cols-3 gap-1.5" aria-label="Blur regions">
        <li>
          <button
            type="button"
            class="swatch grid w-full place-items-center border border-dashed border-input text-muted-foreground hover:bg-hover hover:text-foreground"
            aria-label="Add blur at playhead"
            title="Add blur at playhead"
            @click="emit('addBlur')"
          >
            <Plus class="size-4" aria-hidden="true" />
          </button>
        </li>
        <li>
          <button
            type="button"
            class="swatch grid w-full place-items-center border border-input text-muted-foreground hover:bg-hover hover:text-foreground disabled:opacity-40"
            aria-label="Hide private text"
            title="Hide private text"
            :disabled="!canHideText || blurBusy"
            @click="emit('hideText')"
          >
            <ScanText class="size-4" aria-hidden="true" />
          </button>
        </li>
        <li v-for="(b, i) in blurs" :key="b.id">
          <button
            type="button"
            class="swatch grid w-full place-items-center border text-2xs font-medium"
            :class="
              b.id === selectedBlur
                ? 'border-transparent bg-foreground text-background'
                : 'border-input bg-secondary text-muted-foreground hover:text-foreground'
            "
            :aria-label="`Select blur ${i + 1}`"
            :aria-pressed="b.id === selectedBlur"
            @click="emit('selectBlur', b.id)"
          >
            {{ i + 1 }}
          </button>
        </li>
      </ul>
    </LibraryCard>

    <LibraryCard id="lib-presets" title="Presets" :icon="SlidersHorizontal">
      <template #menu>
        <DropdownMenuItem as-child>
          <RouterLink to="/presets"
            ><Sparkles aria-hidden="true" />All presets, import and export</RouterLink
          >
        </DropdownMenuItem>
      </template>
      <template #preview>
        <button
          type="button"
          class="grid h-full w-full place-items-center rounded-lg border-2 border-dashed border-input text-muted-foreground hover:bg-hover hover:text-foreground"
          aria-label="Save this look"
          title="Save this look as a preset"
          @click="saving = true"
        >
          <Plus class="size-6" aria-hidden="true" />
        </button>
      </template>
      <ul class="grid max-h-40 grid-cols-3 gap-1.5 overflow-y-auto" aria-label="Presets to apply">
        <li v-for="p in allPresets" :key="p.key">
          <button
            type="button"
            class="swatch grid w-full place-items-center bg-stage p-0.5 ring-1 ring-border hover:ring-foreground/40"
            :aria-label="`Apply the ${p.preset.name} preset`"
            :title="p.preset.name"
            @click="style = gallery.apply(p.preset)"
          >
            <PresetThumb :preset-style="p.preset.style" class="h-full max-w-full" />
          </button>
        </li>
      </ul>
      <template #after>
        <p v-if="gallery.message.value" role="status" class="text-xs text-muted-foreground">
          {{ gallery.message.value }}
        </p>
      </template>
    </LibraryCard>

    <Dialog v-model:open="saving">
      <DialogContent class="sm:max-w-md">
        <form class="flex flex-col gap-4" @submit.prevent="saveLook">
          <DialogHeader>
            <DialogTitle>Save this look as a preset</DialogTitle>
            <DialogDescription>
              The aspect, backdrop, frame, camera bubble, cursor and your export settings. An image
              backdrop is saved as the blurred recording.
            </DialogDescription>
          </DialogHeader>
          <div class="flex flex-col gap-2">
            <Label for="preset-name">Preset name</Label>
            <Input id="preset-name" v-model="presetName" maxlength="60" required />
          </div>
          <DialogFooter>
            <Button type="submit" :disabled="!presetName.trim()"
              ><Bookmark aria-hidden="true" />Save preset</Button
            >
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </div>
</template>

<style scoped>
.badge {
  position: absolute;
  bottom: 0.375rem;
  right: 0.375rem;
  border-radius: var(--radius-sm);
  background: color-mix(in oklab, var(--stage) 85%, transparent);
  padding: 0 0.3rem;
  font-family: var(--font-mono);
  font-size: 0.6875rem;
  color: #fff;
}
.swatch {
  aspect-ratio: 1;
  min-height: 0;
  height: auto;
  border-radius: 0.375rem;
  padding: 0;
}
:deep(.swatch[data-state="on"]) {
  outline: 2px solid var(--foreground);
  outline-offset: 2px;
}
</style>
