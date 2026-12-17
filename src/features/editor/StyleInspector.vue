<script setup lang="ts">
import { ChevronRight, ImagePlus, Plus, X } from "@lucide/vue";
import { useLocalStorage } from "@vueuse/core";
import InfoTip from "@/components/InfoTip.vue";
import { Button } from "@/components/ui/button";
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
const emit = defineEmits<{ upload: [file: File]; close: [] }>();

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
const props = defineProps<{ hasCamera: boolean; assets: Asset[] }>();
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
function patchShadow(value: Partial<ProjectStyle["shadow"]>): void {
  patch("shadow", { ...style.value.shadow, ...value });
}

/** Sliders hand over an array; the inspector edits single values. */
function first(values: number[] | undefined, fallback: number): number {
  return values?.[0] ?? fallback;
}

/** The concept's order of the ratios: the common ones first, the recording's own shape last. */
const ASPECT_ORDER = [...ASPECTS.filter((a) => a !== "source"), "source"] as Aspect[];

/** The value of the Backdrop Flow row: a gradient name or `image:<id>`. */
const backdrop = computed(() => {
  const bg = style.value.background;
  if (bg.kind === "image") return `image:${bg.assetId}`;
  if (bg.kind !== "gradient") return undefined;
  return GRADIENTS.find((g) => g.from === bg.from && g.to === bg.to && g.angle === bg.angle)?.name;
});
function pickBackdrop(value: unknown): void {
  if (typeof value !== "string") return;
  if (value.startsWith("image:")) setBackground({ kind: "image", assetId: value.slice(6) });
  const g = GRADIENTS.find((x) => x.name === value);
  if (g) setBackground({ kind: "gradient", from: g.from, to: g.to, angle: g.angle });
}

/** The Advanced section stays open or closed between visits. */
const advancedOpen = useLocalStorage("framecraft.studio.advanced", false);

function onFile(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) emit("upload", file);
  input.value = "";
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="-mx-4 -mt-1 flex items-center justify-between border-b border-border px-4 pb-3">
      <p class="text-base font-semibold">Creative Canvas Controls</p>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Close canvas controls"
        @click="emit('close')"
      >
        <X aria-hidden="true" />
      </Button>
    </div>

    <section class="flex flex-col gap-2.5" aria-labelledby="insp-aspect">
      <h2 id="insp-aspect" class="text-sm text-muted-foreground">Aspect Ratio</h2>
      <ToggleGroup
        type="single"
        :model-value="style.aspect"
        aria-labelledby="insp-aspect"
        class="grid grid-cols-5"
        @update:model-value="(v) => v && patch('aspect', v as Aspect)"
      >
        <ToggleGroupItem
          v-for="a in ASPECT_ORDER"
          :key="a"
          :value="a"
          :aria-label="`${ASPECT_LABELS[a]}, ${ASPECT_HINTS[a]}`"
          :title="ASPECT_HINTS[a]"
          class="px-0 text-sm"
        >
          {{ ASPECT_LABELS[a] }}
        </ToggleGroupItem>
      </ToggleGroup>
    </section>

    <div
      v-for="row in [
        {
          key: 'padding',
          label: `Canvas Padding (${style.padding}px)`,
          thumb: 'Canvas padding',
          max: 300,
          value: style.padding,
        },
        {
          key: 'radius',
          label: 'Smooth Corner Radius',
          thumb: 'Corner radius',
          max: 120,
          value: style.radius,
        },
        {
          key: 'shadow',
          label: 'Drop Shadow Ambient',
          thumb: 'Drop shadow',
          max: 160,
          value: style.shadow.size,
        },
      ] as const"
      :key="row.key"
      class="flex flex-col gap-2.5"
    >
      <span class="text-sm text-muted-foreground" aria-hidden="true">{{ row.label }}</span>
      <Slider
        class="accent-slider"
        :model-value="[row.value]"
        :min="0"
        :max="row.max"
        :step="1"
        :thumb-label="row.thumb"
        :title="`${row.value} px at 1080p`"
        :value-text="`${row.value} pixels at 1080p`"
        @update:model-value="
          (v) =>
            row.key === 'shadow'
              ? patchShadow({ size: first(v, row.value) })
              : patch(row.key, first(v, row.value))
        "
      />
    </div>

    <section class="flex flex-col gap-2.5" aria-labelledby="insp-flow">
      <h2 id="insp-flow" class="text-sm text-muted-foreground">Backdrop Flow</h2>
      <div class="grid grid-cols-5 gap-2">
        <button
          type="button"
          class="flow-tile grid place-items-center border border-accent/70 text-foreground hover:bg-hover"
          aria-label="Add an image"
          title="Add an image backdrop"
          @click="fileInput?.click()"
        >
          <Plus class="size-5" aria-hidden="true" />
        </button>
        <ToggleGroup
          type="single"
          :model-value="backdrop"
          aria-labelledby="insp-flow"
          class="col-span-4 grid grid-cols-4 gap-2 bg-transparent p-0"
          @update:model-value="pickBackdrop"
        >
          <ToggleGroupItem
            v-for="g in GRADIENTS"
            :key="g.name"
            :value="g.name"
            :aria-label="`${g.name} backdrop`"
            :title="g.name"
            class="flow-tile"
            :style="{ background: `linear-gradient(${g.angle}deg, ${g.from}, ${g.to})` }"
          />
          <ToggleGroupItem
            v-for="a in assets"
            :key="a.id"
            :value="`image:${a.id}`"
            :aria-label="`Image ${a.name} backdrop`"
            :title="a.name"
            class="flow-tile overflow-hidden"
          >
            <AssetThumb :asset="a" />
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
    </section>

    <slot />

    <details
      class="advanced group rounded-lg border border-border"
      :open="advancedOpen"
      @toggle="advancedOpen = ($event.target as HTMLDetailsElement).open"
    >
      <summary
        class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3 text-sm font-medium"
      >
        Advanced
        <ChevronRight
          class="size-4 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </summary>
      <div class="flex flex-col divide-y divide-border border-t border-border px-3">
        <!-- Background -->
        <section class="flex flex-col gap-3 py-4" aria-labelledby="insp-bg">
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
                class="accent-slider"
                :model-value="[style.background.angle]"
                :min="0"
                :max="360"
                :step="5"
                thumb-label="Gradient angle"
                :value-text="`${style.background.angle} degrees`"
                @update:model-value="(v) => patchGradient({ angle: first(v, 135) })"
              />
            </div>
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
                aria-label="Add another image"
                title="Add an image"
                @click="fileInput?.click()"
              >
                <ImagePlus class="size-5" aria-hidden="true" />
              </button>
            </div>
            <p class="text-xs text-muted-foreground">
              JPEG, PNG, WebP or AVIF; kept in this browser.
            </p>
          </div>

          <div v-else class="flex flex-col gap-2">
            <div class="flex items-baseline justify-between">
              <span class="text-sm" aria-hidden="true">Blur</span>
              <span class="font-timecode text-sm text-muted-foreground">
                {{ Math.round(style.background.amount * 100) }}%
              </span>
            </div>
            <Slider
              class="accent-slider"
              :model-value="[style.background.amount]"
              :min="0"
              :max="1"
              :step="0.01"
              thumb-label="Blur"
              :value-text="`${Math.round(style.background.amount * 100)} percent`"
              @update:model-value="(v) => setBackground({ kind: 'blur', amount: first(v, 0.6) })"
            />
          </div>
        </section>

        <!-- Window -->
        <section class="flex flex-col gap-3 py-4" aria-labelledby="insp-window">
          <h2 id="insp-window" class="flex items-center gap-1 text-sm font-semibold">
            Window
            <InfoTip label="About the sizes">
              Padding, corners, shadow and camera sizes are pixels at 1080p; they scale with the
              export.
            </InfoTip>
          </h2>
          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="stat"><span>Padding</span>{{ style.padding }} px</div>
            <div class="stat"><span>Corners</span>{{ style.radius }} px</div>
            <div class="stat"><span>Shadow</span>{{ style.shadow.size }} px</div>
          </div>
          <div v-if="style.shadow.size > 0" class="flex flex-col gap-2">
            <div class="flex items-baseline justify-between">
              <span class="text-sm" aria-hidden="true">Shadow strength</span>
              <span class="font-timecode text-sm text-muted-foreground">
                {{ Math.round(style.shadow.opacity * 100) }}%
              </span>
            </div>
            <Slider
              class="accent-slider"
              :model-value="[style.shadow.opacity]"
              :min="0"
              :max="1"
              :step="0.01"
              thumb-label="Shadow strength"
              :value-text="`${Math.round(style.shadow.opacity * 100)} percent`"
              @update:model-value="(v) => patchShadow({ opacity: first(v, style.shadow.opacity) })"
            />
          </div>
        </section>

        <!-- Camera -->
        <section v-if="hasCamera" class="flex flex-col gap-4 py-4" aria-labelledby="insp-camera">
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
                <ToggleGroupItem v-for="sh in CAMERA_SHAPES" :key="sh" :value="sh" class="w-full">
                  {{ SHAPE_LABELS[sh] }}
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
                class="accent-slider"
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
    </details>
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
  </div>
</template>

<style scoped>
.flow-tile {
  aspect-ratio: 1;
  height: auto;
  min-height: 0;
  border-radius: 0.625rem;
  padding: 0;
}
:deep(.flow-tile[data-state="on"]) {
  outline: 2px solid var(--foreground);
  outline-offset: 2px;
}
.advanced > summary::-webkit-details-marker {
  display: none;
}
.stat {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  border-radius: var(--radius-md);
  background: var(--secondary);
  padding: 0.375rem;
  font-family: var(--font-mono);
  font-size: 0.75rem;
}
.stat span {
  font-family: var(--font-sans);
  color: var(--muted-foreground);
}
</style>
