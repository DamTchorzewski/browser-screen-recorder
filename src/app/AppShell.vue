<script setup lang="ts">
import { RouterLink, RouterView, useRoute } from "vue-router";
import BrandMark from "@/components/BrandMark.vue";
import { liveMic, recordingNow } from "@/stores/live-mic";
import { usePhone } from "@/composables/usePhone";
import { computed, defineAsyncComponent } from "vue";
import AppMenu from "./AppMenu.vue";
import TopbarRecord from "./TopbarRecord.vue";
import UpdatePrompt from "./UpdatePrompt.vue";

const route = useRoute();
const MicMeter = defineAsyncComponent(() => import("@/features/recorder/MicMeter.vue"));
const phone = usePhone();
/** The phone studio brings its own header and tab bar: the app bar steps aside there. */
const bare = computed(() => phone.value && route.name === "project");
const version = __APP_VERSION__;
</script>

<template>
  <a
    href="#main"
    class="fixed top-2 left-2 z-50 -translate-y-20 rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground focus:translate-y-0"
  >
    Skip to content
  </a>
  <div class="flex min-h-dvh flex-col" :class="bare ? '' : 'gap-3 p-2 sm:p-3'">
    <header
      v-if="!bare"
      class="panel sticky top-2 z-40 grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-3 py-2.5 sm:top-3 sm:px-5"
    >
      <div class="flex min-w-0 items-center gap-4">
        <RouterLink to="/" class="flex min-w-0 items-center gap-3 rounded-md">
          <BrandMark class="size-10 shrink-0" />
          <span class="hidden min-w-0 flex-col leading-tight sm:flex">
            <span class="text-lg font-semibold tracking-tight">FrameCraft</span>
            <span class="text-xs text-muted-foreground">v{{ version }}</span>
          </span>
          <span class="sr-only sm:hidden">FrameCraft</span>
          <span class="sr-only">, projects</span>
        </RouterLink>
        <span
          v-if="recordingNow"
          class="hidden items-center gap-2 rounded-full border border-record/40 bg-record/10 px-3 py-1 text-sm font-medium text-record md:flex"
          role="status"
        >
          <span class="size-2 animate-pulse rounded-full bg-record" aria-hidden="true" />
          Recording live
        </span>
        <div v-else id="topbar-status" class="hidden md:flex" />
      </div>

      <div class="flex items-center gap-3">
        <TopbarRecord />
        <MicMeter :stream="liveMic" class="hidden sm:flex" />
      </div>

      <div class="flex items-center justify-end gap-3">
        <div id="topbar-actions" class="flex items-center gap-2" />
        <AppMenu />
      </div>
    </header>

    <main id="main" tabindex="-1" class="min-w-0 flex-1 outline-none">
      <RouterView />
    </main>
  </div>
  <UpdatePrompt />
</template>
