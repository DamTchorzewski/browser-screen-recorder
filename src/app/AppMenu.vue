<script setup lang="ts">
import { FolderOpen, Menu, Monitor, Moon, Palette, ShieldCheck, Sun } from "@lucide/vue";
import { storeToRefs } from "pinia";
import { RouterLink } from "vue-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { THEMES, type ThemePreference } from "@/lib/theme";
import { usePreferencesStore } from "@/stores/preferences";

/** The compact app menu at the right of the top bar: the pages, the privacy note and the theme. */
const { theme } = storeToRefs(usePreferencesStore());
const icons = { system: Monitor, light: Sun, dark: Moon } as const;
const labels: Record<ThemePreference, string> = {
  system: "Match system",
  light: "Light",
  dark: "Dark",
};
function setTheme(value: unknown): void {
  if (THEMES.includes(value as ThemePreference)) theme.value = value as ThemePreference;
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger
      class="bg-ember grid size-10 place-items-center rounded-full p-[2px] hover:brightness-110"
      aria-label="Menu"
    >
      <span class="grid size-full place-items-center rounded-full bg-card">
        <Menu class="size-4" aria-hidden="true" />
      </span>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-60">
      <DropdownMenuItem as-child>
        <RouterLink to="/"><FolderOpen aria-hidden="true" />Projects</RouterLink>
      </DropdownMenuItem>
      <DropdownMenuItem as-child>
        <RouterLink to="/presets"><Palette aria-hidden="true" />Presets</RouterLink>
      </DropdownMenuItem>
      <DropdownMenuItem as-child>
        <RouterLink to="/privacy"
          ><ShieldCheck aria-hidden="true" />Stays in this browser</RouterLink
        >
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuLabel class="text-xs text-muted-foreground">Theme</DropdownMenuLabel>
      <DropdownMenuRadioGroup :model-value="theme" @update:model-value="setTheme">
        <DropdownMenuRadioItem v-for="option in THEMES" :key="option" :value="option">
          <component :is="icons[option]" class="size-4" aria-hidden="true" />
          {{ labels[option] }}
        </DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
