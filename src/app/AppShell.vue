<script setup lang="ts">
import { Clapperboard, FolderOpen, Palette, ShieldCheck } from "@lucide/vue";
import { RouterLink, RouterView } from "vue-router";
import BrandMark from "@/components/BrandMark.vue";
import ThemeSwitch from "@/components/ThemeSwitch.vue";

const nav = [
  { to: "/", label: "Projects", icon: FolderOpen },
  { to: "/record", label: "Record", icon: Clapperboard },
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
  <div class="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
    <header
      class="flex flex-col gap-3 border-b border-border bg-card px-4 py-3 md:sticky md:top-0 md:h-dvh md:gap-8 md:border-r md:border-b-0 md:px-5 md:py-6"
    >
      <RouterLink
        to="/"
        class="flex items-center gap-2.5 self-start rounded-sm"
        aria-label="FrameCraft, projects"
      >
        <BrandMark class="size-8" />
        <span class="font-expanded text-lg font-bold tracking-tight">FrameCraft</span>
      </RouterLink>

      <nav aria-label="Main" class="-mx-1 overflow-x-auto md:mx-0">
        <ul class="flex gap-1 md:flex-col">
          <li v-for="item in nav" :key="item.to">
            <RouterLink
              :to="item.to"
              class="flex min-h-11 items-center gap-3 rounded-md px-3 text-muted-foreground hover:bg-secondary hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:font-semibold aria-[current=page]:text-foreground md:min-h-10"
              exact-active-class=""
              active-class=""
            >
              <component :is="item.icon" class="size-4.5 shrink-0" aria-hidden="true" />
              {{ item.label }}
            </RouterLink>
          </li>
        </ul>
      </nav>

      <div class="hidden md:mt-auto md:flex md:flex-col md:gap-4">
        <RouterLink
          to="/privacy"
          class="flex items-start gap-2 rounded-sm text-sm text-muted-foreground hover:text-foreground"
        >
          <ShieldCheck class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>Everything stays in this browser</span>
        </RouterLink>
        <ThemeSwitch />
      </div>
    </header>

    <main id="main" tabindex="-1" class="min-w-0 px-4 py-6 outline-none md:px-10 md:py-10">
      <RouterView />
    </main>

    <footer
      class="flex items-center justify-between gap-4 border-t border-border px-4 py-4 md:hidden"
    >
      <RouterLink to="/privacy" class="text-sm text-muted-foreground underline underline-offset-4">
        Privacy
      </RouterLink>
      <ThemeSwitch />
    </footer>
  </div>
</template>
