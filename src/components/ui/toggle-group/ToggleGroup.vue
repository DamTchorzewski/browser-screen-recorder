<script setup lang="ts">
import type { ToggleGroupRootEmits, ToggleGroupRootProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { reactiveOmit } from "@vueuse/core";
import { ToggleGroupRoot, useForwardPropsEmits } from "reka-ui";
import { cn } from "@/lib/utils";

const props = defineProps<ToggleGroupRootProps & { class?: HTMLAttributes["class"] }>();
const emits = defineEmits<ToggleGroupRootEmits>();
const delegatedProps = reactiveOmit(props, "class");
const forwarded = useForwardPropsEmits(delegatedProps, emits);
</script>

<template>
  <ToggleGroupRoot
    data-slot="toggle-group"
    v-bind="forwarded"
    :class="cn('flex w-full items-stretch gap-1 rounded-md bg-muted p-1', props.class)"
  >
    <slot />
  </ToggleGroupRoot>
</template>
