<script setup lang="ts">
import { Clapperboard } from "@lucide/vue";
import { onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import StageFrame from "@/components/StageFrame.vue";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/format";

const storage = ref<{ usage: number; quota: number } | null>(null);

onMounted(async () => {
  // Missing in some embedded browsers even though the type says otherwise.
  if (!("storage" in navigator)) return;
  const estimate = await navigator.storage.estimate();
  if (estimate.quota) storage.value = { usage: estimate.usage ?? 0, quota: estimate.quota };
});
</script>

<template>
  <div class="mx-auto flex max-w-5xl flex-col gap-10">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="font-expanded text-3xl md:text-4xl">Projects</h1>
        <p v-if="storage" class="font-timecode text-sm text-muted-foreground">
          {{ formatBytes(storage.usage) }} used of {{ formatBytes(storage.quota) }} this browser
          allows
        </p>
      </div>
      <Button as-child size="lg">
        <RouterLink to="/record"><Clapperboard aria-hidden="true" />New recording</RouterLink>
      </Button>
    </div>

    <section aria-labelledby="empty-title" class="px-2 md:px-3">
      <StageFrame>
        <div class="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
          <h2 id="empty-title" class="font-expanded text-xl md:text-2xl">Nothing recorded yet</h2>
          <p class="max-w-[46ch] text-muted-foreground">
            Record a screen, a window or a tab. The video and every edit stay in this browser;
            nothing is uploaded.
          </p>
          <Button as-child variant="link">
            <RouterLink to="/privacy">How your recordings are stored</RouterLink>
          </Button>
        </div>
      </StageFrame>
    </section>
  </div>
</template>
