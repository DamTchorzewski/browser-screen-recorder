<script setup lang="ts">
import type { SliderRootEmits, SliderRootProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { reactiveOmit } from "@vueuse/core";
import { SliderRange, SliderRoot, SliderThumb, SliderTrack, useForwardPropsEmits } from "reka-ui";
import { cn } from "@/lib/utils";

const props = defineProps<
  SliderRootProps & {
    class?: HTMLAttributes["class"];
    /** Accessible name of the thumb (the slider has one thumb). */
    thumbLabel?: string;
    /** Spoken value, e.g. "96 px". */
    valueText?: string;
  }
>();
const emits = defineEmits<SliderRootEmits>();
const delegatedProps = reactiveOmit(props, "class", "thumbLabel", "valueText");
const forwarded = useForwardPropsEmits(delegatedProps, emits);
</script>

<template>
  <SliderRoot
    v-slot="{ modelValue: values }"
    data-slot="slider"
    :class="
      cn(
        'relative flex w-full touch-none items-center select-none data-[disabled]:opacity-50',
        props.class,
      )
    "
    v-bind="forwarded"
  >
    <SliderTrack
      data-slot="slider-track"
      class="relative h-1.5 w-full grow overflow-hidden rounded-full bg-input/35"
    >
      <SliderRange data-slot="slider-range" class="absolute h-full bg-primary" />
    </SliderTrack>
    <SliderThumb
      v-for="(_, key) in values"
      :key="key"
      data-slot="slider-thumb"
      :aria-label="thumbLabel"
      :aria-valuetext="valueText"
      class="block size-5 shrink-0 rounded-full border-2 border-primary bg-background shadow-sm transition-[box-shadow] hover:ring-4 hover:ring-primary/25 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none disabled:pointer-events-none"
    />
  </SliderRoot>
</template>
