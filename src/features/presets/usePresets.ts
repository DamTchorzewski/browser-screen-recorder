import { computed, ref } from "vue";
import { useLiveQuery } from "@/composables/useLiveQuery";
import type { ProjectStyle } from "@/engine/compositor/style";
import { download } from "@/features/export/useExport";
import { useExportSettings } from "@/features/export/useExportSettings";
import { BUILTIN_PRESETS } from "./builtin";
import {
  parsePresetJson,
  presetFileName,
  presetToJson,
  presetToStyle,
  type Preset,
} from "./schema";
import { presets as repository } from "./services";

/** A preset in a list: built in (no id) or the user's own (with its stored id). */
export interface PresetEntry {
  key: string;
  id: string | null;
  preset: Preset;
}

/**
 * The gallery: built-in presets, then the user's own; importing a file, downloading one, deleting one, and
 * applying one (the look to a style, the export settings to the Export dialog).
 */
export function usePresets() {
  const { data: stored } = useLiveQuery(() => repository.list());
  const exportSettings = useExportSettings();
  const message = ref<string | null>(null);
  const error = ref<string | null>(null);

  const builtIn = computed<PresetEntry[]>(() =>
    BUILTIN_PRESETS.map((preset) => ({ key: `builtin:${preset.name}`, id: null, preset })),
  );
  const own = computed<PresetEntry[]>(() =>
    (stored.value ?? []).map((s) => ({ key: s.id, id: s.id, preset: s.preset })),
  );

  async function importFile(file: File): Promise<boolean> {
    message.value = null;
    error.value = null;
    const parsed = parsePresetJson(await file.text());
    if (!parsed.ok) {
      error.value = parsed.error;
      return false;
    }
    await repository.add(parsed.preset);
    message.value = `Imported “${parsed.preset.name}”.`;
    return true;
  }

  async function save(preset: Preset): Promise<void> {
    error.value = null;
    await repository.add(preset);
    message.value = `Saved “${preset.name}”.`;
  }

  function downloadPreset(preset: Preset): void {
    download(
      new Blob([presetToJson(preset)], { type: "application/json" }),
      presetFileName(preset),
    );
  }

  async function remove(entry: PresetEntry): Promise<void> {
    if (!entry.id) return;
    await repository.remove(entry.id);
    message.value = `Deleted “${entry.preset.name}”.`;
  }

  /** The style the preset gives; its export settings become the Export dialog's. */
  function apply(preset: Preset): ProjectStyle {
    if (preset.export) exportSettings.value = { ...preset.export };
    return presetToStyle(preset);
  }

  return { builtIn, own, importFile, save, downloadPreset, remove, apply, message, error };
}
