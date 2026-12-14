import { useLocalStorage, usePreferredDark } from "@vueuse/core";
import { defineStore } from "pinia";
import { computed, watchEffect } from "vue";
import { isDark, parseTheme, THEME_KEY, type ThemePreference } from "@/lib/theme";

/** User preferences kept in this browser only (localStorage, never sent anywhere). */
export const usePreferencesStore = defineStore("preferences", () => {
  const stored = useLocalStorage<ThemePreference>(THEME_KEY, "system");
  const systemDark = usePreferredDark();
  const theme = computed<ThemePreference>({
    get: () => parseTheme(stored.value),
    set: (value) => {
      stored.value = value;
    },
  });
  const dark = computed(() => isDark(theme.value, systemDark.value));

  watchEffect(() => {
    document.documentElement.classList.toggle("dark", dark.value);
  });

  return { theme, dark };
});
