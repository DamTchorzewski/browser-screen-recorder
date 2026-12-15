<script setup lang="ts">
import { Monitor, Moon, Sun } from "@lucide/vue";
import { storeToRefs } from "pinia";
import { useId } from "vue";
import { THEMES, type ThemePreference } from "@/lib/theme";
import { usePreferencesStore } from "@/stores/preferences";

const { theme } = storeToRefs(usePreferencesStore());
/** Each switch is its own radio group (the app shows one in the rail and one in the phone footer). */
const group = useId();
const icons = { system: Monitor, light: Sun, dark: Moon } as const;
const labels: Record<ThemePreference, string> = {
  system: "Match system",
  light: "Light",
  dark: "Dark",
};
</script>

<template>
  <fieldset class="flex items-center gap-0.5 rounded-md bg-muted p-0.5">
    <legend class="sr-only">Theme</legend>
    <label
      v-for="option in THEMES"
      :key="option"
      class="relative grid size-7 cursor-pointer place-items-center rounded-sm text-muted-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs has-focus-visible:outline-2 has-focus-visible:outline-ring"
      :title="labels[option]"
    >
      <input
        v-model="theme"
        type="radio"
        :name="group"
        :value="option"
        class="peer sr-only"
        :aria-label="labels[option]"
      />
      <component :is="icons[option]" class="size-4" aria-hidden="true" />
    </label>
  </fieldset>
</template>
