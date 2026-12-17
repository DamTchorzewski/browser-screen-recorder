<script setup lang="ts">
import { Info } from "@lucide/vue";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";

/**
 * A small "i" button that shows a help text on click or tap (a toggletip): the panels stay as quiet as the
 * concept, the explanations stay one tap away, on a phone too.
 */
defineProps<{ label: string }>();
</script>

<template>
  <PopoverRoot>
    <PopoverTrigger
      class="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-hover hover:text-foreground"
      :aria-label="label"
    >
      <Info class="size-3.5" aria-hidden="true" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        side="top"
        :side-offset="6"
        :collision-padding="12"
        class="z-50 max-w-64 rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"
      >
        <slot />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
