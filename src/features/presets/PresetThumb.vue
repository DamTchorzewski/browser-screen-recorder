<script setup lang="ts">
import { computed } from "vue";
import type { Aspect } from "@/engine/compositor/style";
import type { PresetStyle } from "./schema";

/**
 * A small picture of what a preset does: the aspect, the backdrop, the padding, corners and shadow of the
 * window and the camera bubble, drawn with CSS (container units, so it scales with the card). Decorative:
 * the card around it names the preset.
 */
const props = defineProps<{ presetStyle: PresetStyle }>();

const RATIO: Record<Aspect, string> = {
  source: "16 / 10",
  "16:9": "16 / 9",
  "9:16": "9 / 16",
  "1:1": "1 / 1",
  "4:5": "4 / 5",
};

/** Points (1/1080 of the shorter side) in container units of the shorter side. */
const pt = (v: number) => `${(v / 1080) * 100}cqmin`;

const backdrop = computed(() => {
  const bg = props.presetStyle.background;
  if (bg.kind === "gradient") return `linear-gradient(${bg.angle}deg, ${bg.from}, ${bg.to})`;
  if (bg.kind === "solid") return bg.color;
  // The blurred recording: a soft wash of the demo window's colours.
  return "radial-gradient(circle at 30% 30%, #5b5470, #26232f 70%)";
});

const camera = computed(() => {
  const c = props.presetStyle.camera;
  const [v, h] = c.position.split("-");
  const inset = pt(Math.max(24, props.presetStyle.padding * 0.4));
  return {
    width: pt(c.size * 0.8),
    [v === "top" ? "top" : "bottom"]: inset,
    [h === "left" ? "left" : "right"]: inset,
    borderRadius: c.shape === "circle" ? "9999px" : c.shape === "rounded" ? "28%" : "6%",
  };
});
</script>

<template>
  <div
    class="[container-type:size] relative overflow-hidden rounded-md"
    :style="{ aspectRatio: RATIO[presetStyle.aspect], background: backdrop }"
    aria-hidden="true"
  >
    <div
      class="absolute flex flex-col gap-[4cqmin] overflow-hidden bg-[#1d1b25] p-[5cqmin]"
      :style="{
        inset: pt(presetStyle.padding),
        borderRadius: pt(presetStyle.radius),
        boxShadow: presetStyle.shadow.size
          ? `0 ${pt(presetStyle.shadow.size * 0.25)} ${pt(presetStyle.shadow.size)} rgb(0 0 0 / ${presetStyle.shadow.opacity})`
          : 'none',
      }"
    >
      <span class="h-[5cqmin] w-1/3 rounded-full bg-[#ff5e7a]/80" />
      <span class="h-[3.5cqmin] w-3/4 rounded-full bg-[#eeeaf4]/45" />
      <span class="h-[3.5cqmin] w-2/3 rounded-full bg-[#eeeaf4]/30" />
      <span class="h-[3.5cqmin] w-1/2 rounded-full bg-[#eeeaf4]/30" />
    </div>
    <span
      v-if="presetStyle.camera.visible"
      class="absolute aspect-square border border-white/70 bg-[linear-gradient(160deg,#ffb547,#9b6bff)]"
      :style="camera"
    />
  </div>
</template>
