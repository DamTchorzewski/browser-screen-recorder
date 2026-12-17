<script setup lang="ts">
import { EllipsisVertical } from "@lucide/vue";
import type { Component } from "vue";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * One card of the studio library, laid out as in the concept: icon, title and a ⋮ menu, then a large preview
 * tile on the left and a small grid on the right. Extra actions live in the menu.
 */
defineProps<{ id: string; title: string; icon: Component }>();
</script>

<template>
  <section class="tile flex flex-col gap-2.5" :aria-labelledby="id">
    <div class="flex items-center gap-2">
      <component :is="icon" class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <h2 :id="id" class="min-w-0 flex-1 truncate text-sm font-semibold">{{ title }}</h2>
      <slot name="extra" />
      <DropdownMenu>
        <DropdownMenuTrigger
          class="-mr-1 grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-hover hover:text-foreground"
          :aria-label="`${title} options`"
        >
          <EllipsisVertical class="size-4" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-56">
          <slot name="menu" />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
    <div class="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-start gap-2.5">
      <div class="relative aspect-[4/3] overflow-hidden rounded-lg">
        <slot name="preview" />
      </div>
      <slot />
    </div>
    <slot name="after" />
  </section>
</template>

<style scoped>
.tile {
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background-color: color-mix(in oklab, var(--background) 45%, transparent);
  padding: 0.75rem;
}
</style>
