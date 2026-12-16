import { useDebounceFn } from "@vueuse/core";
import { computed, ref, shallowRef, watch, type Ref } from "vue";
import type { Project } from "@/db/schema";
import { parseEdit, type Edit } from "@/engine/timeline/edit";
import { projects } from "@/features/projects/services";

/** Steps of undo kept per open project. */
const HISTORY_LIMIT = 100;

/**
 * The cut being edited for one project, with undo and redo. Every change is a new snapshot (the edit
 * functions never mutate), so undo is a stack of them. Changes that belong together, such as every step of
 * one drag, share a `group` and become one undo step. Saved a moment after the last change.
 */
export function useProjectEdit(project: Ref<Project | undefined>) {
  const edit = shallowRef<Edit | null>(null);
  const past = ref<Edit[]>([]);
  const future = ref<Edit[]>([]);
  let lastGroup: string | null = null;
  let loadedFor: string | null = null;

  const duration = computed(() => (project.value?.durationMs ?? 0) / 1000);

  watch(
    project,
    (p) => {
      if (!p || p.id === loadedFor) return;
      loadedFor = p.id;
      edit.value = parseEdit(p.edit, p.durationMs / 1000);
      past.value = [];
      future.value = [];
      lastGroup = null;
    },
    { immediate: true },
  );

  const save = useDebounceFn(async (id: string, value: Edit) => {
    await projects.setEdit(id, value);
  }, 300);

  function persist(): void {
    if (loadedFor && edit.value) void save(loadedFor, edit.value);
  }

  /** Applies a change. Returns false when it changed nothing (an edit function returned its input). */
  function apply(next: Edit, group?: string): boolean {
    const current = edit.value;
    if (!current || next === current) return false;
    if (!group || group !== lastGroup) {
      past.value = [...past.value.slice(-(HISTORY_LIMIT - 1)), current];
    }
    lastGroup = group ?? null;
    future.value = [];
    edit.value = next;
    persist();
    return true;
  }

  /** Ends a group, so the next change with the same name starts a new undo step. */
  function endGroup(): void {
    lastGroup = null;
  }

  function undo(): void {
    const previous = past.value.at(-1);
    if (!previous || !edit.value) return;
    future.value = [edit.value, ...future.value];
    past.value = past.value.slice(0, -1);
    edit.value = previous;
    lastGroup = null;
    persist();
  }

  function redo(): void {
    const next = future.value[0];
    if (!next || !edit.value) return;
    past.value = [...past.value, edit.value];
    future.value = future.value.slice(1);
    edit.value = next;
    lastGroup = null;
    persist();
  }

  const canUndo = computed(() => past.value.length > 0);
  const canRedo = computed(() => future.value.length > 0);

  return { edit, duration, apply, endGroup, undo, redo, canUndo, canRedo };
}

export type ProjectEdit = ReturnType<typeof useProjectEdit>;
