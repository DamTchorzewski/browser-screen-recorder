<script setup lang="ts">
import { X } from "@lucide/vue";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui";

/**
 * A phone bottom sheet, as in the concept: a grab bar, a title with a close button, and the controls, over the
 * lower part of the studio. It is not modal: the stage above it stays visible and playable while you adjust.
 * Escape, the close button or the same tab again closes it.
 */
const open = defineModel<boolean>("open", { required: true });
defineProps<{ title: string; description?: string }>();
</script>

<template>
  <DialogRoot v-model:open="open" :modal="false">
    <DialogPortal>
      <DialogContent
        class="sheet fixed inset-x-0 z-40 flex max-h-[58dvh] flex-col rounded-t-2xl border border-b-0 border-border bg-card shadow-[0_-16px_40px_-12px_rgb(0_0_0/0.55)] outline-none"
        :style="{ bottom: 'calc(4.25rem + env(safe-area-inset-bottom))' }"
        @interact-outside="(e) => e.preventDefault()"
        @open-auto-focus="(e) => e.preventDefault()"
      >
        <span class="mx-auto mt-2 h-1 w-10 rounded-full bg-input" aria-hidden="true" />
        <div class="flex items-center gap-3 border-b border-border px-4 pt-2 pb-3">
          <DialogTitle class="text-base font-semibold">{{ title }}</DialogTitle>
          <DialogDescription v-if="description" class="sr-only">{{
            description
          }}</DialogDescription>
          <DialogClose
            class="-mr-1 ml-auto grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-hover hover:text-foreground"
            aria-label="Close"
          >
            <X class="size-5" aria-hidden="true" />
          </DialogClose>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
          <slot />
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.sheet[data-state="open"] {
  animation: sheet-in 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
@keyframes sheet-in {
  from {
    transform: translateY(24px);
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .sheet[data-state="open"] {
    animation: none;
  }
}
</style>
