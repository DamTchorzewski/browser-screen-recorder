<script setup lang="ts">
import { useLocalStorage } from "@vueuse/core";
import { PanelLeftOpen, PanelRightOpen } from "@lucide/vue";
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { Button } from "@/components/ui/button";
import { useLiveQuery } from "@/composables/useLiveQuery";
import ProjectMenu from "@/features/projects/ProjectMenu.vue";
import StudioPreview from "@/features/editor/StudioPreview.vue";
import LibraryPanel from "@/features/editor/LibraryPanel.vue";
import StyleInspector from "@/features/editor/StyleInspector.vue";
import AutoZoomCard from "@/features/editor/AutoZoomCard.vue";
import CursorSettings from "@/features/editor/CursorSettings.vue";
import PhoneStudio from "@/features/editor/phone/PhoneStudio.vue";
import { usePhone } from "@/composables/usePhone";
import TimelinePanel, { type TimelineSelection } from "@/features/editor/TimelinePanel.vue";
import { usePlayback } from "@/features/editor/usePlayback";
import { updateZoom } from "@/engine/timeline/edit";
import { useProjectEdit } from "@/features/editor/useProjectEdit";
import { useAutoZoom } from "@/features/editor/useAutoZoom";
import { useQuietCut } from "@/features/editor/useQuietCut";
import { useSmartBlur } from "@/features/editor/useSmartBlur";
import { addBlur, moveBlur, type BlurBox } from "@/engine/timeline/blur";
import ExportDialog from "@/features/export/ExportDialog.vue";
import { useProjectStyle } from "@/features/editor/useProjectStyle";
import { projects } from "@/features/projects/services";

const props = defineProps<{ id: string }>();
const phone = usePhone();
const { data: project, loaded } = useLiveQuery(() => projects.get(props.id), [() => props.id]);

const { data: assets } = useLiveQuery(() => projects.listAssets());
const { data: recordings } = useLiveQuery(() => projects.list());
const history = useProjectEdit(project);
const playback = usePlayback(project, history.edit);
const selection = ref<TimelineSelection>(null);
const aimed = computed(() =>
  selection.value?.kind === "zoom"
    ? (history.edit.value?.zooms.find((z) => z.id === selection.value?.id) ?? null)
    : null,
);
function aim(x: number, y: number, done: boolean): void {
  const e = history.edit.value;
  const z = aimed.value;
  if (!e || !z) return;
  history.apply(updateZoom(e, z.id, { x, y }, playback.duration.value), `aim-${z.id}`);
  if (done) history.endGroup();
}
const selectedBlur = computed(() =>
  selection.value?.kind === "blur"
    ? (history.edit.value?.blurs.find((b) => b.id === selection.value?.id) ?? null)
    : null,
);
function placeBlur(box: BlurBox, done: boolean): void {
  const e = history.edit.value;
  const b = selectedBlur.value;
  if (!e || !b) return;
  history.apply(moveBlur(e, b.id, playback.time.value, box), `place-${b.id}`);
  if (done) history.endGroup();
}
const smartBlur = useSmartBlur(project, history, playback);
function addBlurAtPlayhead(): void {
  const e = history.edit.value;
  if (!e) return;
  const added = addBlur(e, playback.time.value, playback.duration.value);
  if (history.apply(added.edit)) selection.value = { kind: "blur", id: added.id };
}
async function hideText(): Promise<void> {
  const ids = await smartBlur.hideText(playback.screen.value);
  const first = ids[0];
  if (first) selection.value = { kind: "blur", id: first };
}
const { style, backgroundImage, addBackground, uploadError } = useProjectStyle(project);
const autoZoom = useAutoZoom(project, style, history);
const quietCut = useQuietCut(project, history);
/** The side panels close with their X, as in the concept; the choice is kept for the next visit. */
const showLibrary = useLocalStorage("framecraft.studio.library", true);
const showInspector = useLocalStorage("framecraft.studio.inspector", true);
const columns = computed(() => {
  if (showLibrary.value && showInspector.value)
    return "lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[17.5rem_minmax(0,1fr)_20rem]";
  if (showInspector.value) return "lg:grid-cols-[minmax(0,1fr)_20rem]";
  if (showLibrary.value) return "xl:grid-cols-[17.5rem_minmax(0,1fr)]";
  return "";
});
const hasCamera = computed(() => project.value?.tracks.some((t) => t.kind === "camera") ?? false);
</script>

<template>
  <PhoneStudio
    v-if="project && phone && style"
    v-model:style-value="style"
    v-model:selection="selection"
    :project="project"
    :background-image="backgroundImage"
    :playback="playback"
    :history="history"
    :auto-zoom="autoZoom"
    :quiet-cut="quietCut"
    :smart-blur="smartBlur"
    :assets="assets ?? []"
    :aim="aimed"
    :blur="selectedBlur"
    :has-camera="hasCamera"
    :can-hide-text="smartBlur.canHideText"
    @aim="aim"
    @blur-box="placeBlur"
    @upload="addBackground"
    @hide-text="hideText"
  />
  <template v-else-if="project">
    <Teleport to="#topbar-status" defer>
      <span
        class="flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-medium"
        :class="
          project.status === 'interrupted'
            ? 'border-warning/40 bg-warning/10 text-warning'
            : 'border-success/40 bg-success/10 text-success'
        "
        role="status"
      >
        <span
          class="size-2 rounded-full"
          :class="project.status === 'interrupted' ? 'bg-warning' : 'bg-success'"
          aria-hidden="true"
        />
        {{ project.status === "interrupted" ? "Interrupted" : "Studio active" }}
      </span>
    </Teleport>
    <Teleport v-if="style && history.edit.value" to="#topbar-actions" defer>
      <ProjectMenu :project="project" />
      <ExportDialog
        :project="project"
        :style-value="style"
        :edit="history.edit.value"
        label="Export Studio Cut"
      />
    </Teleport>

    <h1 class="sr-only">{{ project.name }}</h1>
    <div class="grid items-start gap-3" :class="columns">
      <aside
        v-if="style && showLibrary"
        class="panel order-3 p-4 xl:sticky xl:top-[5.75rem] xl:order-none xl:col-span-1"
        :class="showInspector ? 'lg:col-span-2' : ''"
        aria-label="Library"
      >
        <LibraryPanel
          v-model="style"
          :current="project"
          :recordings="recordings ?? []"
          :assets="assets ?? []"
          :can-hide-text="smartBlur.canHideText"
          :blur-busy="smartBlur.running.value"
          :blurs="history.edit.value?.blurs ?? []"
          :selected-blur="selectedBlur?.id ?? null"
          @upload="addBackground"
          @add-blur="addBlurAtPlayhead"
          @hide-text="hideText"
          @select-blur="(id) => (selection = { kind: 'blur', id })"
          @close="showLibrary = false"
        />
      </aside>

      <div class="flex min-w-0 flex-col gap-3">
        <div v-if="!showLibrary || !showInspector" class="flex justify-between gap-2">
          <Button v-if="!showLibrary" variant="ghost" size="sm" @click="showLibrary = true">
            <PanelLeftOpen aria-hidden="true" />Media &amp; Overlays
          </Button>
          <Button
            v-if="!showInspector"
            variant="ghost"
            size="sm"
            class="ml-auto"
            @click="showInspector = true"
          >
            Canvas controls<PanelRightOpen aria-hidden="true" />
          </Button>
        </div>
        <p
          v-if="project.status === 'interrupted'"
          class="rounded-md bg-secondary px-3 py-2 text-sm text-warning"
        >
          This recording was interrupted. It plays up to the last second that was saved.
        </p>
        <StudioPreview
          v-if="style"
          :project="project"
          :style-value="style"
          :background-image="backgroundImage"
          :playback="playback"
          :aim="aimed"
          :blur="selectedBlur"
          @aim="aim"
          @blur-box="placeBlur"
        />
        <TimelinePanel
          v-model:selection="selection"
          :project="project"
          :playback="playback"
          :history="history"
          :auto-zoom="autoZoom"
          :quiet-cut="quietCut"
          :smart-blur="smartBlur"
        />
      </div>

      <aside
        v-if="style && showInspector"
        class="panel p-4 lg:sticky lg:top-[5.75rem]"
        aria-label="Creative Canvas Controls"
      >
        <StyleInspector
          v-model="style"
          :has-camera="hasCamera"
          :assets="assets ?? []"
          @upload="addBackground"
          @close="showInspector = false"
        >
          <p v-if="uploadError" role="alert" class="-mt-2 text-sm text-destructive">
            {{ uploadError }}
          </p>
          <AutoZoomCard
            :project="project"
            :history="history"
            :auto-zoom="autoZoom"
            @select-blur="(id) => (selection = { kind: 'blur', id })"
          >
            <template #cursor>
              <CursorSettings v-model="style" :has-cursor="!!project.cursor" />
            </template>
          </AutoZoomCard>
        </StyleInspector>
      </aside>
    </div>
  </template>

  <div v-else-if="loaded" class="mx-auto flex max-w-xl flex-col items-start gap-4 py-16">
    <h1 class="text-2xl">This project is not here</h1>
    <p class="text-muted-foreground">
      It may have been deleted, or it was recorded in another browser.
    </p>
    <Button as-child><RouterLink to="/">Go to projects</RouterLink></Button>
  </div>
</template>
