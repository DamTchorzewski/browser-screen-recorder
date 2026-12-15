<script setup lang="ts">
import { useRegisterSW } from "virtual:pwa-register/vue";
import { watch } from "vue";
import { Button } from "@/components/ui/button";

/**
 * Registers the service worker that makes FrameCraft work offline, and asks before a new version takes over:
 * a reload in the middle of a recording or an export would lose it, so the user decides when.
 */
const { needRefresh, offlineReady, updateServiceWorker } = useRegisterSW({ immediate: true });

// "Ready offline" is only news: it goes away by itself.
watch(offlineReady, (ready) => {
  if (ready && !needRefresh.value) window.setTimeout(() => (offlineReady.value = false), 5000);
});

function close() {
  needRefresh.value = false;
  offlineReady.value = false;
}
</script>

<template>
  <div
    v-if="needRefresh || offlineReady"
    role="status"
    class="panel fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md items-center gap-3 p-3 shadow-lg"
  >
    <p class="flex-1 text-sm">
      {{
        needRefresh
          ? "A new version of FrameCraft is ready."
          : "FrameCraft is ready to work offline."
      }}
    </p>
    <Button v-if="needRefresh" size="sm" @click="updateServiceWorker(true)">Reload</Button>
    <Button variant="ghost" size="sm" @click="close">Dismiss</Button>
  </div>
</template>
