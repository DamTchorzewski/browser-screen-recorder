export const THEME_KEY = "framecraft:theme";
export const THEMES = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof THEMES)[number];

/** Whether the dark theme applies for a preference, given what the operating system prefers. */
export function isDark(preference: ThemePreference, systemPrefersDark: boolean): boolean {
  return preference === "dark" || (preference === "system" && systemPrefersDark);
}

/** Reads a stored preference, falling back to `system` for anything unknown. */
export function parseTheme(value: unknown): ThemePreference {
  return THEMES.includes(value as ThemePreference) ? (value as ThemePreference) : "system";
}
