<script setup lang="ts">
import { Bookmark, Clapperboard, EyeOff, ImagePlus, Layers, ScanText, Sparkle } from "@lucide/vue";
import { computed, ref } from "vue";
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
}>();
const emit = defineEmits<{ upload: [file: File]; addBlur: []; hideText: [] }>();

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

const others = computed(() => props.recordings.slice(0, 8));
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="text-base font-semibold">Media and overlays</p>
    <section class="tile flex flex-col gap-3" aria-labelledby="lib-recordings">
      <h2 id="lib-recordings" class="flex items-center gap-2 text-sm font-semibold">
        <Clapperboard class="size-4 text-muted-foreground" aria-hidden="true" />Recordings
      </h2>
      <ul class="grid grid-cols-2 gap-2">
        <li v-for="p in others" :key="p.id">
          <RouterLink
            :to="{ name: 'project', params: { id: p.id } }"
            class="group relative block aspect-video overflow-hidden rounded-md bg-stage ring-1 ring-border aria-[current=page]:ring-2 aria-[current=page]:ring-primary"
            :aria-current="p.id === current.id ? 'page' : undefined"
            :title="p.name"
          >
            <ThumbImage :blob="p.thumbnail" />
            <span class="sr-only">{{ p.name }}</span>
            <span
              class="font-timecode absolute right-1 bottom-1 rounded-sm bg-stage/85 px-1 text-2xs text-foreground"
              >{{ formatTimecode(p.durationMs / 1000, 0) }}</span
            >
          </RouterLink>
        </li>
      </ul>
    </section>

    <section class="tile flex flex-col gap-3" aria-labelledby="lib-backdrops">
      <h2 id="lib-backdrops" class="flex items-center gap-2 text-sm font-semibold">
        <Layers class="size-4 text-muted-foreground" aria-hidden="true" />Backdrops
      </h2>
      <ToggleGroup
        type="single"
        :model-value="selected"
        aria-labelledby="lib-backdrops"
        class="grid grid-cols-3 gap-2 bg-transparent p-0 lg:grid-cols-2 xl:grid-cols-3"
        @update:model-value="pick"
      >
        <ToggleGroupItem
          v-for="g in GRADIENTS"
          :key="g.name"
          :value="g.name"
          :aria-label="g.name"
          :title="g.name"
          class="aspect-[4/3] min-h-0 rounded-md p-0 ring-offset-2 ring-offset-card data-[state=on]:ring-2 data-[state=on]:ring-foreground"
          :style="{ background: `linear-gradient(${g.angle}deg, ${g.from}, ${g.to})` }"
        />
        <ToggleGroupItem
          v-for="a in assets"
          :key="a.id"
          :value="`image:${a.id}`"
          :aria-label="`Image ${a.name}`"
          :title="a.name"
          class="aspect-[4/3] min-h-0 overflow-hidden rounded-md p-0 ring-offset-2 ring-offset-card data-[state=on]:ring-2 data-[state=on]:ring-foreground"
        >
          <AssetThumb :asset="a" />
        </ToggleGroupItem>
      </ToggleGroup>
      <button
        type="button"
        class="flex min-h-9 items-center justify-center gap-2 rounded-md border border-dashed border-input text-sm text-muted-foreground hover:bg-hover hover:text-foreground"
        @click="fileInput?.click()"
      >
        <ImagePlus class="size-4" aria-hidden="true" />Add an image
      </button>
      <input
        ref="fileInput"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        class="sr-only"
        tabindex="-1"
        aria-hidden="true"
        @change="onFile"
      />
    </section>

    <section class="tile flex flex-col gap-3" aria-labelledby="lib-blur">
      <h2 id="lib-blur" class="flex items-center gap-2 text-sm font-semibold">
        <EyeOff class="size-4 text-muted-foreground" aria-hidden="true" />Smart Blur
      </h2>
      <p class="text-xs text-muted-foreground">
        Cover an address, a token or a face. Place the box on the stage, then let it follow the
        content.
      </p>
      <div class="flex flex-col gap-2">
        <Button variant="outline" size="sm" @click="emit('addBlur')">
          <EyeOff aria-hidden="true" />Add blur at playhead
        </Button>
        <Button
          variant="outline"
          size="sm"
          :disabled="!canHideText || blurBusy"
          aria-describedby="hide-text-hint"
          @click="emit('hideText')"
        >
          <ScanText aria-hidden="true" />Hide private text
        </Button>
        <p id="hide-text-hint" class="text-2xs text-muted-foreground">
          <template v-if="canHideText">
            Finds e-mail addresses, phone numbers and keys in the frame on screen.
          </template>
          <template v-else>
            Needs the browser's text detector: in Chrome or Edge, turn on Experimental Web Platform
            features in chrome://flags.
          </template>
        </p>
      </div>
    </section>

    <section class="tile flex flex-col gap-3" aria-labelledby="lib-presets">
      <h2 id="lib-presets" class="flex items-center gap-2 text-sm font-semibold">
        <Sparkle class="size-4 text-muted-foreground" aria-hidden="true" />Presets
      </h2>
      <ul class="grid grid-cols-2 gap-2 lg:grid-cols-4 xl:grid-cols-2">
        <li v-for="p in allPresets" :key="p.key">
          <button
            type="button"
            class="group flex w-full flex-col gap-1 rounded-md p-1 text-left text-xs hover:bg-hover"
            :aria-label="`Apply the ${p.preset.name} preset`"
            @click="style = gallery.apply(p.preset)"
          >
            <span class="grid aspect-[4/3] w-full place-items-center rounded-sm bg-stage p-1">
              <PresetThumb :preset-style="p.preset.style" class="h-full max-w-full" />
            </span>
            <span class="truncate px-0.5">{{ p.preset.name }}</span>
          </button>
        </li>
      </ul>
      <Dialog v-model:open="saving">
        <DialogTrigger as-child>
          <Button variant="outline" size="sm"><Bookmark aria-hidden="true" />Save this look</Button>
        </DialogTrigger>
        <DialogContent class="sm:max-w-md">
          <form class="flex flex-col gap-4" @submit.prevent="saveLook">
            <DialogHeader>
              <DialogTitle>Save this look as a preset</DialogTitle>
              <DialogDescription>
                The aspect, backdrop, frame, camera bubble, cursor and your export settings. An
                image backdrop is saved as the blurred recording.
              </DialogDescription>
            </DialogHeader>
            <div class="flex flex-col gap-2">
              <Label for="preset-name">Preset name</Label>
              <Input id="preset-name" v-model="presetName" maxlength="60" required />
            </div>
            <DialogFooter>
              <Button type="submit" :disabled="!presetName.trim()">Save preset</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <p v-if="gallery.message.value" role="status" class="text-xs text-muted-foreground">
        {{ gallery.message.value }}
      </p>
      <RouterLink to="/presets" class="text-xs text-link underline underline-offset-2">
        All presets, import and export
      </RouterLink>
    </section>
  </div>
</template>

<style scoped>
/* Each group of the library sits in its own tile, as in the concept */
.tile {
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background-color: color-mix(in oklab, var(--background) 45%, transparent);
  padding: 0.75rem;
}
</style>
