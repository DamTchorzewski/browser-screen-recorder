import { createGlobalState, useLocalStorage } from "@vueuse/core";
import { ref, watch } from "vue";
import {
  defaultExportSettings,
  exportSettingsSchema,
  type ExportSettings,
} from "@/engine/codec/settings";

/**
 * The export settings last used, kept in this browser. One shared value, so a preset applied in the library
 * shows in the Export dialog at once. A stored value from an older version falls back to the defaults.
 */
export const useExportSettings = createGlobalState(() => {
  const stored = useLocalStorage<ExportSettings>("framecraft:export", defaultExportSettings());
  const settings = ref<ExportSettings>(
    exportSettingsSchema.safeParse(stored.value).data ?? defaultExportSettings(),
  );
  watch(settings, (v) => (stored.value = v), { deep: true });
  return settings;
});
