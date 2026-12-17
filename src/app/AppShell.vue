<script setup lang="ts">
import { FolderOpen, Palette, ShieldCheck } from "@lucide/vue";
import { RouterLink, RouterView, useRoute } from "vue-router";
import BrandMark from "@/components/BrandMark.vue";
import { liveMic } from "@/stores/live-mic";
import { usePhone } from "@/composables/usePhone";
import { computed, defineAsyncComponent } from "vue";
import ThemeSwitch from "@/components/ThemeSwitch.vue";
import UpdatePrompt from "./UpdatePrompt.vue";

const route = useRoute();
const MicMeter = defineAsyncComponent(() => import("@/features/recorder/MicMeter.vue"));
const phone = usePhone();
/** The phone studio brings its own header and tab bar: the app bar steps aside there. */
const bare = computed(() => phone.value && route.name === "project");
const nav = [
  { to: "/", label: "Projects", icon: FolderOpen },
  { to: "/presets", label: "Presets", icon: Palette },
] as const;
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
      class="panel sticky top-2 z-40 flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 sm:top-3 sm:px-4"
    >
      <RouterLink
        to="/"
        class="flex items-center gap-2.5 rounded-md"
        aria-label="FrameCraft, projects"
      >
        <BrandMark class="size-8" />
        <span class="text-base font-semibold tracking-tight">FrameCraft</span>
      </RouterLink>

      <nav aria-label="Main" class="order-last w-full sm:order-none sm:w-auto">
        <ul class="flex gap-1">
          <li v-for="item in nav" :key="item.to">
            <RouterLink
              :to="item.to"
              class="flex min-h-9 items-center gap-2 rounded-md px-3 text-muted-foreground hover:bg-hover hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:text-foreground"
              exact-active-class=""
              active-class=""
            >
              <component :is="item.icon" class="size-4 shrink-0" aria-hidden="true" />
              {{ item.label }}
            </RouterLink>
          </li>
        </ul>
      </nav>

      <RouterLink
        to="/record"
        class="group flex min-h-9 items-center gap-2.5 rounded-full border border-input py-1 pr-4 pl-1.5 font-medium hover:bg-hover aria-[current=page]:border-transparent aria-[current=page]:bg-secondary sm:mx-auto"
        :aria-current="route.name === 'record' ? 'page' : undefined"
      >
        <!-- The record ring: the signature around the red dot. -->
        <span class="bg-ember grid size-6 place-items-center rounded-full" aria-hidden="true">
          <span class="grid size-[1.125rem] place-items-center rounded-full bg-card">
            <span class="size-2.5 rounded-full bg-record" />
          </span>
        </span>
        Record
      </RouterLink>
      <MicMeter v-if="liveMic" :stream="liveMic" class="hidden sm:flex" />

      <div class="ml-auto flex items-center gap-2 sm:ml-0">
        <div id="topbar-actions" class="flex items-center gap-2" />
        <RouterLink
          to="/privacy"
          class="hidden min-h-9 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground lg:flex"
        >
          <ShieldCheck class="size-4 shrink-0" aria-hidden="true" />
          Stays in this browser
        </RouterLink>
        <ThemeSwitch />
      </div>
    </header>

    <main id="main" tabindex="-1" class="min-w-0 flex-1 outline-none">
      <RouterView />
    </main>
  </div>
  <UpdatePrompt />
</template>
