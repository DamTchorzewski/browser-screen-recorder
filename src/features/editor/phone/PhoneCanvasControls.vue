<script setup lang="ts">
import { Plus } from "@lucide/vue";
import { computed, ref } from "vue";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { Asset } from "@/db/schema";
import {
  GRADIENTS,
  type Aspect,
  type Background,
  type ProjectStyle,
} from "@/engine/compositor/style";
import AssetThumb from "../AssetThumb.vue";

/**
 * The phone's "Creative Canvas Controls": frame shape, window and backdrop, sized for a thumb. As in the
 * concept the first slider is ember, the others violet.
 */
const style = defineModel<ProjectStyle>({ required: true });
defineProps<{ assets: Asset[]; hasCamera: boolean }>();
const emit = defineEmits<{ upload: [file: File] }>();
const fileInput = ref<HTMLInputElement | null>(null);

const ASPECT_CHOICES: { value: Aspect; label: string }[] = [
  { value: "16:9", label: "16:9" },
  { value: "9:16", label: "9:16" },
  { value: "1:1", label: "1:1" },
  { value: "4:5", label: "4:5" },
  { value: "source", label: "Source" },
];

const sliders = computed(
  () =>
    [
      {
        key: "padding",
        label: `Canvas Padding (${style.value.padding}px)`,
        thumb: "Canvas padding",
        max: 300,
        value: style.value.padding,
      },
      {
        key: "radius",
        label: "Smooth Corner Radius",
        thumb: "Corner radius",
        max: 120,
        value: style.value.radius,
      },
      {
        key: "shadow",
        label: "Drop Shadow Ambient",
        thumb: "Drop shadow",
        max: 160,
        value: style.value.shadow.size,
      },
    ] as const,
);

function setSlider(key: "padding" | "radius" | "shadow", v: number[] | undefined): void {
  const value = v?.[0];
  if (value === undefined) return;
  if (key === "shadow")
    style.value = { ...style.value, shadow: { ...style.value.shadow, size: value } };
  else style.value = { ...style.value, [key]: value };
}

const selected = computed(() => {
  const bg = style.value.background;
  if (bg.kind === "image") return `image:${bg.assetId}`;
  if (bg.kind !== "gradient") return null;
  return (
    GRADIENTS.find((g) => g.from === bg.from && g.to === bg.to && g.angle === bg.angle)?.name ??
    null
  );
});
function pick(background: Background): void {
  style.value = { ...style.value, background };
}
function onFile(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) emit("upload", file);
  input.value = "";
}
function patchCamera(value: Partial<ProjectStyle["camera"]>): void {
  style.value = { ...style.value, camera: { ...style.value.camera, ...value } };
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-col gap-2.5">
      <span id="pc-aspect" class="text-sm text-muted-foreground">Aspect Ratio</span>
      <div
        class="grid grid-cols-5 gap-1 rounded-lg bg-secondary p-1"
        role="radiogroup"
        aria-labelledby="pc-aspect"
      >
        <button
          v-for="a in ASPECT_CHOICES"
          :key="a.value"
          type="button"
          role="radio"
          :aria-checked="style.aspect === a.value"
          class="font-timecode min-h-10 rounded-md text-sm text-muted-foreground aria-checked:bg-primary aria-checked:font-semibold aria-checked:text-primary-foreground"
          @click="style = { ...style, aspect: a.value }"
        >
          {{ a.label }}
        </button>
      </div>
    </div>

    <div v-for="(row, i) in sliders" :key="row.key" class="flex flex-col gap-3">
      <span class="text-sm text-muted-foreground" aria-hidden="true">{{ row.label }}</span>
      <Slider
        :class="i ? 'accent-slider' : ''"
        :model-value="[row.value]"
        :min="0"
        :max="row.max"
        :step="1"
        :thumb-label="row.thumb"
        :value-text="`${row.value} pixels at 1080p`"
        @update:model-value="(v) => setSlider(row.key, v)"
      />
    </div>

    <div class="flex flex-col gap-2.5">
      <span id="pc-backdrop" class="text-sm text-muted-foreground">Backdrop Flow</span>
      <div
        class="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1"
        role="radiogroup"
        aria-labelledby="pc-backdrop"
      >
        <button
          v-for="g in GRADIENTS"
          :key="g.name"
          type="button"
          role="radio"
          :aria-checked="selected === g.name"
          :aria-label="g.name"
          class="size-14 shrink-0 rounded-xl ring-offset-2 ring-offset-card aria-checked:ring-2 aria-checked:ring-primary"
          :style="{ background: `linear-gradient(${g.angle}deg, ${g.from}, ${g.to})` }"
          @click="pick({ kind: 'gradient', from: g.from, to: g.to, angle: g.angle })"
        />
        <button
          v-for="a in assets"
          :key="a.id"
          type="button"
          role="radio"
          :aria-checked="selected === `image:${a.id}`"
          :aria-label="`Image ${a.name}`"
          class="size-14 shrink-0 overflow-hidden rounded-xl ring-offset-2 ring-offset-card aria-checked:ring-2 aria-checked:ring-primary"
          @click="pick({ kind: 'image', assetId: a.id })"
        >
          <AssetThumb :asset="a" />
        </button>
        <button
          type="button"
          class="grid size-14 shrink-0 place-items-center rounded-xl border border-input bg-secondary text-foreground"
          aria-label="Add an image backdrop"
          @click="fileInput?.click()"
        >
          <Plus class="size-5" aria-hidden="true" />
        </button>
      </div>
      <input
        ref="fileInput"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        class="sr-only"
        tabindex="-1"
        aria-hidden="true"
        @change="onFile"
      />
    </div>

    <div v-if="hasCamera" class="flex flex-col gap-3">
      <div class="flex min-h-10 items-center justify-between">
        <span id="pc-cam" class="text-sm">Camera bubble</span>
        <Switch
          :model-value="style.camera.visible"
          aria-labelledby="pc-cam"
          @update:model-value="(v) => patchCamera({ visible: v })"
        />
      </div>
      <div v-if="style.camera.visible" class="flex min-h-10 items-center justify-between">
        <span id="pc-ring" class="text-sm">Ring around the bubble</span>
        <Switch
          :model-value="style.camera.ring !== false"
          aria-labelledby="pc-ring"
          @update:model-value="(v) => patchCamera({ ring: v })"
        />
      </div>
    </div>
  </div>
</template>
