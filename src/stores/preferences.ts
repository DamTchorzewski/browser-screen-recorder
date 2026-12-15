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
    const root = document.documentElement;
    if (root.classList.contains("dark") === dark.value) return;
    // Switch without transitions: colours that fade over 150 ms would show a mix of both themes, which
    // looks like a flash and fails contrast checks taken mid-way.
    root.classList.add("theme-switching");
    root.classList.toggle("dark", dark.value);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        root.classList.remove("theme-switching");
      });
    });
  });

  return { theme, dark };
});
