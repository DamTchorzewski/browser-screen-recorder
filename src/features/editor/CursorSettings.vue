<script setup lang="ts">
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { ProjectStyle } from "@/engine/compositor/style";

/** How the recorded cursor is drawn: smoothing, click rings, hiding when still and its size. */
const style = defineModel<ProjectStyle>({ required: true });
defineProps<{ hasCursor: boolean }>();

function patchCursor(value: Partial<ProjectStyle["cursor"]>): void {
  style.value = { ...style.value, cursor: { ...style.value.cursor, ...value } };
}
</script>

<template>
  <div class="flex flex-col gap-3">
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
          class="accent-slider"
          :model-value="[style.cursor.size]"
          :min="0.5"
          :max="3"
          :step="0.05"
          thumb-label="Cursor size"
          :value-text="`${Math.round(style.cursor.size * 100)} percent of the recorded cursor`"
          @update:model-value="(v) => patchCursor({ size: v?.[0] ?? style.cursor.size })"
        />
      </div>
    </template>
  </div>
</template>
