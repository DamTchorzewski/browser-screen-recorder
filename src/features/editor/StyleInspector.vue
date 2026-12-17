<script setup lang="ts">
import { ImagePlus } from "@lucide/vue";
import { computed, ref } from "vue";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Asset } from "@/db/schema";
import {
  ASPECTS,
  CAMERA_POSITIONS,
  CAMERA_SHAPES,
  GRADIENTS,
  type Aspect,
  type Background,
  type CameraPosition,
  type CameraShape,
  type ProjectStyle,
} from "@/engine/compositor/style";
import AssetThumb from "./AssetThumb.vue";

/** The look of a project, edited in place. Every change is applied to the preview at once and saved. */
const style = defineModel<ProjectStyle>({ required: true });
const emit = defineEmits<{ upload: [file: File] }>();

const fileInput = ref<HTMLInputElement | null>(null);

const BACKGROUND_KINDS = [
  { value: "gradient", label: "Gradient" },
  { value: "solid", label: "Colour" },
  { value: "image", label: "Image" },
  { value: "blur", label: "Blur" },
] as const;

const ASPECT_LABELS: Record<Aspect, string> = {
  source: "Source",
  "16:9": "16:9",
  "9:16": "9:16",
  "1:1": "1:1",
  "4:5": "4:5",
};
const ASPECT_HINTS: Record<Aspect, string> = {
  source: "the recording's own shape",
  "16:9": "YouTube, slides",
  "9:16": "Shorts, Reels, TikTok",
  "1:1": "feeds",
  "4:5": "LinkedIn, Instagram",
};
/** Width and height of the small ratio glyph, in px. */
const GLYPH: Record<Aspect, [number, number]> = {
  source: [16, 11],
  "16:9": [18, 10],
  "9:16": [10, 18],
  "1:1": [14, 14],
  "4:5": [12, 15],
};
const POSITION_LABELS: Record<CameraPosition, string> = {
  "top-left": "Top left",
  "top-right": "Top right",
  "bottom-left": "Bottom left",
  "bottom-right": "Bottom right",
};
const SHAPE_LABELS: Record<CameraShape, string> = {
  circle: "Circle",
  rounded: "Rounded",
  square: "Square",
};

const kind = computed({
  get: () => style.value.background.kind,
  set: (value: Background["kind"]) => {
    const current = style.value.background;
    if (value === current.kind) return;
    const first = GRADIENTS[0];
    switch (value) {
      case "gradient":
        setBackground({ kind: "gradient", from: first.from, to: first.to, angle: first.angle });
        break;
      case "solid":
        setBackground({
          kind: "solid",
          color: current.kind === "gradient" ? current.to : "#152238",
        });
        break;
      case "blur":
        setBackground({ kind: "blur", amount: 0.6 });
        break;
      case "image":
        // Shows the last image used, or asks for one.
        if (assetsFirst.value) setBackground({ kind: "image", assetId: assetsFirst.value });
        else fileInput.value?.click();
        break;
    }
  },
});
const props = defineProps<{ hasCamera: boolean; hasCursor: boolean; assets: Asset[] }>();
const assetsFirst = computed(() => props.assets[0]?.id ?? null);

function setBackground(background: Background): void {
  style.value = { ...style.value, background };
}

const gradientCss = computed(() => {
  const bg = style.value.background;
  return bg.kind === "gradient" ? `linear-gradient(90deg, ${bg.from}, ${bg.to})` : "none";
});

function patchGradient(value: Partial<{ from: string; to: string; angle: number }>): void {
  const bg = style.value.background;
  if (bg.kind === "gradient") setBackground({ ...bg, ...value });
}

function patch<K extends keyof ProjectStyle>(key: K, value: ProjectStyle[K]): void {
  style.value = { ...style.value, [key]: value };
}
function patchCamera(value: Partial<ProjectStyle["camera"]>): void {
  patch("camera", { ...style.value.camera, ...value });
}
function patchCursor(value: Partial<ProjectStyle["cursor"]>): void {
  patch("cursor", { ...style.value.cursor, ...value });
}
function patchShadow(value: Partial<ProjectStyle["shadow"]>): void {
  patch("shadow", { ...style.value.shadow, ...value });
}

/** Sliders hand over an array; the inspector edits single values. */
function first(values: number[] | undefined, fallback: number): number {
  return values?.[0] ?? fallback;
}

function onFile(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) emit("upload", file);
  input.value = "";
}
</script>

<template>
  <div class="flex flex-col divide-y divide-border">
    <p class="pb-3 text-base font-semibold">Look of the video</p>
    <!-- Frame shape -->
    <section class="flex flex-col gap-3 py-5" aria-labelledby="insp-frame">
      <h2 id="insp-frame" class="text-sm font-semibold">Frame</h2>
      <ToggleGroup
        type="single"
        :model-value="style.aspect"
        aria-label="Aspect ratio"
        class="grid grid-cols-5"
        @update:model-value="(v) => v && patch('aspect', v as Aspect)"
      >
        <ToggleGroupItem
          v-for="a in ASPECTS"
          :key="a"
          :value="a"
          :aria-label="`${ASPECT_LABELS[a]}, ${ASPECT_HINTS[a]}`"
          class="flex-col gap-1 py-1.5 text-xs"
        >
          <span class="grid h-5 place-items-center" aria-hidden="true">
            <span
              class="block rounded-[3px] border-[1.5px] border-current"
              :style="{ width: `${GLYPH[a][0]}px`, height: `${GLYPH[a][1]}px` }"
            />
          </span>
          <span class="font-timecode">{{ ASPECT_LABELS[a] }}</span>
        </ToggleGroupItem>
      </ToggleGroup>
      <p class="text-xs text-muted-foreground">{{ ASPECT_HINTS[style.aspect] }}</p>
    </section>

    <!-- Background -->
    <section class="flex flex-col gap-3 py-5" aria-labelledby="insp-bg">
      <h2 id="insp-bg" class="text-sm font-semibold">Background</h2>
      <ToggleGroup
        type="single"
        :model-value="kind"
        aria-label="Background type"
        @update:model-value="(v) => v && (kind = v as Background['kind'])"
      >
        <ToggleGroupItem v-for="k in BACKGROUND_KINDS" :key="k.value" :value="k.value">
          {{ k.label }}
        </ToggleGroupItem>
      </ToggleGroup>

      <div v-if="style.background.kind === 'gradient'" class="flex flex-col gap-3">
        <div class="flex items-center gap-3">
          <input
            id="insp-from"
            type="color"
            class="h-9 w-12 cursor-pointer rounded-md border border-input bg-transparent p-1"
            :value="style.background.from"
            aria-label="Gradient start colour"
            @input="(e) => patchGradient({ from: (e.target as HTMLInputElement).value })"
          />
          <span
            class="h-2 flex-1 rounded-full"
            :style="{ background: gradientCss }"
            aria-hidden="true"
          />
          <input
            id="insp-to"
            type="color"
            class="h-9 w-12 cursor-pointer rounded-md border border-input bg-transparent p-1"
            :value="style.background.to"
            aria-label="Gradient end colour"
            @input="(e) => patchGradient({ to: (e.target as HTMLInputElement).value })"
          />
        </div>
        <div class="flex flex-col gap-2">
          <div class="flex items-baseline justify-between">
            <span class="text-sm" aria-hidden="true">Angle</span>
            <span class="font-timecode text-sm text-muted-foreground"
              >{{ style.background.angle }}°</span
            >
          </div>
          <Slider
            :model-value="[style.background.angle]"
            :min="0"
            :max="360"
            :step="5"
            thumb-label="Gradient angle"
            :value-text="`${style.background.angle} degrees`"
            @update:model-value="(v) => patchGradient({ angle: first(v, 135) })"
          />
        </div>
        <p class="text-xs text-muted-foreground">More backdrops are in the library on the left.</p>
      </div>

      <div v-else-if="style.background.kind === 'solid'" class="flex items-center gap-3">
        <input
          id="insp-color"
          type="color"
          class="h-9 w-14 cursor-pointer rounded-md border border-input bg-transparent p-1"
          :value="style.background.color"
          @input="
            (e) => setBackground({ kind: 'solid', color: (e.target as HTMLInputElement).value })
          "
        />
        <Label for="insp-color" class="font-timecode font-normal text-muted-foreground">
          {{ style.background.color }}
        </Label>
      </div>

      <div v-else-if="style.background.kind === 'image'" class="flex flex-col gap-2">
        <div class="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Background image">
          <button
            v-for="a in assets"
            :key="a.id"
            type="button"
            role="radio"
            :aria-checked="style.background.assetId === a.id"
            :aria-label="a.name"
            :title="a.name"
            class="aspect-[4/3] overflow-hidden rounded-md ring-offset-2 ring-offset-card aria-checked:ring-2 aria-checked:ring-foreground"
            @click="setBackground({ kind: 'image', assetId: a.id })"
          >
            <AssetThumb :asset="a" />
          </button>
          <button
            type="button"
            class="grid aspect-[4/3] place-items-center rounded-md border border-dashed border-input text-muted-foreground hover:text-foreground"
            aria-label="Add an image"
            title="Add an image"
            @click="fileInput?.click()"
          >
            <ImagePlus class="size-5" aria-hidden="true" />
          </button>
        </div>
        <p class="text-xs text-muted-foreground">JPEG, PNG, WebP or AVIF; kept in this browser.</p>
      </div>

      <div v-else class="flex flex-col gap-2">
        <div class="flex items-baseline justify-between">
          <span class="text-sm" aria-hidden="true">Blur</span>
          <span class="font-timecode text-sm text-muted-foreground">
            {{ Math.round(style.background.amount * 100) }}%
          </span>
        </div>
        <Slider
          :model-value="[style.background.amount]"
          :min="0"
          :max="1"
          :step="0.01"
          thumb-label="Blur"
          :value-text="`${Math.round(style.background.amount * 100)} percent`"
          @update:model-value="(v) => setBackground({ kind: 'blur', amount: first(v, 0.6) })"
        />
      </div>
      <input
        ref="fileInput"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        class="sr-only"
        tabindex="-1"
        aria-hidden="true"
        data-testid="background-file"
        @change="onFile"
      />
    </section>

    <!-- Window -->
    <section class="flex flex-col gap-4 py-5" aria-labelledby="insp-window">
      <h2 id="insp-window" class="text-sm font-semibold">Window</h2>
      <div
        v-for="row in [
          { key: 'padding', label: 'Padding', max: 300, value: style.padding },
          { key: 'radius', label: 'Corners', max: 120, value: style.radius },
          { key: 'shadow', label: 'Shadow', max: 160, value: style.shadow.size },
        ] as const"
        :key="row.key"
        class="flex flex-col gap-2"
      >
        <div class="flex items-baseline justify-between">
          <span class="text-sm" aria-hidden="true">{{ row.label }}</span>
          <span class="font-timecode text-sm text-muted-foreground">{{ row.value }} px</span>
        </div>
        <Slider
          :model-value="[row.value]"
          :min="0"
          :max="row.max"
          :step="1"
          :thumb-label="row.label"
          :value-text="`${row.value} pixels at 1080p`"
          @update:model-value="
            (v) =>
              row.key === 'shadow'
                ? patchShadow({ size: first(v, row.value) })
                : patch(row.key, first(v, row.value))
          "
        />
      </div>
      <div v-if="style.shadow.size > 0" class="flex flex-col gap-2">
        <div class="flex items-baseline justify-between">
          <span class="text-sm" aria-hidden="true">Shadow strength</span>
          <span class="font-timecode text-sm text-muted-foreground">
            {{ Math.round(style.shadow.opacity * 100) }}%
          </span>
        </div>
        <Slider
          :model-value="[style.shadow.opacity]"
          :min="0"
          :max="1"
          :step="0.01"
          thumb-label="Shadow strength"
          :value-text="`${Math.round(style.shadow.opacity * 100)} percent`"
          @update:model-value="(v) => patchShadow({ opacity: first(v, style.shadow.opacity) })"
        />
      </div>
      <p class="text-xs text-muted-foreground">
        Sizes are pixels at 1080p and scale with the export.
      </p>
    </section>

    <!-- Cursor -->
    <section class="flex flex-col gap-4 py-5" aria-labelledby="insp-cursor">
      <h2 id="insp-cursor" class="text-sm font-semibold">Cursor</h2>
      <p v-if="!hasCursor" class="text-xs text-muted-foreground">
        Run Auto-zoom on the timeline to find the cursor; then it can glide and show its clicks.
      </p>
      <template v-else>
        <div class="flex items-center justify-between gap-3">
          <span id="cursor-smooth" class="text-sm">Smooth cursor</span>
          <Switch
            :model-value="style.cursor.smooth"
            aria-labelledby="cursor-smooth"
            @update:model-value="(v) => patchCursor({ smooth: v })"
          />
        </div>
        <div class="flex items-center justify-between gap-3">
          <span id="cursor-clicks" class="text-sm">Highlight clicks</span>
          <Switch
            :model-value="style.cursor.clicks"
            aria-labelledby="cursor-clicks"
            @update:model-value="(v) => patchCursor({ clicks: v })"
          />
        </div>
        <div v-if="style.cursor.smooth" class="flex items-center justify-between gap-3">
          <span id="cursor-idle" class="text-sm">Hide when still</span>
          <Switch
            :model-value="style.cursor.hideIdle"
            aria-labelledby="cursor-idle"
            @update:model-value="(v) => patchCursor({ hideIdle: v })"
          />
        </div>
        <div v-if="style.cursor.smooth" class="flex flex-col gap-2">
          <div class="flex items-baseline justify-between">
            <span class="text-sm" aria-hidden="true">Cursor size</span>
            <span class="font-timecode text-sm text-muted-foreground">
              {{ Math.round(style.cursor.size * 100) }}%
            </span>
          </div>
          <Slider
            :model-value="[style.cursor.size]"
            :min="0.5"
            :max="3"
            :step="0.05"
            thumb-label="Cursor size"
            :value-text="`${Math.round(style.cursor.size * 100)} percent of the recorded cursor`"
            @update:model-value="(v) => patchCursor({ size: first(v, style.cursor.size) })"
          />
        </div>
      </template>
    </section>

    <!-- Camera -->
    <section v-if="hasCamera" class="flex flex-col gap-4 pt-5" aria-labelledby="insp-camera">
      <div class="flex items-center justify-between gap-3">
        <h2 id="insp-camera" class="text-sm font-semibold">Camera</h2>
        <Switch
          :model-value="style.camera.visible"
          aria-label="Show the camera"
          @update:model-value="(v) => patchCamera({ visible: v })"
        />
      </div>
      <template v-if="style.camera.visible">
        <div class="flex items-start gap-4">
          <!-- A small frame: click the corner where the bubble goes. -->
          <ToggleGroup
            type="single"
            :model-value="style.camera.position"
            aria-label="Camera position"
            class="grid aspect-video w-28 shrink-0 grid-cols-2 gap-1 rounded-md border border-input bg-transparent p-1.5"
            @update:model-value="(v) => v && patchCamera({ position: v as CameraPosition })"
          >
            <ToggleGroupItem
              v-for="p in CAMERA_POSITIONS"
              :key="p"
              :value="p"
              :aria-label="POSITION_LABELS[p]"
              class="group min-h-0 rounded-[2px] p-0 data-[state=on]:bg-transparent data-[state=on]:shadow-none"
              :class="{
                'items-start': p.startsWith('top'),
                'items-end': p.startsWith('bottom'),
                'justify-start': p.endsWith('left'),
                'justify-end': p.endsWith('right'),
              }"
            >
              <span
                class="size-3.5 rounded-full border-[1.5px] border-current opacity-50 group-data-[state=on]:border-primary group-data-[state=on]:bg-primary group-data-[state=on]:opacity-100"
                aria-hidden="true"
              />
            </ToggleGroupItem>
          </ToggleGroup>
          <ToggleGroup
            type="single"
            orientation="vertical"
            :model-value="style.camera.shape"
            aria-label="Camera shape"
            class="flex-col"
            @update:model-value="(v) => v && patchCamera({ shape: v as CameraShape })"
          >
            <ToggleGroupItem v-for="s in CAMERA_SHAPES" :key="s" :value="s" class="w-full">
              {{ SHAPE_LABELS[s] }}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div class="flex items-center justify-between gap-3">
          <span id="camera-ring" class="text-sm">Ring around the bubble</span>
          <Switch
            :model-value="style.camera.ring !== false"
            aria-labelledby="camera-ring"
            @update:model-value="(v) => patchCamera({ ring: v })"
          />
        </div>
        <div class="flex flex-col gap-2">
          <div class="flex items-baseline justify-between">
            <span class="text-sm" aria-hidden="true">Camera size</span>
            <span class="font-timecode text-sm text-muted-foreground">
              {{ style.camera.size }} px
            </span>
          </div>
          <Slider
            :model-value="[style.camera.size]"
            :min="80"
            :max="540"
            :step="1"
            thumb-label="Camera size"
            :value-text="`${style.camera.size} pixels at 1080p`"
            @update:model-value="(v) => patchCamera({ size: first(v, style.camera.size) })"
          />
        </div>
      </template>
    </section>
  </div>
</template>
