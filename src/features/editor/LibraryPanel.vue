<script setup lang="ts">
import { Clapperboard, ImagePlus, Layers } from "@lucide/vue";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Asset, Project } from "@/db/schema";
import { GRADIENTS, type Background, type ProjectStyle } from "@/engine/compositor/style";
import ThumbImage from "@/features/projects/ThumbImage.vue";
import { formatTimecode } from "@/lib/format";
import AssetThumb from "./AssetThumb.vue";

/**
 * The left column of the studio: the other recordings (to switch project) and the backdrops to choose from.
 * Choosing happens here; fine-tuning (angle, colours, blur) in the inspector.
 */
const style = defineModel<ProjectStyle>({ required: true });
const props = defineProps<{ current: Project; recordings: Project[]; assets: Asset[] }>();
const emit = defineEmits<{ upload: [file: File] }>();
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
  <div class="flex flex-col gap-5">
    <section class="flex flex-col gap-3" aria-labelledby="lib-recordings">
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

    <section class="flex flex-col gap-3" aria-labelledby="lib-backdrops">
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
  </div>
</template>
