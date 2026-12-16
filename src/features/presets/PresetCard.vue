<script setup lang="ts">
import { Download, Trash2 } from "@lucide/vue";
import { computed } from "vue";
import { Button } from "@/components/ui/button";
import PresetThumb from "./PresetThumb.vue";
import type { PresetEntry } from "./usePresets";

/** One preset in the gallery: its picture, name, what it sets, and its actions (in the default slot). */
const props = defineProps<{ entry: PresetEntry }>();
defineEmits<{ download: []; remove: [] }>();

const ASPECT_NAMES = {
  source: "Source shape",
  "16:9": "16:9",
  "9:16": "9:16",
  "1:1": "1:1",
  "4:5": "4:5",
};
const exportLabel = computed(() => {
  const e = props.entry.preset.export;
  if (!e) return null;
  return `${e.format.toUpperCase()} ${e.resolution}p${e.format === "gif" ? ` ${e.fps} fps` : e.fps}`;
});
const titleId = computed(() => `preset-${props.entry.key.replace(/[^\w-]/g, "-")}`);
</script>

<template>
  <li class="panel flex flex-col gap-3 p-2" :aria-labelledby="titleId">
    <div class="grid aspect-video place-items-center overflow-hidden rounded-xl bg-stage p-3">
      <PresetThumb :preset-style="entry.preset.style" class="h-full max-w-full" />
    </div>
    <div class="flex flex-col gap-1 px-1.5">
      <h3 :id="titleId" class="font-semibold">{{ entry.preset.name }}</h3>
      <p v-if="entry.preset.description" class="text-sm text-muted-foreground">
        {{ entry.preset.description }}
      </p>
      <p class="font-timecode flex flex-wrap gap-1.5 pt-1 text-xs">
        <span class="rounded-sm bg-secondary px-1.5 py-0.5">{{
          ASPECT_NAMES[entry.preset.style.aspect]
        }}</span>
        <span v-if="exportLabel" class="rounded-sm bg-secondary px-1.5 py-0.5">{{
          exportLabel
        }}</span>
      </p>
    </div>
    <div class="mt-auto flex items-center gap-1 px-1.5 pb-1.5">
      <slot />
      <Button
        variant="ghost"
        size="icon"
        class="ml-auto"
        :aria-label="`Download ${entry.preset.name} as JSON`"
        @click="$emit('download')"
      >
        <Download aria-hidden="true" />
      </Button>
      <Button
        v-if="entry.id"
        variant="ghost"
        size="icon"
        :aria-label="`Delete ${entry.preset.name}`"
        @click="$emit('remove')"
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </div>
  </li>
</template>
